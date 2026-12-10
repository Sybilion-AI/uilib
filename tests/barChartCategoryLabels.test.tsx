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

  it('tilts every label when a word would not fit its bar', () => {
    mockChartWidth = 400;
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
    expect(ticks[1].textContent).toBe('Energy surcharge');
    ticks.forEach((t, i) => {
      expect(t.getAttribute('transform')).toMatch(/^rotate\(-45,/);
      expect(t.getAttribute('text-anchor')).toBe('end');
      // One line: whole, or cut to its slant with the label as a title.
      const text = t.textContent ?? '';
      if (text !== LONG_LABELS[i]) {
        expect(text.endsWith('…')).toBe(true);
        expect(t.parentElement?.querySelector('title')?.textContent).toBe(
          LONG_LABELS[i],
        );
      }
    });
    // The axis grows to hold the longest slanted label.
    expect(Number(axisLine(container).getAttribute('height'))).toBeGreaterThan(
      46,
    );
  });

  it('cuts a tilted label too long for its slant and keeps it as a title', () => {
    mockChartWidth = 400;
    const long = 'A very long category name that cannot fit anywhere at all';
    const { container } = render(
      <BarChart
        data={[...DATA.slice(0, 6), { name: long, value: 1 }]}
        categoryKey="name"
        series={SERIES}
        disableAnimation
      />,
    );
    const last = tickTexts(container)[6];
    expect(last.textContent?.endsWith('…')).toBe(true);
    expect(last.textContent!.length * CHAR_WIDTH).toBeLessThanOrEqual(120);
    expect(last.parentElement?.querySelector('title')?.textContent).toBe(long);
  });

  it('tilts a dense chart and labels every n-th bar, latest first', () => {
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
    // Bars are ~13.5px: every 2nd one, so labels sit 27px apart.
    expect(ticks).toHaveLength(20);
    expect(ticks[ticks.length - 1].textContent).toBe('2026-01-40');
    ticks.forEach(t => {
      expect(t.getAttribute('transform')).toMatch(/^rotate\(-45,/);
      expect(t.textContent).not.toContain('…');
    });
  });

  it('tilts one-word labels that do not fit rather than cutting them', () => {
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
    expect(ticks.map(t => t.textContent)).toEqual(months.map(m => m.month));
    ticks.forEach(t =>
      expect(t.getAttribute('transform')).toMatch(/^rotate\(-45,/),
    );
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
