import { HTMLAttributes } from 'react';

export interface SparklineProps extends HTMLAttributes<HTMLDivElement> {
  data: number[];
  width?: number;
  height?: number;
  strokeWidth?: number;
  strokeColor?: string;
  fillColor?: string;
  showValue?: boolean;
  showEndDot?: boolean;
  valueFormatter?: (value: number) => string;
  /** Draw the line as a curve (default: straight between points). */
  smooth?: boolean;
}

export interface SparklineChartData {
  index: number;
  value: number;
}
