import type { ReactNode } from 'react';

import { BaseChartWrapper } from '#uilib/components/ui/Chart/components/BaseChartWrapper';
import { ConfidenceBands } from '#uilib/components/ui/Chart/components/ConfidenceBands';
import { ForecastLine } from '#uilib/components/ui/Chart/components/ForecastLine';
import { HistoricalLine } from '#uilib/components/ui/Chart/components/HistoricalLine';
import { LightweightForecastChart } from '#uilib/components/ui/Chart/lightweight/LightweightForecastChart';
import { QuantileBandPaneView } from '#uilib/components/ui/Chart/lightweight/quantileBandCustomSeries';
import { Sparkline } from '#uilib/components/ui/Sparkline';
import { StackedAreaChart } from '#uilib/components/ui/StackedAreaChart';
import {
  COST_KNOWN_KEY,
  MARGIN_KEY,
  compareZones,
  stackRows,
  stackWeights,
} from '#uilib/components/ui/StackedAreaChart/StackedAreaChart.helpers';
import { StackedTooltip } from '#uilib/components/ui/StackedAreaChart/StackedAreaChart.tooltip';
import {
  BacktestChart,
  buildBacktestRows,
} from '#uilib/components/widgets/BacktestChart';
import { DriverPerformanceChart } from '#uilib/components/widgets/DriverCard/DriverPerformanceChart';
import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { ComposedChart } from 'recharts';

// ENG-2505: charts show a missing month as a gap and never smooth values.
// A straight ("linear") recharts path is only M and L commands; every curve
// type (monotone, natural, basis) adds C commands. Each M starts a piece, so
// a line with one gap is two pieces.

jest.mock('recharts', () => {
  const actual = jest.requireActual<typeof import('recharts')>('recharts');
  const React = jest.requireActual<typeof import('react')>('react');

  function ResponsiveContainer({ children }: { children?: ReactNode }) {
    const sized = React.isValidElement<{ width?: number; height?: number }>(
      children,
    )
      ? React.cloneElement(children, { width: 600, height: 360 })
      : children;
    return React.createElement(
      'div',
      { style: { width: 600, height: 360 } },
      sized,
    );
  }

  return { ...actual, ResponsiveContainer };
});

// The canvas chart cannot draw in jsdom: record the series it asks for.
const lwSeriesOptions: Array<Record<string, unknown>> = [];
jest.mock('lightweight-charts', () => {
  const actual =
    jest.requireActual<typeof import('lightweight-charts')>(
      'lightweight-charts',
    );
  // Any method returns another stub, so the chart's set-up calls all succeed.
  const stub = (): unknown =>
    new Proxy(() => stub(), {
      get: (_target, prop) => (prop === 'then' ? undefined : () => stub()),
      apply: () => stub(),
    });
  return {
    ...actual,
    createChart: () =>
      new Proxy(
        {},
        {
          get: (_target, prop) =>
            prop === 'addSeries' || prop === 'addCustomSeries'
              ? (_kind: unknown, options: Record<string, unknown>) => {
                  lwSeriesOptions.push(options ?? {});
                  return stub();
                }
              : () => stub(),
        },
      ),
  };
});

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Object.assign(globalThis, { ResizeObserver: ResizeObserverMock });

const month = (i: number) =>
  `${2024 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`;

/** The `d` of every drawn line and area outline in `container`. */
const paths = (container: HTMLElement, selector = 'path.recharts-curve') =>
  [...container.querySelectorAll(selector)]
    .map(p => p.getAttribute('d') ?? '')
    .filter(d => d.length > 0);

const pieces = (d: string) => (d.match(/M/g) ?? []).length;
const curved = (d: string) => /C/.test(d);

/** The `d` of the line drawn in `stroke`. */
const lineIn = (container: HTMLElement, stroke: string) =>
  container
    .querySelector(`path.recharts-line-curve[stroke="${stroke}"]`)
    ?.getAttribute('d') ?? '';

const lineChart = (props: Partial<Parameters<typeof BaseChartWrapper>[0]>) =>
  render(
    <BaseChartWrapper
      renderId="linear-gaps"
      chartData={[]}
      loading={false}
      hasCombinedData
      isDarkTheme={false}
      disableAnimation
      showEndDots={false}
      {...props}
    />,
  );

describe('ChartLines (BaseChartWrapper, ChartAreaInteractive)', () => {
  // February is missing; March to May are a run; the forecast starts on May.
  const ROWS = [
    { date: month(0), historical_h: 1 },
    { date: month(1) },
    { date: month(2), historical_h: 3 },
    { date: month(3), historical_h: 7 },
    { date: month(4), historical_h: 4, forecast_1: 4 },
    { date: month(5), forecast_1: 9 },
    { date: month(6), forecast_1: 2 },
  ];

  it('draws history and forecast straight, breaks at the missing month and dots the lone point', () => {
    const { container } = lineChart({
      chartData: ROWS,
      historyData: [{ id: 'h', name: 'H', color: '#101010' }],
      forecastData: [{ id: 1, name: 'F', color: '#202020' }],
      dotLonePoints: true,
    });
    const history = lineIn(container, '#101010');
    const forecast = lineIn(container, '#202020');
    expect(curved(history)).toBe(false);
    expect(curved(forecast)).toBe(false);
    // January alone, then March to May.
    expect(pieces(history)).toBe(2);
    expect(pieces(forecast)).toBe(1);
    // January's dot.
    expect(container.querySelectorAll('circle[r="3"]').length).toBe(1);
  });
});

describe('BaseChartWrapper: missing rows and smooth', () => {
  it('breaks a monthly line at a month that has no row at all', () => {
    const { container } = lineChart({
      chartData: [
        { date: month(0), historical: 1 },
        { date: month(1), historical: 2 },
        { date: month(3), historical: 4 },
        { date: month(4), historical: 5 },
      ],
      historicalLineColor: '#101010',
    });
    expect(pieces(lineIn(container, '#101010'))).toBe(2);
  });

  it('never draws a line that looks quarterly across the months it has no value for', () => {
    const { container } = lineChart({
      chartData: [0, 1, 2, 3, 4, 5, 6].map(i => ({
        date: month(i),
        historical: i,
        ...(i % 3 === 0 ? { forecast_1: i } : {}),
      })),
      historicalLineColor: '#101010',
      forecastData: [{ id: 1, name: 'Q', color: '#202020' }],
    });
    // January, April and July each alone: three points, no segment between.
    const d = lineIn(container, '#202020');
    expect(pieces(d)).toBe(3);
    expect(d).not.toMatch(/L/);
    expect(
      container.querySelectorAll('circle[r="3"][fill="#202020"]').length,
    ).toBe(3);
  });

  it('curves the lines only with smooth', () => {
    const rows = [0, 1, 2, 3].map(i => ({ date: month(i), historical: i * i }));
    const straight = lineChart({
      chartData: rows,
      historicalLineColor: '#101010',
    });
    expect(curved(lineIn(straight.container, '#101010'))).toBe(false);
    straight.unmount();
    const smooth = lineChart({
      chartData: rows,
      historicalLineColor: '#101010',
      smooth: true,
    });
    expect(curved(lineIn(smooth.container, '#101010'))).toBe(true);
  });
});

describe('QuantileBands (range band)', () => {
  const range = (low: number, high: number): [number, number] => [low, high];
  const ROWS = [
    { date: month(0), forecast_1: 2, band: range(1, 3) },
    { date: month(1), forecast_1: 3, band: range(2, 5) },
    { date: month(2), forecast_1: 4 },
    { date: month(3), forecast_1: 5, band: range(4, 7) },
    { date: month(4), forecast_1: 6, band: range(5, 9) },
  ];

  it('breaks at a month with no range, and is straight', () => {
    const { container } = lineChart({
      chartData: ROWS,
      forecastData: [{ id: 1, name: 'F', color: '#202020' }],
      quantileBands: [
        {
          key: 'band',
          name: 'Range',
          quantiles: ['low', 'high'],
          opacity: 1,
          color: '#abcdef',
        },
      ],
    });
    const areas = paths(container, 'path.recharts-area-area');
    expect(areas.length).toBe(1);
    expect(curved(areas[0])).toBe(false);
    expect(pieces(areas[0])).toBe(2);
  });
});

describe('BacktestChart', () => {
  // The actual for month 2 is missing; the origin's forecast has no value
  // at month 3 (its second step).
  const ACTUALS = [100, 104, null, 110, 112, 118].flatMap((value, i) =>
    value === null ? [] : [{ date: month(i), value }],
  );
  const ORIGINS = [
    {
      date: month(1),
      value: 104,
      forecast: [
        { date: month(2), value: 106 },
        { date: month(4), value: 111 },
        { date: month(5), value: 115 },
      ],
    },
  ];

  it('holds the baseline on every month from origin to landing', () => {
    const rows = buildBacktestRows(ACTUALS, ORIGINS);
    expect(rows.map(r => r.forecast_1)).toEqual([
      undefined,
      104,
      104,
      104,
      104,
      104,
    ]);
    // The forecast has no value at month 3, and the actuals none at month 2.
    expect(rows[3].forecast_0).toBeUndefined();
    expect(rows[2].historical).toBeUndefined();
  });

  it('breaks the actuals and the forecast at their missing months, all straight', () => {
    const { container } = render(
      <BacktestChart
        actuals={ACTUALS}
        origins={ORIGINS}
        actualColor="#111111"
        forecastColor="#222222"
        baselineColor="#333333"
        disableAnimation
      />,
    );
    const actual = lineIn(container, '#111111');
    const forecast = lineIn(container, '#222222');
    const baseline = lineIn(container, '#333333');
    for (const d of [actual, forecast, baseline]) expect(curved(d)).toBe(false);
    expect(pieces(actual)).toBe(2);
    expect(pieces(forecast)).toBe(2);
    expect(pieces(baseline)).toBe(1);
  });

  it('dots an actual month with no actual on either side', () => {
    const { container } = render(
      <BacktestChart
        actuals={[
          { date: month(0), value: 100 },
          { date: month(2), value: 104 },
          { date: month(3), value: 106 },
        ]}
        origins={[
          {
            date: month(2),
            value: 104,
            forecast: [{ date: month(3), value: 105 }],
          },
        ]}
        actualColor="#111111"
        forecastColor="#222222"
        baselineColor="#333333"
        disableAnimation
      />,
    );
    expect(container.querySelectorAll('circle[fill="#111111"]').length).toBe(1);
  });
});

describe('StackedAreaChart: a missing layer value is never 0', () => {
  const LAYERS = [
    { key: 'raw', label: 'Raw material', color: '#a00000' },
    { key: 'energy', label: 'Energy', color: '#00a000' },
  ];
  const KEYS = LAYERS.map(l => l.key);
  // Energy is missing in March; the price paid is missing in April.
  const DATA = [
    { date: month(0), raw: 3, energy: 1, paid: 5 },
    { date: month(1), raw: 3, energy: 1, paid: 5 },
    { date: month(2), raw: 3, paid: 5 },
    { date: month(3), raw: 3, energy: 1 },
    { date: month(4), raw: 3, energy: 1, paid: 3 },
    { date: month(5), raw: 3, energy: 1, paid: 3 },
  ];

  it('drops the whole stack and its margin on a row with a missing drawn layer', () => {
    const rows = stackRows(DATA, KEYS, 10);
    expect(rows[2].raw).toBeUndefined();
    expect(rows[2].energy).toBeUndefined();
    expect(rows[2][MARGIN_KEY]).toBeUndefined();
    expect(rows[2][COST_KNOWN_KEY]).toBe(0);
    expect(rows[1]).toMatchObject({ raw: 3, energy: 1, [COST_KNOWN_KEY]: 1 });
    expect(rows[1][MARGIN_KEY]).toBeCloseTo(0.4);
  });

  it('keeps a row whose only missing layer is hidden', () => {
    const rows = stackRows(DATA, KEYS, null, ['raw']);
    expect(rows[2]).toMatchObject({ raw: 3, [COST_KNOWN_KEY]: 1 });
    expect(rows[2].energy).toBeUndefined();
  });

  it('leaves the row out of the compare zones and does not bridge the price', () => {
    const rows = stackRows(DATA, KEYS, null);
    // January and February are above (5 > 4); March has no stack and April
    // no price, so nothing joins them; May and June are below (3 < 4).
    expect(compareZones(rows, 'date', KEYS, 'paid')).toEqual([
      { x1: month(0), x2: month(1), kind: 'above' },
      { x1: month(4), x2: month(5), kind: 'below' },
    ]);
  });

  it('takes the weights from a complete row only', () => {
    expect(stackWeights([{ raw: 3, energy: 1 }, { raw: 2 }], KEYS)).toEqual({
      raw: 75,
      energy: 25,
    });
    // No complete row: no weights rather than a share of a partial total.
    expect(stackWeights([{ raw: 2 }, { energy: 1 }], KEYS)).toEqual({});
  });

  it('draws every layer and the price straight, each broken at its gap', () => {
    const { container } = render(
      <StackedAreaChart
        data={DATA}
        xKey="date"
        layers={LAYERS}
        overlays={[{ key: 'paid', label: 'Paid', color: '#0000a0' }]}
        margin={{ pct: 10 }}
      />,
    );
    const outlines = paths(container, 'path.recharts-area-curve');
    expect(outlines.length).toBeGreaterThanOrEqual(2);
    for (const d of outlines) {
      expect(curved(d)).toBe(false);
      expect(pieces(d)).toBe(2);
    }
    const paid = lineIn(container, '#0000a0');
    expect(curved(paid)).toBe(false);
    expect(pieces(paid)).toBe(2);
  });

  it('dots every layer of a complete month with no complete month on either side', () => {
    // March lacks energy and May lacks raw: April is a whole stack alone.
    const { container } = render(
      <StackedAreaChart
        data={[
          { date: month(0), raw: 3, energy: 1 },
          { date: month(1), raw: 3, energy: 1 },
          { date: month(2), raw: 3 },
          { date: month(3), raw: 3, energy: 1 },
          { date: month(4), energy: 1 },
          { date: month(5), raw: 3, energy: 1 },
          { date: month(6), raw: 3, energy: 1 },
        ]}
        xKey="date"
        layers={LAYERS}
        margin={{ pct: 10, color: '#777777' }}
      />,
    );
    // April's three dots: each layer and the margin; the runs on either side
    // draw areas and no dots.
    expect(container.querySelectorAll('circle[fill="#a00000"]').length).toBe(1);
    expect(container.querySelectorAll('circle[fill="#00a000"]').length).toBe(1);
    expect(container.querySelectorAll('circle[fill="#777777"]').length).toBe(1);
  });

  it('dots each complete month when a slower layer leaves them all alone', () => {
    // Energy is quarterly: January, April and July are complete, alone.
    const { container } = render(
      <StackedAreaChart
        data={[0, 1, 2, 3, 4, 5, 6].map(i => ({
          date: month(i),
          raw: 3,
          ...(i % 3 === 0 ? { energy: 1 } : {}),
        }))}
        xKey="date"
        layers={LAYERS}
      />,
    );
    expect(container.querySelectorAll('circle[fill="#a00000"]').length).toBe(3);
    expect(container.querySelectorAll('circle[fill="#00a000"]').length).toBe(3);
  });

  it('shows no weight in the legend when no row is complete', () => {
    render(
      <StackedAreaChart
        data={[
          { date: month(0), raw: 2 },
          { date: month(1), energy: 1 },
          { date: month(2), raw: 2 },
        ]}
        xKey="date"
        layers={LAYERS}
      />,
    );
    expect(screen.queryByText(/%$/)).not.toBeInTheDocument();
  });

  it('dots a price month with no price on either side, when asked', () => {
    const { container } = render(
      <StackedAreaChart
        data={[
          { date: month(0), raw: 3, energy: 1, paid: 5 },
          { date: month(1), raw: 3, energy: 1 },
          { date: month(2), raw: 3, energy: 1, paid: 4 },
          { date: month(3), raw: 3, energy: 1, paid: 6 },
        ]}
        xKey="date"
        layers={LAYERS}
        overlays={[
          { key: 'paid', label: 'Paid', color: '#0000a0', dotLonePoints: true },
        ]}
      />,
    );
    // January alone; March and April join.
    expect(container.querySelectorAll('circle[r="3"]').length).toBe(1);
  });

  it('lists in the tooltip the layer values a broken row does have', () => {
    const config = {
      raw: { label: 'Raw material', color: '#a00000' },
      energy: { label: 'Energy', color: '#00a000' },
      paid: { label: 'Paid', color: '#0000a0' },
    };
    render(
      <StackedTooltip
        active
        label="Mar"
        payload={[{ dataKey: 'paid', name: 'paid', value: 5 }]}
        source={{ date: month(2), raw: 3, paid: 5 }}
        layerKeys={KEYS}
        config={config}
      />,
    );
    expect(screen.getByText('Raw material')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('Paid')).toBeInTheDocument();
    expect(screen.queryByText('Energy')).not.toBeInTheDocument();
  });
});

describe('Other uilib lines draw straight', () => {
  const ROWS = [1, 5, 2, 8, 3].map((v, i) => ({
    date: month(i),
    historical: v,
    forecast: v + 1,
    lower_boundary: v - 1,
    upper_boundary: v + 2,
  }));

  it('Chart HistoricalLine, ForecastLine and ConfidenceBands', () => {
    const { container } = render(
      <ComposedChart width={600} height={300} data={ROWS}>
        <ConfidenceBands color="#cccccc" />
        <HistoricalLine
          color="#101010"
          isDarkTheme={false}
          hidden={false}
          animate={false}
          animationDuration={0}
          animationBegin={0}
        />
        <ForecastLine
          color="#202020"
          isDarkTheme={false}
          hidden={false}
          animate={false}
          animationDuration={0}
          animationBegin={0}
          dataKey="forecast"
        />
      </ComposedChart>,
    );
    const drawn = paths(container);
    expect(drawn.length).toBeGreaterThanOrEqual(3);
    for (const d of drawn) expect(curved(d)).toBe(false);
  });

  it('Sparkline', () => {
    const { container } = render(<Sparkline data={[1, 5, 2, 8, 3]} />);
    const drawn = paths(container);
    expect(drawn.length).toBe(1);
    expect(curved(drawn[0])).toBe(false);
  });

  it('DriverPerformanceChart', () => {
    const { container } = render(
      <DriverPerformanceChart
        driver={
          {
            name: 'Driver',
            normalized_series: Object.fromEntries(
              [1, 5, 2, 8, 3].map((v, i) => [month(i), v]),
            ),
          } as unknown as Parameters<typeof DriverPerformanceChart>[0]['driver']
        }
      />,
    );
    const drawn = paths(container);
    expect(drawn.length).toBe(1);
    expect(curved(drawn[0])).toBe(false);
  });
});

describe('LightweightForecastChart draws straight', () => {
  it('asks for simple (not curved) lines', () => {
    lwSeriesOptions.length = 0;
    render(
      <LightweightForecastChart
        chartData={ROWS_LW}
        forecastData={[{ id: 1, name: 'F' }]}
        isDarkTheme={false}
      />,
    );
    const lines = lwSeriesOptions.filter(o => 'lineType' in o);
    expect(lines.length).toBe(2);
    // lightweight-charts' LineType.Simple is 0 (Curved is 2).
    for (const o of lines) expect(o.lineType).toBe(0);
  });

  it('fills its range band with straight edges', () => {
    const calls: string[] = [];
    const context = new Proxy(
      {},
      {
        get: (_t, prop) =>
          prop in setters
            ? undefined
            : (..._args: unknown[]) => calls.push(String(prop)),
        set: () => true,
      },
    );
    const setters = {
      fillStyle: 1,
      strokeStyle: 1,
      lineWidth: 1,
      globalAlpha: 1,
    };
    const view = new QuantileBandPaneView({ fill: '#ccc', strokeWidth: 1 });
    view.update(
      {
        bars: [0, 1, 2, 3].map(i => ({
          x: i * 10,
          originalData: { time: i, lower: i, upper: i + 2 },
        })),
        barSpacing: 10,
        visibleRange: { from: 0, to: 3 },
      } as unknown as Parameters<QuantileBandPaneView['update']>[0],
      {} as Parameters<QuantileBandPaneView['update']>[1],
    );
    view.renderer().draw(
      {
        useMediaCoordinateSpace: (cb: (s: { context: unknown }) => void) =>
          cb({ context }),
      } as unknown as Parameters<
        ReturnType<QuantileBandPaneView['renderer']>['draw']
      >[0],
      ((price: number) => price * 10) as unknown as Parameters<
        ReturnType<QuantileBandPaneView['renderer']>['draw']
      >[1],
      false,
    );
    expect(calls).toContain('lineTo');
    expect(calls).not.toContain('bezierCurveTo');
  });
});

const ROWS_LW = [1, 5, 2, 8].map((v, i) => ({
  date: month(i),
  historical: i < 3 ? v : undefined,
  forecast_1: i >= 2 ? v : undefined,
}));
