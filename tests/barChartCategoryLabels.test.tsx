import type { ReactNode } from 'react';

import { BarChart } from '#uilib/components/ui/BarChart';
import '@testing-library/jest-dom';
import { render } from '@testing-library/react';

// recharts' ResponsiveContainer measures the DOM via ResizeObserver, which
// jsdom does not implement; replace it with a fixed-size passthrough so the
// inner chart renders synchronously.
// The chart's width; a test may narrow it.
let mockChartWidth = 720;
jest.mock('recharts', () => {
  const actual = jest.requireActual<typeof import('recharts')>('recharts');
  const React = jest.requireActual<typeof import('react')>('react');

  function ResponsiveContainer({ children }: { children?: ReactNode }) {
    const sized = React.isValidElement<{ width?: number; height?: number }>(
      children,
    )
      ? React.cloneElement(children, { width: mockChartWidth, height: 300 })
      : children;
    return React.createElement(
      'div',
      { style: { width: mockChartWidth, height: 300 } },
      sized,
    );
  }

  return { ...actual, ResponsiveContainer };
});

// jsdom has no layout, so text measures 0px wide and nothing ever overlaps
// or wraps. Give recharts' text measurement a width of 7px a character.
const CHAR_WIDTH = 7;
let rectSpy: jest.SpyInstance;
beforeAll(() => {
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
afterAll(() => rectSpy.mockRestore());
afterEach(() => {
  mockChartWidth = 720;
});

// Seven invented categories with long names, as in a report's bar chart.
const LONG_LABELS = [
  'Feedstock price change',
  'Energy surcharge',
  'Freight and logistics',
  'Currency effect',
  'Conversion cost',
  'Packaging materials',
  'Supplier margin',
];
const DATA = LONG_LABELS.map((name, i) => ({ name, value: 10 + i }));
const SERIES = [{ key: 'value', label: 'Change' }];

const axisLine = (container: HTMLElement) =>
  container.querySelector('.recharts-xAxis .recharts-cartesian-axis-line')!;

const tickTexts = (container: HTMLElement) =>
  Array.from(
    container.querySelectorAll(
      '.recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value',
    ),
  );

describe('BarChart category labels (upright bars)', () => {
  it('shows a label for every bar, even when they would overlap', () => {
    const { container } = render(
      <BarChart
        data={DATA}
        categoryKey="name"
        series={SERIES}
        disableAnimation
      />,
    );
    const ticks = tickTexts(container);
    expect(ticks).toHaveLength(LONG_LABELS.length);
    LONG_LABELS.forEach((label, i) => {
      // Wrapped lines join back to the whole label.
      const words = Array.from(ticks[i].querySelectorAll('tspan'))
        .map(t => t.textContent)
        .join(' ');
      expect(words).toBe(label);
    });
  });

  it('wraps a long label onto several lines and grows the axis for them', () => {
    const { container } = render(
      <BarChart
        data={DATA}
        categoryKey="name"
        series={SERIES}
        disableAnimation
      />,
    );
    const ticks = tickTexts(container);
    const lines = ticks.map(t =>
      Array.from(t.querySelectorAll('tspan')).map(s => s.textContent ?? ''),
    );
    expect(lines[0]).toEqual(['Feedstock', 'price change']);
    const slot = Number(axisLine(container).getAttribute('width')) / 7;
    lines.flat().forEach(line => {
      expect(line.length * CHAR_WIDTH).toBeLessThanOrEqual(slot);
    });
    // Two lines: the axis is one line (16px) taller than recharts' 30px.
    expect(axisLine(container).getAttribute('height')).toBe('46');
  });

  it('cuts a word too wide for its bar and keeps the whole label as a title', () => {
    mockChartWidth = 400;
    const { container } = render(
      <BarChart
        data={DATA}
        categoryKey="name"
        series={SERIES}
        disableAnimation
      />,
    );
    const first = tickTexts(container)[0];
    const firstLine = first.querySelector('tspan')?.textContent ?? '';
    expect(firstLine.endsWith('…')).toBe(true);
    expect(first.parentElement?.querySelector('title')?.textContent).toBe(
      LONG_LABELS[0],
    );
    expect(first.textContent).not.toContain(LONG_LABELS[0]);
    // Still a label under every bar.
    expect(tickTexts(container)).toHaveLength(LONG_LABELS.length);
  });

  it('labels every n-th bar when bars are too narrow for a label each', () => {
    mockChartWidth = 600;
    const days = Array.from({ length: 40 }, (_, i) => ({
      day: `2026-01-${String(i + 1).padStart(2, '0')}`,
      value: i,
    }));
    const { container } = render(
      <BarChart
        data={days}
        categoryKey="day"
        series={SERIES}
        disableAnimation
      />,
    );
    const ticks = tickTexts(container);
    expect(ticks.length).toBeGreaterThan(1);
    expect(ticks.length).toBeLessThan(days.length);
    // None is cut short.
    ticks.forEach(t => {
      const first = t.querySelector('tspan')?.textContent ?? '';
      expect(first).not.toContain('…');
    });
  });

  it('labels every other month in full rather than cutting each one', () => {
    mockChartWidth = 450;
    const months = Array.from({ length: 12 }, (_, i) => ({
      month: `2026-${String(i + 1).padStart(2, '0')}`,
      value: i,
    }));
    const { container } = render(
      <BarChart
        data={months}
        categoryKey="month"
        series={SERIES}
        disableAnimation
      />,
    );
    const ticks = tickTexts(container);
    // The first month's label would run past the plot's left edge.
    expect(ticks.map(t => t.textContent)).toEqual([
      '2026-03',
      '2026-05',
      '2026-07',
      '2026-09',
      '2026-11',
    ]);
  });

  it("keeps a dense chart's labels inside the plot and apart", () => {
    mockChartWidth = 600;
    const days = Array.from({ length: 40 }, (_, i) => ({
      day: `2026-01-${String(i + 1).padStart(2, '0')}`,
      value: i,
    }));
    const { container } = render(
      <BarChart
        data={days}
        categoryKey="day"
        series={SERIES}
        disableAnimation
      />,
    );
    const line = axisLine(container);
    const plotLeft = Number(line.getAttribute('x'));
    const plotRight = plotLeft + Number(line.getAttribute('width'));
    const spans = tickTexts(container).map(t => {
      const half = ((t.textContent ?? '').length * CHAR_WIDTH) / 2;
      const x = Number(t.getAttribute('x'));
      return [x - half, x + half];
    });
    expect(spans[0][0]).toBeGreaterThanOrEqual(plotLeft - 0.01);
    expect(spans[spans.length - 1][1]).toBeLessThanOrEqual(plotRight + 0.01);
    for (let i = 1; i < spans.length; i++) {
      expect(spans[i][0]).toBeGreaterThan(spans[i - 1][1]);
    }
  });

  it('thins one-word labels that do not fit, even on bars over 40px', () => {
    mockChartWidth = 560;
    const days = Array.from({ length: 10 }, (_, i) => ({
      day: `2026-01-${String(i + 10)}`,
      value: i,
    }));
    const { container } = render(
      <BarChart
        data={days}
        categoryKey="day"
        series={SERIES}
        disableAnimation
      />,
    );
    const texts = tickTexts(container).map(t => t.textContent ?? '');
    expect(texts.length).toBeGreaterThan(1);
    expect(texts.length).toBeLessThan(days.length);
    texts.forEach(text => expect(text).not.toContain('…'));
  });

  it('keeps short labels on one line', () => {
    const { container } = render(
      <BarChart
        data={[
          { month: 'Jan', value: 1 },
          { month: 'Feb', value: 2 },
        ]}
        categoryKey="month"
        series={SERIES}
        disableAnimation
      />,
    );
    const ticks = tickTexts(container);
    expect(ticks.map(t => t.textContent)).toEqual(['Jan', 'Feb']);
    expect(axisLine(container).getAttribute('height')).toBe('30');
    ticks.forEach(t => expect(t.querySelectorAll('tspan')).toHaveLength(1));
  });

  it('applies categoryTickFormatter to the label', () => {
    const { container } = render(
      <BarChart
        data={[{ month: 'Jan', value: 1 }]}
        categoryKey="month"
        series={SERIES}
        categoryTickFormatter={v => `Month ${v}`}
        disableAnimation
      />,
    );
    expect(tickTexts(container).map(t => t.textContent)).toEqual(['Month Jan']);
  });
});
