import type { ChartDataPoint } from '#uilib/components/ui/ChartAreaInteractive/ChartAreaInteractive.types';
import type {
  ChartOptions,
  DeepPartial,
  LineData,
  UTCTimestamp,
  WhitespaceData,
} from 'lightweight-charts';
import { ColorType } from 'lightweight-charts';

import { fillMissingPeriods, seriesSpansRows } from '../chartCadence';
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

/**
 * A line's points. A row with no value, or a period missing between two rows
 * (see `chartCadence`), is whitespace: a gap in the line. A line that comes
 * less often than the rows and misses none of its own periods has no
 * whitespace, so it is drawn across them.
 */
export type LinePoint = LineData<UTCTimestamp> | WhitespaceData<UTCTimestamp>;

/**
 * `points` sorted, each time once (a value kept over whitespace) and only
 * finite times: lightweight-charts refuses anything else.
 */
function distinctTimes<P extends { time: UTCTimestamp }>(points: P[]): P[] {
  const sorted = points
    .filter(p => Number.isFinite(Number(p.time)))
    .sort((a, b) => Number(a.time) - Number(b.time));
  const out: P[] = [];
  for (const p of sorted) {
    const last = out[out.length - 1];
    if (last && last.time === p.time) {
      if (Object.keys(last).length === 1) out[out.length - 1] = p;
      continue;
    }
    out.push(p);
  }
  return out;
}

/** The rows with every missing period added, and whether `key` spans rows. */
function filledFor(rows: ChartDataPoint[], key: string) {
  const { rows: filled, cadence } = fillMissingPeriods(rows, 'date');
  return {
    filled,
    spans: seriesSpansRows(
      filled,
      key,
      'date',
      cadence,
      key.startsWith('forecast_'),
    ),
  };
}

function buildLineData(rows: ChartDataPoint[], key: string): LinePoint[] {
  const { filled, spans } = filledFor(rows, key);
  const out: LinePoint[] = [];
  for (const row of filled) {
    const time = chartDateToUtcTimestamp(row.date);
    const v = row[key];
    if (typeof v === 'number' && Number.isFinite(v))
      out.push({ time, value: v });
    else if (!spans) out.push({ time });
  }
  return distinctTimes(out);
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
  const { filled, spans } = filledFor(
    applyQuantileBandConeToChartData(rows, bandKey),
    bandKey,
  );
  const out: Array<QuantileBandCustomData | WhitespaceData<UTCTimestamp>> = [];
  for (const row of filled) {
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
      if (!spans) out.push({ time: chartDateToUtcTimestamp(row.date) });
      continue;
    }
    out.push({
      time: chartDateToUtcTimestamp(row.date),
      lower: v[0],
      upper: v[1],
    });
  }
  return distinctTimes(out);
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
