import type { ReactNode } from 'react';

import { BarChart } from '#uilib/components/ui/BarChart';
import {
  type ChartShadedRange,
  resolveShadedRanges,
} from '#uilib/components/ui/Chart';
import { BaseChartWrapper } from '#uilib/components/ui/Chart/components/BaseChartWrapper';
import {
  BacktestChart,
  type BacktestOrigin,
  type BacktestPoint,
  backtestEnd,
} from '#uilib/components/widgets/BacktestChart';
import { spreadLabels } from '#uilib/components/widgets/BacktestChart/BacktestEndLabels';
import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';

// ENG-2793: the chart pieces the client decks need: backtest end labels, a
// price marker and plus/minus bars on BarChart, and shaded date ranges.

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

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Object.assign(globalThis, { ResizeObserver: ResizeObserverMock });

const month = (i: number) =>
  `${2024 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`;

describe('resolveShadedRanges', () => {
  const ROWS = [0, 1, 2, 3, 4, 5].map(i => ({ date: month(i) }));

  it('snaps a range to the rows inside it', () => {
    const [r] = resolveShadedRanges(ROWS, [
      { from: '2024-01-15', to: '2024-04-20', label: 'Holdout' },
    ]);
    // January's period holds the 15th.
    expect(r).toMatchObject({
      x1: month(0),
      x2: month(3),
      label: 'Holdout',
    });
  });

  it('clips a range running past the rows', () => {
    const [r] = resolveShadedRanges(ROWS, [
      { from: '2023-06-01', to: '2025-01-01' },
    ]);
    expect(r).toMatchObject({ x1: month(0), x2: month(5) });
  });

  it('leaves out a range that covers no row, or runs backwards', () => {
    expect(
      resolveShadedRanges(ROWS, [
        { from: '2025-01-01', to: '2025-06-01' },
        { from: '2023-01-01', to: '2023-06-01' },
        { from: month(4), to: month(1) },
      ]),
    ).toEqual([]);
  });

  it('places one date on one row, as an event', () => {
    const [r] = resolveShadedRanges(ROWS, [{ from: month(2), to: month(2) }]);
    expect(r).toMatchObject({ x1: month(2), x2: month(2), isEvent: true });
  });

  it('keeps a longer range inside one row a range, not an event', () => {
    const [r] = resolveShadedRanges(ROWS, [
      { from: '2024-03-05', to: '2024-03-20' },
    ]);
    expect(r).toMatchObject({ x1: month(2), x2: month(2), isEvent: false });
  });

  it('puts a day on the row whose period holds it', () => {
    expect(
      resolveShadedRanges(ROWS, [
        { from: '2024-03-24', to: '2024-03-24' },
        { from: '2024-01-15', to: '2024-04-30' },
        { from: '2024-06-20', to: '2024-06-20' },
      ]),
    ).toMatchObject([
      { x1: month(2), x2: month(2), isEvent: true },
      { x1: month(0), x2: month(3) },
      { x1: month(5), x2: month(5), isEvent: true },
    ]);
    // Past the last row's month: no row.
    expect(
      resolveShadedRanges(ROWS, [{ from: '2024-07-02', to: '2024-07-02' }]),
    ).toEqual([]);
  });

  it('leaves out a long range the rows cut down to one edge row', () => {
    expect(
      resolveShadedRanges(ROWS, [
        { from: '2023-01-01', to: month(0) },
        { from: month(5), to: '2025-06-01' },
        { from: month(5), to: '2025-06' },
      ]),
    ).toEqual([]);
  });

  it('takes a month prefix as covering its rows', () => {
    const [r] = resolveShadedRanges(ROWS, [{ from: '2024-02', to: '2024-04' }]);
    expect(r).toMatchObject({ x1: month(1), x2: month(3) });
  });

  it('clips by value on a number axis', () => {
    const rows = ['1', '2', '3', '4'].map(date => ({ date }));
    expect(
      resolveShadedRanges(rows, [{ from: 0, to: 2.5 }], 'number'),
    ).toMatchObject([{ x1: 1, x2: 2.5 }]);
    expect(
      resolveShadedRanges(rows, [{ from: '5', to: '6' }], 'number'),
    ).toEqual([]);
  });
});

describe('BaseChartWrapper shaded ranges', () => {
  const ROWS = [0, 1, 2, 3, 4, 5].map(i => ({
    date: month(i),
    historical: 10 + i,
  }));
  const RANGES: ChartShadedRange[] = [
    { from: month(1), to: month(3), label: 'Holdout' },
    { from: month(4), to: month(4), label: 'Outage' },
  ];

  it('shades a range and marks a single date with a dashed line', async () => {
    const { container } = render(
      <BaseChartWrapper
        renderId="shaded"
        chartData={ROWS}
        loading={false}
        hasCombinedData
        isDarkTheme={false}
        disableAnimation
        shadedRanges={RANGES}
      />,
    );
    // Recharts places reference shapes a render after the chart.
    expect(await screen.findByText('Holdout')).toBeInTheDocument();
    expect(container.querySelectorAll('.shaded-range').length).toBe(1);
    const line = container.querySelector('.shaded-range-line line');
    expect(line).toHaveAttribute('stroke-dasharray', '3 3');
    expect(screen.getByText('Outage')).toBeInTheDocument();
  });

  it('draws nothing extra without ranges', () => {
    const { container } = render(
      <BaseChartWrapper
        renderId="plain"
        chartData={ROWS}
        loading={false}
        hasCombinedData
        isDarkTheme={false}
        disableAnimation
      />,
    );
    expect(container.querySelector('.recharts-reference-area')).toBeNull();
    expect(container.querySelector('.recharts-reference-line')).toBeNull();
  });
});

describe('BarChart markers and plus/minus bars', () => {
  const COST = [{ item: 'Resin', feed: 1.2, energy: 0.1 }];
  const COST_SERIES = [
    { key: 'feed', label: 'Feed' },
    { key: 'energy', label: 'Energy' },
  ];

  it('marks a labelled value across the bars, past the bars too', async () => {
    const { container } = render(
      <BarChart
        data={COST}
        categoryKey="item"
        series={COST_SERIES}
        orientation="horizontal"
        mode="stacked"
        markers={[{ value: 2.03, label: 'Contract' }]}
        tooltipValueFormatter={v => `${v.toFixed(3)} USD/kg`}
        disableAnimation
      />,
    );
    expect(
      await screen.findByText('Contract 2.030 USD/kg'),
    ).toBeInTheDocument();
    expect(container.querySelectorAll('.bar-chart-marker').length).toBe(1);
    // The value axis stretches to the marker, beyond the 1.3 bar.
    const ticks = [
      ...container.querySelectorAll(
        '.recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value',
      ),
    ].map(t => Number(t.textContent));
    expect(Math.max(...ticks)).toBeGreaterThanOrEqual(2.03);
  });

  it('prints a marker with no label as its value', async () => {
    const { container } = render(
      <BarChart
        data={COST}
        categoryKey="item"
        series={COST_SERIES}
        markers={[{ value: 2.25 }]}
        valueFormatter={v => `${v}!`}
        disableAnimation
      />,
    );
    // Not a tick: the marker's own label.
    expect(await screen.findByText('2.25!')).toBeInTheDocument();
    expect(container.querySelectorAll('.bar-chart-marker').length).toBe(1);
  });

  const MOVES = [
    { month: 'Mar', change: 27 },
    { month: 'Jun', change: -14 },
    { month: 'Jul', change: 5 },
  ];

  it('colours falls with negativeColor and draws the zero line', async () => {
    const { container } = render(
      <BarChart
        data={MOVES}
        categoryKey="month"
        series={[
          {
            key: 'change',
            color: 'rgb(0, 0, 255)',
            negativeColor: 'rgb(255, 0, 0)',
          },
        ]}
        zeroLine
        disableAnimation
      />,
    );
    await screen.findAllByText('Mar');
    await new Promise(r => setTimeout(r, 0));
    expect(container.querySelectorAll('.bar-chart-zero-line').length).toBe(1);
    const fills = [
      ...container.querySelectorAll('.recharts-bar-rectangle path'),
    ].map(p => p.getAttribute('fill'));
    expect(fills).toEqual([
      'var(--color-change)',
      'rgb(255, 0, 0)',
      'var(--color-change)',
    ]);
  });

  it('keeps one colour and no zero line unless asked', () => {
    const { container } = render(
      <BarChart
        data={MOVES}
        categoryKey="month"
        series={[{ key: 'change' }]}
        disableAnimation
      />,
    );
    expect(container.querySelector('.bar-chart-zero-line')).toBeNull();
    const fills = new Set(
      [...container.querySelectorAll('.recharts-bar-rectangle path')].map(p =>
        p.getAttribute('fill'),
      ),
    );
    expect([...fills]).toEqual(['var(--color-change)']);
  });
});

const ACTUALS: BacktestPoint[] = [100, 110, 120, 130].map((value, i) => ({
  date: month(i),
  value,
}));
const ORIGINS: BacktestOrigin[] = [
  {
    date: month(1),
    value: 110,
    forecast: [
      { date: month(2), value: 125 },
      { date: month(3), value: 143 },
    ],
  },
  {
    date: month(0),
    value: 100,
    forecast: [
      { date: month(1), value: 108 },
      { date: month(2), value: 114 },
    ],
  },
];

describe('backtestEnd', () => {
  it('takes the forecast that lands last, whatever its place', () => {
    expect(backtestEnd(ACTUALS, ORIGINS)).toEqual({
      date: month(3),
      held: 110,
      call: 143,
      print: 130,
    });
  });

  it('has no print when the landing month has no actual', () => {
    expect(backtestEnd(ACTUALS.slice(0, 3), ORIGINS)?.print).toBeNull();
  });

  it('takes the later origin when two land in one month', () => {
    const twin: BacktestOrigin = {
      date: month(2),
      value: 120,
      forecast: [{ date: month(3), value: 131 }],
    };
    expect(backtestEnd(ACTUALS, [...ORIGINS, twin])).toMatchObject({
      held: 120,
      call: 131,
    });
  });

  it('is null with no landing', () => {
    expect(
      backtestEnd(ACTUALS, [{ date: month(0), value: 1, forecast: [] }]),
    ).toBeNull();
  });
});

describe('spreadLabels', () => {
  it('moves close labels apart, each as little as it can', () => {
    expect(spreadLabels([100, 102, 200], 14, 0, 300)).toEqual([100, 114, 200]);
  });

  it('keeps the input order', () => {
    expect(spreadLabels([102, 100], 14, 0, 300)).toEqual([114, 100]);
  });

  it('moves only the label that is past the top', () => {
    expect(spreadLabels([0, 100], 14, 7, 300)).toEqual([7, 100]);
  });

  it('stays inside the plot', () => {
    expect(spreadLabels([298, 299, 300], 14, 0, 300)).toEqual([272, 286, 300]);
    expect(spreadLabels([0, 1], 14, 7, 300)).toEqual([7, 21]);
  });
});

describe('BacktestChart end labels', () => {
  const chart = (props: Partial<Parameters<typeof BacktestChart>[0]> = {}) =>
    render(
      <BacktestChart
        actuals={ACTUALS}
        origins={ORIGINS}
        windows={[2]}
        disableAnimation
        {...props}
      />,
    );

  it('labels held, call and print where the latest forecast lands', async () => {
    chart({ showEndLabels: true });
    expect(await screen.findByText('Held 110')).toBeInTheDocument();
    expect(screen.getByText('Call 143')).toBeInTheDocument();
    expect(screen.getByText('Print 130')).toBeInTheDocument();
  });

  it('takes its own names and number format', async () => {
    chart({
      showEndLabels: true,
      heldLabel: 'Flat',
      formatEndValue: v => v.toFixed(1),
    });
    expect(await screen.findByText('Flat 110.0')).toBeInTheDocument();
  });

  it('drops the label of a hidden group', async () => {
    chart({ showEndLabels: true });
    fireEvent.click(await screen.findByRole('button', { name: /Forecast/ }));
    expect(screen.queryByText('Call 143')).toBeNull();
    expect(screen.getByText('Held 110')).toBeInTheDocument();
  });

  it('has no end labels when later months follow the landing', async () => {
    chart({
      showEndLabels: true,
      actuals: [...ACTUALS, { date: month(4), value: 135 }],
    });
    await screen.findByText('Last price held flat');
    expect(screen.queryByText(/^Held /)).toBeNull();
  });

  it('has no end labels unless asked', async () => {
    chart();
    await screen.findByText('Last price held flat');
    expect(screen.queryByText(/^Held /)).toBeNull();
  });
});
