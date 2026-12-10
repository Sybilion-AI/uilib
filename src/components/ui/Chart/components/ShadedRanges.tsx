import type { ChartDataPoint } from '#uilib/components/ui/ChartAreaInteractive/ChartAreaInteractive.types';
import { ReferenceArea, ReferenceLine } from 'recharts';

/**
 * A labelled stretch of the x axis shaded behind the lines (a holdout, a
 * crisis), or one labelled date marked by a dashed line (`from` = `to`).
 */
export type ChartShadedRange = {
  /**
   * First date, in the rows' own format (`2024-03-01`); on a number axis, a
   * number.
   */
  from: string | number;
  /**
   * Last date, included, in the same format. The same as `from` marks one
   * row's date with a dashed line (an event).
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

/** A number, or NaN for anything else (a blank string is not 0). */
const asNumber = (v: unknown) =>
  typeof v === 'number'
    ? v
    : typeof v === 'string' && v.trim() !== ''
      ? Number(v)
      : Number.NaN;

/**
 * Each range on the rows it covers. On a category axis dates compare as text,
 * so give them in the rows' own format: a range runs from the first row on or
 * after `from` to the last row on or before `to`, and the shading ends at the
 * `to` row's point. An event (`from` = `to`) must name a row's date; on a
 * monthly chart, give the month's row date (`2022-02-01`), not the day. On a
 * number axis a range is clipped to the rows' span. A range that covers no
 * row (one between two rows' dates included), or an event on no row, is left
 * out. A longer range that covers exactly one inner row is a narrow band; one
 * that covers only the first or last row is left out.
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
      if (from !== to && x1 === x2 && (from < min || to > max)) return;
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
  ranges.forEach((r, i) => {
    const from = String(r.from);
    const to = String(r.to);
    const isEvent = from === to;
    // An event names its row; a range covers the rows from `from` to `to`.
    const x1 = isEvent
      ? dates.find(d => d === from)
      : dates.find(d => d >= from);
    let x2: string | undefined = isEvent ? x1 : undefined;
    for (let j = dates.length - 1; !isEvent && j >= 0; j--) {
      if (dates[j] <= to) {
        x2 = dates[j];
        break;
      }
    }
    if (x1 === undefined || x2 === undefined || x1 > x2) return;
    // A longer range on only the first or last row would show as half a
    // band at the plot's edge: leave it out.
    if (!isEvent && x1 === x2 && (x1 === first || x1 === last)) return;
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
