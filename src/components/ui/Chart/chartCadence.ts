/**
 * How often a chart's rows come (daily, weekly, monthly, …), read from their
 * dates, so a period with no row can be shown as a gap rather than joined
 * across.
 *
 * Rows are mostly monthly, but nothing says so: the spacing is read from the
 * dates themselves. It is the coarsest calendar step that every step between
 * two rows is a whole number of. A step of two months in monthly rows is a
 * missing month; a row the chart adds there has no values, so every line and
 * band breaks at it.
 *
 * A line can come less often than the rows (a quarterly line on a monthly
 * chart): it then has no value on most rows. Read on its own dates, such a
 * line is drawn across those rows when it misses none of its own periods, and
 * breaks at all of them otherwise (see `seriesSpansRows`).
 */

export type Cadence =
  | 'day'
  /** Monday to Friday: a weekend is not a missing day. */
  | 'businessDay'
  | 'week'
  | 'month'
  | 'quarter'
  | 'year';

/** Coarser cadences rank higher. */
const RANK: Record<Cadence, number> = {
  day: 0,
  businessDay: 1,
  week: 2,
  month: 3,
  quarter: 4,
  year: 5,
};

const DAY_MS = 86_400_000;

/** Above this many added rows the dates are not trusted to be one series. */
const MAX_ADDED_ROWS = 5_000;

const DATE_RE = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/;

type ParsedDate = { time: number; monthOnly: boolean };

/** A `YYYY-MM-DD` or `YYYY-MM` string as a UTC time, or null. */
export function parseChartDate(value: unknown): ParsedDate | null {
  if (typeof value !== 'string') return null;
  const m = DATE_RE.exec(value);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = m[3] ? Number(m[3]) : 1;
  const time = Date.UTC(y, mo, d);
  const back = new Date(time);
  if (back.getUTCMonth() !== mo || back.getUTCDate() !== d) return null;
  return { time, monthOnly: !m[3] };
}

const monthIndex = (t: number) => {
  const d = new Date(t);
  return d.getUTCFullYear() * 12 + d.getUTCMonth();
};
const dayOfMonth = (t: number) => new Date(t).getUTCDate();
const isMonthEnd = (t: number) => new Date(t + DAY_MS).getUTCDate() === 1;
const isWeekend = (t: number) => {
  const day = new Date(t).getUTCDay();
  return day === 0 || day === 6;
};

/** The months from `a` to `b`, when both fall on the same day of the month. */
function monthsBetween(a: number, b: number): number | null {
  const sameDay =
    dayOfMonth(a) === dayOfMonth(b) || (isMonthEnd(a) && isMonthEnd(b));
  return sameDay ? monthIndex(b) - monthIndex(a) : null;
}

/**
 * The cadence of ascending, distinct times, or null with fewer than three (two
 * dates alone cannot tell a missing period from a slower cadence), when the
 * steps fit no calendar step, or when fewer than half the steps are a single
 * period (irregular dates: a guess would cut the line into points).
 */
export function detectCadence(times: readonly number[]): Cadence | null {
  const cadence = calendarStep(times);
  if (!cadence) return null;
  let single = 0;
  for (let i = 1; i < times.length; i += 1) {
    if (missingBetween(times[i - 1], times[i], cadence).length === 0) {
      single += 1;
    }
  }
  return single * 2 >= times.length - 1 ? cadence : null;
}

/** The coarsest calendar step every step between the times is a multiple of. */
function calendarStep(times: readonly number[]): Cadence | null {
  if (times.length < 3) return null;
  const steps: Array<[number, number]> = [];
  for (let i = 1; i < times.length; i += 1) {
    if (times[i] <= times[i - 1]) return null;
    steps.push([times[i - 1], times[i]]);
  }
  const months = steps.map(([a, b]) => monthsBetween(a, b));
  if (months.every(m => m !== null && m > 0)) {
    if (months.every(m => m! % 12 === 0)) return 'year';
    if (months.every(m => m! % 3 === 0)) return 'quarter';
    return 'month';
  }
  const days = steps.map(([a, b]) => Math.round((b - a) / DAY_MS));
  if (days.every(d => d % 7 === 0)) return 'week';
  // Daily rows with no weekend at all, and one skipped at least once, are
  // business days.
  if (times.every(t => !isWeekend(t)) && days.some(d => d > 1)) {
    return 'businessDay';
  }
  return 'day';
}

/** The periods missing strictly between two rows `a` and `b`, as times. */
function missingBetween(a: number, b: number, cadence: Cadence): number[] {
  const out: number[] = [];
  if (cadence === 'day' || cadence === 'week') {
    const step = cadence === 'week' ? 7 * DAY_MS : DAY_MS;
    for (let t = a + step; t < b; t += step) out.push(t);
    return out;
  }
  if (cadence === 'businessDay') {
    for (let t = a + DAY_MS; t < b; t += DAY_MS) if (!isWeekend(t)) out.push(t);
    return out;
  }
  const step = cadence === 'year' ? 12 : cadence === 'quarter' ? 3 : 1;
  const monthEnd = isMonthEnd(a) && isMonthEnd(b);
  const day = dayOfMonth(a);
  const first = monthIndex(a);
  for (let m = first + step; m < monthIndex(b); m += step) {
    const y = Math.floor(m / 12);
    const mo = m % 12;
    const last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
    out.push(Date.UTC(y, mo, monthEnd ? last : Math.min(day, last)));
  }
  return out;
}

function formatChartDate(time: number, monthOnly: boolean): string {
  const iso = new Date(time).toISOString();
  return monthOnly ? iso.slice(0, 7) : iso.slice(0, 10);
}

/** The rows' times, or null unless every row has a date in `xKey`. */
function rowTimes(
  rows: readonly Record<string, unknown>[],
  xKey: string,
): { times: number[]; monthOnly: boolean } | null {
  const times: number[] = [];
  let monthOnly = true;
  for (const row of rows) {
    const p = parseChartDate(row[xKey]);
    if (!p) return null;
    times.push(p.time);
    if (!p.monthOnly) monthOnly = false;
  }
  return { times, monthOnly };
}

export type FilledRows<T> = {
  rows: T[];
  /** The rows' cadence, or null when it could not be read. */
  cadence: Cadence | null;
};

/**
 * `rows` with a row (only its date) added for every period missing between
 * two rows, at the rows' own cadence. Rows unchanged, with no cadence, unless
 * every row has a date in `xKey` (`YYYY-MM-DD` or `YYYY-MM`), in ascending
 * order, with at least three distinct dates.
 */
export function fillMissingPeriods<T extends Record<string, unknown>>(
  rows: readonly T[],
  xKey: string,
): FilledRows<T> {
  const parsed = rowTimes(rows, xKey);
  const cadence = parsed ? detectCadence(parsed.times) : null;
  if (!parsed || !cadence) return { rows: rows as T[], cadence: null };
  const out: T[] = [];
  let added = 0;
  for (let i = 0; i < rows.length; i += 1) {
    if (i > 0) {
      for (const t of missingBetween(
        parsed.times[i - 1],
        parsed.times[i],
        cadence,
      )) {
        added += 1;
        if (added > MAX_ADDED_ROWS) return { rows: rows as T[], cadence: null };
        out.push({ [xKey]: formatChartDate(t, parsed.monthOnly) } as T);
      }
    }
    out.push(rows[i]);
  }
  return { rows: out, cadence };
}

const hasValue = (v: unknown) =>
  (typeof v === 'number' && Number.isFinite(v)) ||
  (Array.isArray(v) && v.length === 2 && v.every(n => typeof n === 'number'));

/**
 * Whether the series under `key` should be drawn across rows it has no value
 * for: when, read on its own dates, it comes regularly and less often than
 * the rows (`chartCadence`; with no chart cadence, rows of mixed dates, any
 * regular cadence) and misses none of its own periods. For a `joined` series
 * (a forecast joined to its history) the first value does not count when
 * three follow it. Otherwise every row with no value is a gap. Two values
 * alone are never enough to tell.
 */
export function seriesSpansRows(
  rows: readonly Record<string, unknown>[],
  key: string,
  xKey: string,
  chartCadence: Cadence | null,
  /** The series starts with a join to another line (a forecast's to its history). */
  joined = false,
): boolean {
  const times: number[] = [];
  for (const row of rows) {
    if (!hasValue(row[key])) continue;
    const p = parseChartDate(row[xKey]);
    if (!p) return false;
    times.push(p.time);
  }
  // A join to another line (a forecast's to its history) is left out of the
  // reading, at any distance, when enough values follow it.
  if (joined && times.length > 3) times.shift();
  const own = detectCadence(times);
  if (!own) return false;
  if (chartCadence && RANK[own] <= RANK[chartCadence]) return false;
  for (let i = 1; i < times.length; i += 1) {
    if (missingBetween(times[i - 1], times[i], own).length > 0) return false;
  }
  return true;
}

/** The keys of `keys` whose series are drawn across rows with no value. */
export function spanningKeys(
  rows: readonly Record<string, unknown>[],
  keys: readonly string[],
  xKey: string,
  chartCadence: Cadence | null,
  /** Whether a key's series starts with a join to another line. */
  isJoined: (key: string) => boolean = () => false,
): Set<string> {
  return new Set(
    keys.filter(k => seriesSpansRows(rows, k, xKey, chartCadence, isJoined(k))),
  );
}
