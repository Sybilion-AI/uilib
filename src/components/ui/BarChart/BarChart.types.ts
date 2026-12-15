import { HTMLAttributes, ReactNode } from 'react';

export type BarChartDatum = Record<string, string | number | null | undefined>;

export interface BarChartSeries {
  /** Data key of the series in each datum. */
  key: string;
  /** Human-readable label; falls back to the key. */
  label?: ReactNode;
  /** CSS colour; falls back to the built-in series palette. */
  color?: string;
  /**
   * Colour of this series' bars below zero (a fall left of the zero line);
   * without it they keep `color`. The legend shows `color`.
   */
  negativeColor?: string;
}

/** A labelled line across the bars at one value (a contract price). */
export interface BarChartMarker {
  value: number;
  /** Written beside the line, before the value (`Contract`). */
  label?: string;
  /** CSS colour (default: the foreground colour). */
  color?: string;
}

/** Direction the bars grow in: vertical bars rise up, horizontal bars extend right. */
export type BarChartOrientation = 'vertical' | 'horizontal';

export type BarChartMode = 'grouped' | 'stacked';

export interface BarChartProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  'children'
> {
  data: BarChartDatum[];
  /** Data key holding the category label (x axis for vertical bars). */
  categoryKey: string;
  series: BarChartSeries[];
  /**
   * Bar direction (default `vertical`). A vertical chart with a long category
   * label (wider than about 13 characters) draws horizontal bars by itself,
   * so every label reads in full beside its bar.
   */
  orientation?: BarChartOrientation;
  mode?: BarChartMode;
  showLegend?: boolean;
  showTooltip?: boolean;
  showGrid?: boolean;
  /** Formats numeric axis tick values. */
  valueFormatter?: (value: number) => string;
  /** Formats the tooltip's values (for example with a unit); without it they print as they are. */
  tooltipValueFormatter?: (value: number) => string;
  /** Formats the category axis's ticks. */
  categoryTickFormatter?: (value: string | number) => string;
  /** Formats the tooltip's category label. */
  tooltipLabelFormatter?: (value: string | number) => string;
  /** Title of the category axis. */
  categoryAxisLabel?: string;
  /** Title of the value axis. */
  valueAxisLabel?: string;
  /**
   * Keys of hidden series. With it, the host owns visibility; without it
   * (and with onToggleKey) the chart keeps the hidden set itself.
   */
  hiddenKeys?: ReadonlySet<string>;
  /**
   * Called with a series key when its legend entry is clicked. Without it the
   * legend is plain text.
   */
  onToggleKey?: (key: string) => void;
  /**
   * Labelled lines across the bars at a value (a contract price on a cost
   * bar); the value axis stretches to show them. The value prints with
   * `tooltipValueFormatter`, else `valueFormatter`.
   */
  markers?: BarChartMarker[];
  /** Draw a line at zero, for bars either side of it (default: off). */
  zeroLine?: boolean;
  /**
   * Print each bar's value past its end, formatted with `valueFormatter`
   * (default: off). A stacked bar prints its total past the stack. The chart
   * decides by itself whether they fit: when any value would run into the
   * next bar's (dense bars), or beside sideways bars would take more
   * than a quarter of the chart's width, it prints none.
   */
  showValues?: boolean;
  /** Fixed chart height in px; defaults to a 16:9 responsive box. */
  height?: number;
  /** Draw the bars at once, without the grow-in animation. */
  disableAnimation?: boolean;
}
