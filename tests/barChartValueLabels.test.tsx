import type { ReactNode } from 'react';

import { BarChart } from '#uilib/components/ui/BarChart';
import {
  stackTotal,
  valueLabelsFit,
  valuePitch,
} from '#uilib/components/ui/BarChart/ValueLabel';
import '@testing-library/jest-dom';
import { act, render } from '@testing-library/react';

// recharts' ResponsiveContainer measures the DOM via ResizeObserver, which
// jsdom does not implement; replace it with a fixed-size passthrough so the
// inner chart renders synchronously.
let mockChartWidth = 720;
const CHART_HEIGHT = 300;
jest.mock('recharts', () => {
  const actual = jest.requireActual<typeof import('recharts')>('recharts');
  const React = jest.requireActual<typeof import('react')>('react');

  function ResponsiveContainer({ children }: { children?: ReactNode }) {
    const sized = React.isValidElement<{ width?: number; height?: number }>(
      children,
    )
      ? React.cloneElement(children, {
          width: mockChartWidth,
          height: CHART_HEIGHT,
        })
      : children;
    return React.createElement(
      'div',
      { style: { width: mockChartWidth, height: CHART_HEIGHT } },
      sized,
    );
  }

  return { ...actual, ResponsiveContainer };
});

// The chart reads its own width and its plot box's height through a
// ResizeObserver: report the mocked size at once.
class ResizeObserverMock {
  constructor(
    private readonly cb: (entries: { target: Element; contentRect: DOMRect }[]) => void,
  ) {}
  observe(target: Element) {
    this.cb([
      {
        target,
        contentRect: { width: mockChartWidth, height: CHART_HEIGHT } as DOMRect,
      },
    ]);
  }
  unobserve() {}
  disconnect() {}
}

// jsdom has no layout, so text measures 0px wide. Give text a width of 7px a
// character.
const CHAR_WIDTH = 7;
let rectSpy: jest.SpyInstance;
const originalResizeObserver = globalThis.ResizeObserver;
beforeAll(() => {
  Object.assign(globalThis, { ResizeObserver: ResizeObserverMock });
  rectSpy = jest
    .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockImplementation(function (this: HTMLElement) {
      const width = (this.textContent ?? '').length * CHAR_WIDTH;
      return {
        width,
        height: 16,
        x: 0,
        y: 0,
        top: 0,
        left: 0,
        right: width,
        bottom: 16,
        toJSON: () => ({}),
      } as DOMRect;
    });
});
afterAll(() => {
  rectSpy.mockRestore();
  Object.assign(globalThis, { ResizeObserver: originalResizeObserver });
});
afterEach(() => {
  mockChartWidth = 720;
});

// Invented stages of a price build-up.
const STAGES = [
  { stage: 'Cost', a: 812 },
  { stage: 'Export', a: 905 },
  { stage: 'Delivered', a: 1010 },
];

const values = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('text.bar-chart-value')).map(
    t => t.textContent,
  );

async function renderChart(ui: React.ReactElement) {
  let container!: HTMLElement;
  await act(async () => {
    container = render(ui).container;
  });
  return container;
}

describe('BarChart value labels', () => {
  it('prints each bar value when asked and the bars fit', async () => {
    const container = await renderChart(
      <BarChart
        data={STAGES}
        categoryKey="stage"
        series={[{ key: 'a', label: 'Price' }]}
        showValues
        disableAnimation
      />,
    );
    expect(values(container)).toEqual(['812', '905', '1010']);
  });

  it('prints nothing without showValues', async () => {
    const container = await renderChart(
      <BarChart
        data={STAGES}
        categoryKey="stage"
        series={[{ key: 'a' }]}
        disableAnimation
      />,
    );
    expect(values(container)).toEqual([]);
  });

  it('formats the values with valueFormatter', async () => {
    const container = await renderChart(
      <BarChart
        data={STAGES}
        categoryKey="stage"
        series={[{ key: 'a' }]}
        valueFormatter={v => `$${v}`}
        showValues
        disableAnimation
      />,
    );
    expect(values(container)).toEqual(['$812', '$905', '$1010']);
  });

  it('prints none when the bars are too dense for their values', async () => {
    mockChartWidth = 320;
    const data = Array.from({ length: 30 }, (_, i) => ({
      day: `D${i + 1}`,
      a: 10000 + i,
    }));
    const container = await renderChart(
      <BarChart
        data={data}
        categoryKey="day"
        series={[{ key: 'a' }]}
        showValues
        disableAnimation
      />,
    );
    expect(values(container)).toEqual([]);
  });

  it('prints one total per stacked bar, skipping empty pieces', async () => {
    // Each category carries only one series: one bar each, its own colour.
    const data = [
      { stage: 'Cost', a: 812, b: null },
      { stage: 'Export', a: null, b: 905 },
      { stage: 'Mixed', a: 100, b: 50 },
    ];
    const container = await renderChart(
      <BarChart
        data={data}
        categoryKey="stage"
        series={[{ key: 'a' }, { key: 'b' }]}
        mode="stacked"
        showValues
        disableAnimation
      />,
    );
    expect(values(container)).toEqual(['812', '905', '150']);
  });

  it('leaves out the values of a hidden series', async () => {
    const data = [
      { stage: 'Cost', a: 1, b: 2 },
      { stage: 'Export', a: 3, b: 4 },
    ];
    const container = await renderChart(
      <BarChart
        data={data}
        categoryKey="stage"
        series={[{ key: 'a' }, { key: 'b' }]}
        hiddenKeys={new Set(['b'])}
        onToggleKey={() => {}}
        showValues
        disableAnimation
      />,
    );
    expect(values(container)).toEqual(['1', '3']);
  });
});

describe('stackTotal', () => {
  it('prints no total for a stack with a piece below zero', () => {
    expect(stackTotal({ a: 5, b: -2 }, ['a', 'b'])).toBeUndefined();
    expect(stackTotal({ a: 5, b: 2 }, ['a', 'b'])).toEqual({ on: 'b', total: 7 });
    expect(stackTotal({ a: 5, b: null }, ['a', 'b'])).toEqual({ on: 'a', total: 5 });
    expect(stackTotal({ a: 0.1, b: 0.2 }, ['a', 'b'])?.total).toBe(0.3);
  });
});

describe('valueLabelsFit', () => {
  it('needs an upright slot as wide as the widest value', () => {
    const base = { horizontal: false, plotHeight: 200, widest: 30 };
    const one = { ...base, barsPerCategory: 1 };
    expect(valueLabelsFit({ ...one, plotWidth: 340, categories: 10 })).toBe(true);
    expect(valueLabelsFit({ ...one, plotWidth: 300, categories: 10 })).toBe(false);
  });

  it('spaces grouped values as recharts spaces grouped bars', () => {
    // Two categories of three: bands of 331px, each bar's share 85.6px.
    expect(valuePitch(662, 2, 3)).toBeCloseTo(89.6);
    const base = {
      horizontal: false,
      plotWidth: 662,
      plotHeight: 200,
      categories: 2,
      barsPerCategory: 3,
    };
    expect(valueLabelsFit({ ...base, widest: 85 })).toBe(true);
    expect(valueLabelsFit({ ...base, widest: 100 })).toBe(false);
  });

  it('needs a line of text per sideways bar', () => {
    const base = {
      horizontal: true,
      plotWidth: 600,
      widest: 30,
      barsPerCategory: 1,
    };
    expect(valueLabelsFit({ ...base, plotHeight: 140, categories: 10 })).toBe(true);
    expect(valueLabelsFit({ ...base, plotHeight: 100, categories: 10 })).toBe(false);
  });
});
