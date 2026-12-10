import type { YAxisTickContentProps } from 'recharts';

import { CATEGORY_TICK_LINE_HEIGHT, labelMeasure } from './CategoryTick';
import { BREAKABLE_SPACE, wrapLabel } from './wrapLabel';

/**
 * A category label wider than this (px, about 13 characters) is long: an
 * upright chart turns its bars sideways so every label reads in full beside
 * its bar.
 */
export const LONG_LABEL_WIDTH = 80;
/**
 * Most bars an upright chart turns sideways: more (a long daily series) stay
 * upright and tilt their labels, rather than growing a very tall chart.
 */
export const MAX_SIDEWAYS_BARS = 12;
/** Widest a side label runs before it wraps between words, in px. */
const MAX_SIDE_LABEL_WIDTH = 160;
/**
 * Widest the label column gets for one long word; a word wider still is cut
 * (with the full label on hover), so the bars keep their room.
 */
const MAX_SIDE_WORD_WIDTH = 240;
/** Most of the chart's width the label column takes, so bars keep room. */
const MAX_SIDE_COLUMN_SHARE = 0.4;
/** Most lines a side label wraps onto; the rest ends in "…". */
const MAX_SIDE_LINES = 4;
/** Room between a side label and its bar, and before the label, in px. */
const SIDE_LABEL_GAP = 12;
/** Room for the category axis title beside the labels, in px. */
const AXIS_TITLE_WIDTH = 20;
/** Least height of one sideways bar's row, in px. */
const MIN_ROW_HEIGHT = 28;
/** Room above and below a row's label, in px. */
const ROW_PADDING = 12;

export interface SideLabelLayout {
  /** Some label is long: draw the bars sideways. */
  long: boolean;
  /** Width a side label wraps at, in px. */
  labelWidth: number;
  /** Most lines one side label takes. */
  lines: number;
}

/**
 * How the category labels fit beside sideways bars: the widest label sets
 * the label column, up to MAX_SIDE_LABEL_WIDTH (but never narrower than the
 * widest word, up to MAX_SIDE_WORD_WIDTH), and longer labels wrap between
 * words inside it. Labels are long when one is wider than LONG_LABEL_WIDTH
 * and there are at most MAX_SIDEWAYS_BARS of them. On a narrow chart the
 * column takes at most MAX_SIDE_COLUMN_SHARE of `chartWidth`.
 */
export function sideLabelLayout(
  labels: string[],
  fontFamily = '',
  chartWidth = 0,
): SideLabelLayout {
  const measure = labelMeasure(fontFamily);
  let widestLabel = 0;
  let widestWord = 0;
  for (const label of labels) {
    widestLabel = Math.max(widestLabel, measure(label));
    for (const word of label.split(BREAKABLE_SPACE)) {
      if (word) widestWord = Math.max(widestWord, measure(word));
    }
  }
  const labelWidth = Math.min(
    Math.max(
      Math.min(widestWord, MAX_SIDE_WORD_WIDTH),
      Math.min(widestLabel, MAX_SIDE_LABEL_WIDTH),
    ),
    chartWidth > 0
      ? Math.max(LONG_LABEL_WIDTH, chartWidth * MAX_SIDE_COLUMN_SHARE)
      : Infinity,
  );
  let lines = 1;
  if (labelWidth > 0) {
    for (const label of labels) {
      lines = Math.max(
        lines,
        wrapLabel(label, labelWidth, MAX_SIDE_LINES, measure).lines.length,
      );
    }
  }
  return {
    long: widestLabel > LONG_LABEL_WIDTH && labels.length <= MAX_SIDEWAYS_BARS,
    labelWidth,
    lines,
  };
}

/** Width of the category axis of sideways bars, in px. */
export const sideAxisWidth = (labelWidth: number, withTitle: boolean) =>
  Math.ceil(labelWidth) + SIDE_LABEL_GAP + (withTitle ? AXIS_TITLE_WIDTH : 0);

/** Height one sideways bar's row needs for a label of `lines` lines, in px. */
export const sideRowHeight = (lines: number) =>
  Math.max(MIN_ROW_HEIGHT, lines * CATEGORY_TICK_LINE_HEIGHT + ROW_PADDING);

export type SideCategoryTickProps = Partial<YAxisTickContentProps> & {
  /** Width the label wraps at, from `sideLabelLayout`. */
  labelWidth?: number;
  /** Changes when web fonts finish loading, so the label is measured again. */
  fontsVersion?: number;
  /** The chart's font, which labels are measured in. */
  fontFamily?: string;
};

/**
 * A sideways bar's category label, in full beside its bar: it wraps between
 * words at `labelWidth`, and its lines are centred on the bar.
 */
export function SideCategoryTick({
  x,
  y,
  payload,
  index = 0,
  tickFormatter,
  fill,
  labelWidth = 0,
  fontFamily = '',
}: SideCategoryTickProps) {
  const measure = labelMeasure(fontFamily);
  const value = payload?.value;
  const text = tickFormatter
    ? tickFormatter(value, index)
    : String(value ?? '');
  const { lines, truncated } = wrapLabel(
    text,
    labelWidth,
    MAX_SIDE_LINES,
    measure,
  );
  const top = Number(y) - ((lines.length - 1) * CATEGORY_TICK_LINE_HEIGHT) / 2;

  return (
    // Only a word wider than the column, or a label past MAX_SIDE_LINES, is
    // cut: the full label is the group's title (hover).
    <g>
      {truncated && <title>{text}</title>}
      <text
        x={x}
        y={top}
        className="recharts-text recharts-cartesian-axis-tick-value"
        textAnchor="end"
        fill={fill}
        style={{ fontSize: '0.75rem' }}
      >
        {lines.map((line, i) => (
          <tspan
            key={i}
            x={x}
            // The first line's middle sits on the row's middle line.
            dy={i === 0 ? '0.355em' : CATEGORY_TICK_LINE_HEIGHT}
          >
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
}
