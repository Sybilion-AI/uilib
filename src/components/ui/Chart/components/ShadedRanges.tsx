import type { ChartDataPoint } from '#uilib/components/ui/ChartAreaInteractive/ChartAreaInteractive.types';
import { ReferenceArea, ReferenceLine } from 'recharts';

/**
 * A labelled stretch of the x axis shaded behind the lines (a holdout, a
 * crisis), or one labelled date marked by a dashed line (`from` = `to`).
 */
export type ChartShadedRange = {
  /**
   * First date, in the rows' own format (`2024-03-01`), or a shorter prefix
   * of it (`2024-03`); on a number axis, a number.
   */
  from: string | number;
  /**
   * Last date, included; a prefix (`2024-03`) covers every row it starts.
   * The same as `from` marks one date with a dashed line.
   */
  to: string | number;
  /** Written at the range's top left. */
  label?: string;
  /**
   * The line's colour, or the fill's, drawn at a light opacity so the grid
   * still shows through (default: the muted text colour).
   */
  color?: string;
};

/** A range placed on the chart's rows. */
export type ResolvedShadedRange = {
  key: string;
  x1: string | number;
  x2: string | number;
  /** `from` and `to` were one date: drawn as a dashed line. */
  isEvent: boolean;
  label?: string;
  color?: string;
};

/**
 * Recharts 3 draws by layer: grid -100, area 100, bar 300, line 400. The
 * shading goes over the grid and under the bands and lines.
 */
const SHADE_Z_INDEX = 50;
const DEFAULT_COLOR = 'var(--muted-foreground)';
/** The grid is drawn in a layer under the chart: a light fill keeps it seen. */
const FILL_OPACITY = 0.12;
/** A range on a single row has no width on the axis: a band this wide. */
const ONE_ROW_WIDTH = 8;
const LABEL_STYLE = { fill: 'var(--muted-foreground)', fontSize: 12 };

const asNumber = (v: unknown) => (typeof v === 'number' ? v : Number(v));

/**
 * Each range on the rows it covers. On a category axis each row starts a
 * period that runs to the next row (the last as long as the one before), and
 * a range runs from the row whose period holds `from` to the last row on or
 * before `to` (dates compare as text: give them in the rows' format, or a
 * prefix of it). On a number axis it is clipped to the rows' span.
 * A range that covers no row is left out. A range whose `from` and `to` are
 * one date is an event, marked by a dashed line; a longer range inside one
 * row is a narrow band, left out when the rows cut it down to their edge.
 */
export function resolveShadedRanges(
  rows: readonly ChartDataPoint[],
  ranges: readonly ChartShadedRange[] | undefined,
  xAxisType: 'category' | 'number' = 'category',
): ResolvedShadedRange[] {
  if (!ranges?.length || rows.length === 0) return [];
  const out: ResolvedShadedRange[] = [];
  if (xAxisType === 'number') {
    const xs = rows.map(r => asNumber(r.date)).filter(Number.isFinite);
    if (xs.length === 0) return [];
    let min = Infinity;
    let max = -Infinity;
    for (const x of xs) {
      if (x < min) min = x;
      if (x > max) max = x;
    }
    ranges.forEach((r, i) => {
      const from = asNumber(r.from);
      const to = asNumber(r.to);
      if (!Number.isFinite(from) || !Number.isFinite(to) || from > to) return;
      const x1 = Math.max(from, min);
      const x2 = Math.min(to, max);
      if (x1 > x2) return;
      out.push({
        key: `${i}`,
        x1,
        x2,
        isEvent: from === to,
        label: r.label,
        color: r.color,
      });
    });
    return out;
  }
  const dates = rows.map(r => r.date);
  const first = dates[0];
  const last = dates[dates.length - 1];
  // Each row starts a period that runs to the next row. The last one runs
  // as long as the one before it (a one-row chart's covers its date only).
  const lastEnd =
    dates.length > 1
      ? 2 * Date.parse(last) - Date.parse(dates[dates.length - 2])
      : Number.NaN;
  const inLastPeriod = (date: string) =>
    date === last ||
    (date > last && Number.isFinite(lastEnd) && Date.parse(date) < lastEnd);
  /** The row whose period holds `date`, if any. */
  const rowOf = (date: string) => {
    for (let j = dates.length - 1; j >= 0; j--) {
      if (dates[j].slice(0, date.length) <= date) {
        return j < dates.length - 1 || inLastPeriod(date)
          ? dates[j]
          : undefined;
      }
    }
    return undefined;
  };
  ranges.forEach((r, i) => {
    const from = String(r.from);
    const to = String(r.to);
    // `from` before the first row starts the range there. Dates compare cut
    // to the length given, so a prefix ('2024-03') takes in every row it
    // starts.
    const startsBefore = first.slice(0, from.length) > from;
    const x1 = startsBefore ? first : rowOf(from);
    let x2: string | undefined;
    for (let j = dates.length - 1; j >= 0; j--) {
      if (dates[j].slice(0, to.length) <= to) {
        x2 = dates[j];
        break;
      }
    }
    if (x1 === undefined || x2 === undefined || x1 > x2) return;
    const isEvent = from === to;
    const runsPast =
      x2 === last &&
      (to.length < last.length
        ? last.slice(0, to.length) < to
        : to > last && !inLastPeriod(to));
    // A longer range the rows cut down to their first or last row would
    // show as a sliver at the edge: leave it out.
    if (!isEvent && x1 === x2 && (startsBefore || runsPast)) return;
    out.push({
      key: `${i}`,
      x1,
      x2,
      isEvent,
      label: r.label,
      color: r.color,
    });
  });
  return out;
}

/**
 * The shaded ranges, for inside a recharts chart: an area per range, a dashed
 * line for a single date, each with its label at the top left.
 */
export function ShadedRanges({
  ranges,
}: {
  ranges: readonly ResolvedShadedRange[];
}) {
  return (
    <>
      {ranges.map(r =>
        r.x1 === r.x2 ? (
          <ReferenceLine
            key={r.key}
            className={r.isEvent ? 'shaded-range-line' : 'shaded-range'}
            x={r.x1}
            stroke={r.color ?? DEFAULT_COLOR}
            {...(r.isEvent
              ? { strokeDasharray: '3 3' }
              : { strokeWidth: ONE_ROW_WIDTH, strokeOpacity: FILL_OPACITY })}
            ifOverflow="hidden"
            zIndex={SHADE_Z_INDEX}
            label={
              r.label
                ? { value: r.label, position: 'insideTopLeft', ...LABEL_STYLE }
                : undefined
            }
          />
        ) : (
          <ReferenceArea
            key={r.key}
            className="shaded-range"
            x1={r.x1}
            x2={r.x2}
            fill={r.color ?? DEFAULT_COLOR}
            fillOpacity={FILL_OPACITY}
            stroke="none"
            ifOverflow="hidden"
            zIndex={SHADE_Z_INDEX}
            label={
              r.label
                ? { value: r.label, position: 'insideTopLeft', ...LABEL_STYLE }
                : undefined
            }
          />
        ),
      )}
    </>
  );
}
