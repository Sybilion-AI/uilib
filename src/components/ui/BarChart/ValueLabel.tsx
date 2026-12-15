import type { SVGProps } from 'react';

import type { BarChartDatum } from './BarChart.types';
import { measureLabel } from './wrapLabel';

/** Text size of a value printed on a bar. */
export const VALUE_LABEL_FONT_SIZE = '0.6875rem';
/** Height of one line of value text, in px. */
const VALUE_LABEL_HEIGHT = 14;
/** Gap between a bar's end and its value, in px. */
const VALUE_LABEL_GAP = 4;
/** Room kept clear on each side of a value over an upright bar, in px. */
const VALUE_LABEL_SIDE_ROOM = 2;
/** Room over upright bars (or right of sideways ones) for the tallest bar's value. */
export const VALUE_LABEL_TOP_MARGIN = VALUE_LABEL_HEIGHT + VALUE_LABEL_GAP;
/** A sideways chart's values may take at most this share of its width. */
const MAX_VALUE_LABEL_SHARE = 0.25;

const isNumber = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);

/**
 * A stack's total and the key of its last drawn piece, where the total is
 * printed; none for an empty stack or one with a piece below zero (its
 * pieces grow both ways, so there is no one end to print it at).
 */
export function stackTotal(
  row: BarChartDatum,
  keys: readonly string[],
): { on: string; total: number } | undefined {
  let total = 0;
  let on: string | undefined;
  for (const key of keys) {
    const v = row[key];
    if (!isNumber(v)) continue;
    if (v < 0) return undefined;
    total += v;
    on = key;
  }
  // Rounded off float noise (0.1 + 0.2), which would print as a long value.
  return on === undefined
    ? undefined
    : { on, total: Number(total.toPrecision(15)) };
}

/**
 * The value printed past a series' bar in `row`: in grouped mode the bar's
 * own value; in stacked mode the stack's total, on its last drawn piece only.
 */
export function barValue(
  row: BarChartDatum,
  key: string,
  keys: readonly string[],
  stacked: boolean,
): number | undefined {
  if (!stacked) {
    const v = row[key];
    return isNumber(v) ? v : undefined;
  }
  const stack = stackTotal(row, keys);
  return stack?.on === key ? stack.total : undefined;
}

/** Every value that would be printed, formatted, to measure the widest. */
export function valueLabelTexts(
  data: BarChartDatum[],
  keys: readonly string[],
  stacked: boolean,
  format: (value: number) => string,
): string[] {
  const texts: string[] = [];
  for (const row of data) {
    for (const key of keys) {
      const v = barValue(row, key, keys, stacked);
      if (v !== undefined) texts.push(format(v));
    }
  }
  return texts;
}

/** Width (px) of the widest of `texts` in the value labels' font. */
export function widestValueLabel(texts: string[], fontFamily = ''): number {
  let widest = 0;
  for (const text of texts) {
    widest = Math.max(
      widest,
      measureLabel(text, VALUE_LABEL_FONT_SIZE, fontFamily),
    );
  }
  return widest;
}

/** recharts' default gap between categories, as a share of each side of a band. */
const CATEGORY_GAP_SHARE = 0.1;
/** recharts' default gap between the bars of one category, in px. */
const BAR_GAP = 4;

/**
 * Distance between the centres of neighbouring values, in px, laid out as
 * recharts lays out bars: each category gets a band; one bar a category
 * (or a stack) has the next value a band away; grouped bars split the band,
 * less the category gaps, with a 4px gap between them. A bar narrower than
 * its share (maxBarSize) keeps its centre there.
 */
export function valuePitch(
  plotLength: number,
  categories: number,
  barsPerCategory: number,
): number {
  if (categories <= 0) return 0;
  const band = plotLength / categories;
  if (barsPerCategory <= 1) return band;
  const share =
    (band * (1 - 2 * CATEGORY_GAP_SHARE) - (barsPerCategory - 1) * BAR_GAP) /
    barsPerCategory;
  return share + BAR_GAP;
}

/**
 * Whether every value fits beside its bar without running into the next
 * one's: over upright bars the distance between neighbouring values must be
 * as wide as the widest value; beside sideways bars it must be a line of text
 * tall, and the values may take at most a quarter of the chart's width.
 */
export function valueLabelsFit({
  horizontal,
  plotWidth,
  plotHeight,
  categories,
  barsPerCategory,
  widest,
}: {
  horizontal: boolean;
  /** Width of the plot (the chart less its axes), in px. */
  plotWidth: number;
  /** Height of the plot (the chart less its axes), in px. */
  plotHeight: number;
  categories: number;
  /** Visible series a category (1 when stacked). */
  barsPerCategory: number;
  /** Width of the widest value, in px. */
  widest: number;
}): boolean {
  if (categories <= 0 || barsPerCategory <= 0 || widest <= 0) return false;
  if (horizontal) {
    return (
      valuePitch(plotHeight, categories, barsPerCategory) >=
        VALUE_LABEL_HEIGHT &&
      widest + VALUE_LABEL_GAP <= plotWidth * MAX_VALUE_LABEL_SHARE
    );
  }
  return (
    valuePitch(plotWidth, categories, barsPerCategory) >=
    widest + VALUE_LABEL_SIDE_ROOM * 2
  );
}

export interface ValueLabelProps {
  x?: number | string;
  y?: number | string;
  width?: number | string;
  height?: number | string;
  /** The text to print, or nothing for no label. */
  text?: string;
  /** The value is below zero: printed past the bar's far end. */
  negative?: boolean;
  horizontal: boolean;
}

const num = (v: number | string | undefined) =>
  typeof v === 'number' ? v : Number(v ?? 0);

/** A value printed just past the end of its bar. */
export function ValueLabel({
  x,
  y,
  width,
  height,
  text,
  negative,
  horizontal,
}: ValueLabelProps) {
  if (!text) return null;
  const x0 = num(x);
  const y0 = num(y);
  const w = num(width);
  const h = num(height);
  const left = Math.min(x0, x0 + w);
  const right = Math.max(x0, x0 + w);
  const top = Math.min(y0, y0 + h);
  const bottom = Math.max(y0, y0 + h);
  const position: SVGProps<SVGTextElement> = horizontal
    ? {
        x: negative ? left - VALUE_LABEL_GAP : right + VALUE_LABEL_GAP,
        y: (top + bottom) / 2,
        textAnchor: negative ? 'end' : 'start',
        dominantBaseline: 'central',
      }
    : {
        x: (left + right) / 2,
        y: negative ? bottom + VALUE_LABEL_GAP : top - VALUE_LABEL_GAP,
        textAnchor: 'middle',
        dominantBaseline: negative ? 'hanging' : 'auto',
      };
  return (
    <text
      className="bar-chart-value"
      {...position}
      fill="var(--foreground)"
      style={{ fontSize: VALUE_LABEL_FONT_SIZE }}
    >
      {text}
    </text>
  );
}
