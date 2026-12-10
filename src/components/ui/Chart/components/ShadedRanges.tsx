import type { ChartDataPoint } from '#uilib/components/ui/ChartAreaInteractive/ChartAreaInteractive.types';
import { ReferenceArea, ReferenceLine } from 'recharts';

/**
 * A labelled stretch of the x axis shaded behind the lines (a holdout, a
 * crisis), or one labelled date marked by a dashed line (`from` = `to`).
 */
export type ChartShadedRange = {
  /** First date, in the rows' own format (`2024-03-01`). */
  from: string;
  /** Last date, included. The same as `from` marks one date with a line. */
  to: string;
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
const LABEL_STYLE = { fill: 'var(--muted-foreground)', fontSize: 12 };

const asNumber = (v: unknown) => (typeof v === 'number' ? v : Number(v));

/**
 * Each range on the rows it covers. On a category axis a range runs from the
 * first row on or after `from` to the last row on or before `to` (dates
 * compare as text, so give them in the rows' format); on a number axis it is
 * clipped to the rows' span. A range that covers no row is left out, and a
 * range of one row is a date marked by a line.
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
      out.push({ key: `${i}`, x1, x2, label: r.label, color: r.color });
    });
    return out;
  }
  const dates = rows.map(r => r.date);
  ranges.forEach((r, i) => {
    if (r.from > r.to) return;
    const x1 = dates.find(d => d >= r.from);
    let x2: string | undefined;
    for (let j = dates.length - 1; j >= 0; j--) {
      if (dates[j] <= r.to) {
        x2 = dates[j];
        break;
      }
    }
    if (x1 === undefined || x2 === undefined || x1 > x2) return;
    out.push({ key: `${i}`, x1, x2, label: r.label, color: r.color });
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
            className="shaded-range-line"
            x={r.x1}
            stroke={r.color ?? DEFAULT_COLOR}
            strokeDasharray="3 3"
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
