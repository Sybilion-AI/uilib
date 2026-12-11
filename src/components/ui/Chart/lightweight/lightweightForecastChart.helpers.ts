import type { ChartDataPoint } from '#uilib/components/ui/ChartAreaInteractive/ChartAreaInteractive.types';
import type {
  ChartOptions,
  DeepPartial,
  LineData,
  UTCTimestamp,
  WhitespaceData,
} from 'lightweight-charts';
import { ColorType } from 'lightweight-charts';

import { applyQuantileBandConeToChartData } from '../quantileBandConeChartData';
import { chartDateToUtcTimestamp } from './chartTime';
import type { QuantileBandCustomData } from './quantileBandCustomSeries';

export function buildLightweightChartOptions(args: {
  isDarkTheme: boolean;
  width: number;
  height: number;
  autoSize?: boolean;
}): DeepPartial<ChartOptions> {
  const { isDarkTheme, width, height, autoSize = false } = args;
  return {
    autoSize,
    width: Math.max(1, Math.floor(width)),
    height: Math.max(1, Math.floor(height)),
    layout: {
      background: {
        type: ColorType.Solid,
        color: 'transparent',
      },
      textColor: isDarkTheme ? '#d8dee9' : '#191919',
    },
    grid: {
      vertLines: {
        color: isDarkTheme ? '#2f3440' : '#e6edf3',
      },
      horzLines: {
        color: isDarkTheme ? '#2f3440' : '#e6edf3',
      },
    },
    rightPriceScale: {
      borderVisible: false,
      scaleMargins: {
        top: 0.08,
        bottom: 0.08,
      },
    },
    timeScale: {
      borderVisible: false,
      timeVisible: true,
      secondsVisible: false,
      fixLeftEdge: true,
      fixRightEdge: true,
    },
    localization: {
      locale:
        typeof navigator !== 'undefined' && navigator.language
          ? navigator.language
          : 'en-US',
    },
  };
}

/** A line's points; a row with no value is whitespace, a gap in the line. */
export type LinePoint = LineData<UTCTimestamp> | WhitespaceData<UTCTimestamp>;

function buildLineData(rows: ChartDataPoint[], key: string): LinePoint[] {
  const out: LinePoint[] = rows.map(row => {
    const time = chartDateToUtcTimestamp(row.date);
    const v = row[key];
    return typeof v === 'number' && Number.isFinite(v)
      ? { time, value: v }
      : { time };
  });
  out.sort((a, b) => Number(a.time) - Number(b.time));
  return out;
}

export function buildHistoricalLineData(rows: ChartDataPoint[]): LinePoint[] {
  return buildLineData(rows, 'historical');
}

export function buildForecastLineData(
  rows: ChartDataPoint[],
  forecastKey: string,
): LinePoint[] {
  return buildLineData(rows, forecastKey);
}

export function buildQuantileBandCustomData(
  rows: ChartDataPoint[],
  bandKey: string,
): Array<QuantileBandCustomData | WhitespaceData<UTCTimestamp>> {
  const coned = applyQuantileBandConeToChartData(rows, bandKey);
  const out: Array<QuantileBandCustomData | WhitespaceData<UTCTimestamp>> = [];
  for (const row of coned) {
    const v = row[bandKey];
    if (
      !Array.isArray(v) ||
      v.length !== 2 ||
      typeof v[0] !== 'number' ||
      typeof v[1] !== 'number' ||
      !Number.isFinite(v[0]) ||
      !Number.isFinite(v[1])
    ) {
      // No range: whitespace, a gap in the band.
      out.push({ time: chartDateToUtcTimestamp(row.date) });
      continue;
    }
    out.push({
      time: chartDateToUtcTimestamp(row.date),
      lower: v[0],
      upper: v[1],
    });
  }
  out.sort((a, b) => Number(a.time) - Number(b.time));
  return out;
}

export function findNearestChartRow(
  rows: ChartDataPoint[],
  time: UTCTimestamp,
): ChartDataPoint | null {
  if (!rows.length) return null;
  const target = Number(time) * 1000;
  let best: ChartDataPoint | null = null;
  let bestDist = Infinity;
  for (const row of rows) {
    const t = Number(chartDateToUtcTimestamp(row.date)) * 1000;
    const dist = Math.abs(t - target);
    if (dist < bestDist) {
      bestDist = dist;
      best = row;
    }
  }
  return best;
}
