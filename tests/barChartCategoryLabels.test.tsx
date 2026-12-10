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
// Twelve invented short labels (at most 80px at 7px a character), some of
// two words: an upright chart keeps them.
const SHORT_LABELS = [
  'Oil price',
  'Gas',
  'Copper',
  'Nickel',
  'Cobalt',
  'Tin',
  'Zinc',
  'Lead',
  'Steel',
  'Iron ore',
  'Coal',
  'Power',
];
const SHORT_DATA = SHORT_LABELS.map((name, i) => ({ name, value: 10 + i }));
const SERIES = [{ key: 'value', label: 'Change' }];

const axisLine = (container: HTMLElement) =>
  container.querySelector('.recharts-xAxis .recharts-cartesian-axis-line')!;

const tickTexts = (container: HTMLElement) =>
  Array.from(
    container.querySelectorAll(
      '.recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value',
    ),
  );

const sideTickTexts = (container: HTMLElement) =>
  Array.from(
    container.querySelectorAll(
      '.recharts-yAxis-tick-labels .recharts-cartesian-axis-tick-value',
    ),
  );

const tspans = (t: Element) =>
  Array.from(t.querySelectorAll('tspan')).map(s => s.textContent ?? '');

describe('BarChart category labels (long labels)', () => {
  it('turns an upright chart with a long label sideways', () => {
    const { container } = render(
      <BarChart
        data={DATA}
        categoryKey="name"
        series={SERIES}
        disableAnimation
      />,
    );
    // The bottom axis holds the values now, not the names.
    expect(tickTexts(container).map(t => t.textContent)).not.toContain(
      LONG_LABELS[1],
    );
    const ticks = sideTickTexts(container);
    expect(ticks).toHaveLength(LONG_LABELS.length);
    // Every label in full beside its bar, never cut.
    ticks.forEach((t, i) => {
      expect(tspans(t).join(' ')).toBe(LONG_LABELS[i]);
      expect(t.textContent).not.toContain('…');
      expect(t.getAttribute('text-anchor')).toBe('end');
    });
  });

  it('wraps a label longer than the label column between words, uncut', () => {
    const long = 'A very long category name that cannot fit anywhere at all';
    const { container } = render(
      <BarChart
        data={[...DATA.slice(0, 6), { name: long, value: 1 }]}
        categoryKey="name"
        series={SERIES}
        disableAnimation
      />,
    );
    const lines = tspans(sideTickTexts(container)[6]);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(' ')).toBe(long);
    // The label column is at most 160px wide.
    lines.forEach(line =>
      expect(line.length * CHAR_WIDTH).toBeLessThanOrEqual(160),
    );
  });

  it('widens the label column for one long word rather than cut it', () => {
    // 30 characters: 210px, wider than the 160px column.
    const word = 'Polytetrafluoroethylene-coated';
    const { container } = render(
      <BarChart
        data={[{ name: word, value: 1 }]}
        categoryKey="name"
        series={SERIES}
        disableAnimation
      />,
    );
    expect(sideTickTexts(container)[0].textContent).toBe(word);
  });

  it('cuts only a word wider than 240px, keeping the label as a title', () => {
    const word = 'Polytetrafluoroethylene-coated-fasteners';
    const { container } = render(
      <BarChart
        data={[{ name: word, value: 1 }]}
        categoryKey="name"
        series={SERIES}
        disableAnimation
      />,
    );
    const tick = sideTickTexts(container)[0];
    expect(tick.textContent?.endsWith('…')).toBe(true);
    expect(tick.textContent!.length * CHAR_WIDTH).toBeLessThanOrEqual(240);
    expect(tick.parentElement?.querySelector('title')?.textContent).toBe(word);
  });

  it('keeps more than 12 bars upright, even with long labels', () => {
    const many = Array.from({ length: 13 }, (_, i) => ({
      name: `Supplier site number ${i + 1}`,
      value: i,
    }));
    const { container } = render(
      <BarChart
        data={many}
        categoryKey="name"
        series={SERIES}
        disableAnimation
      />,
    );
    // The side axis holds the values; the names stay under the bars.
    expect(sideTickTexts(container).map(t => t.textContent)).not.toContain(
      many[12].name,
    );
    expect(tickTexts(container).length).toBeGreaterThan(0);
  });

  it('grows a chart with a given height when its rows need more room', () => {
    const { container } = render(
      <BarChart
        data={DATA}
        categoryKey="name"
        series={SERIES}
        height={120}
        disableAnimation
      />,
    );
    const box = container.querySelector<HTMLElement>('[data-chart]');
    expect(box?.style.height).toBe('120px');
    expect(box?.style.minHeight).toBe(`${7 * 28 + 30 + 10}px`);
  });

  it('draws full labels beside bars asked for sideways too', () => {
    const { container } = render(
      <BarChart
        data={DATA}
        categoryKey="name"
        series={SERIES}
        orientation="horizontal"
        disableAnimation
      />,
    );
    const ticks = sideTickTexts(container);
    expect(ticks.map(t => tspans(t).join(' '))).toEqual(LONG_LABELS);
  });

  it('grows the chart so each bar has room for its label', () => {
    const { container } = render(
      <BarChart
        data={DATA}
        categoryKey="name"
        series={SERIES}
        disableAnimation
      />,
    );
    const box = container.querySelector<HTMLElement>('[data-chart]');
    // Seven one-line rows of 28px, the value axis (30px) and margins (10px).
    expect(box?.style.minHeight).toBe(`${7 * 28 + 30 + 10}px`);
  });

  it('turns sideways when the formatted label is long', () => {
    const { container } = render(
      <BarChart
        data={[{ month: 'Jan', value: 1 }]}
        categoryKey="month"
        series={SERIES}
        categoryTickFormatter={v => `Deliveries in ${v} 2026`}
        disableAnimation
      />,
    );
    expect(sideTickTexts(container).map(t => t.textContent)).toEqual([
      'Deliveries in Jan 2026',
    ]);
  });
});

describe('BarChart category labels (upright bars)', () => {
  it('shows a label for every bar, even when they would overlap', () => {
    const { container } = render(
      <BarChart
        data={SHORT_DATA}
        categoryKey="name"
        series={SERIES}
        disableAnimation
      />,
    );
    const ticks = tickTexts(container);
    expect(ticks).toHaveLength(SHORT_LABELS.length);
    // Wrapped lines join back to the whole label.
    ticks.forEach((t, i) => expect(tspans(t).join(' ')).toBe(SHORT_LABELS[i]));
  });

  it('wraps a label onto several lines and grows the axis for them', () => {
    const { container } = render(
      <BarChart
        data={SHORT_DATA}
        categoryKey="name"
        series={SERIES}
        disableAnimation
      />,
    );
    const lines = tickTexts(container).map(tspans);
    expect(lines[0]).toEqual(['Oil', 'price']);
    const slot =
      Number(axisLine(container).getAttribute('width')) / SHORT_LABELS.length;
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
        data={SHORT_DATA}
        categoryKey="name"
        series={SERIES}
        disableAnimation
      />,
    );
    const ticks = tickTexts(container);
    expect(ticks.map(t => t.textContent)).toEqual(SHORT_LABELS);
    ticks.forEach(t => {
      expect(t.getAttribute('transform')).toMatch(/^rotate\(-45,/);
      expect(t.getAttribute('text-anchor')).toBe('end');
    });
    // The axis grows to hold the longest slanted label.
    expect(Number(axisLine(container).getAttribute('height'))).toBeGreaterThan(
      30,
    );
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
