import {
  detectCadence,
  fillMissingPeriods,
  parseChartDate,
  seriesSpansRows,
} from '#uilib/components/ui/Chart/chartCadence';
import { buildHistoricalLineData } from '#uilib/components/ui/Chart/lightweight/lightweightForecastChart.helpers';
import { bridgeKey } from '#uilib/components/ui/StackedAreaChart/StackedAreaChart.helpers';
import { generateDriverChartData } from '#uilib/components/widgets/DriverCard/driverPerformanceChartData';

const t = (d: string) => parseChartDate(d)!.time;
const times = (...ds: string[]) => ds.map(t);
const dates = (rows: Array<Record<string, unknown>>) => rows.map(r => r.date);

describe('detectCadence', () => {
  it('reads monthly rows, a missing month included', () => {
    expect(detectCadence(times('2024-01-01', '2024-02-01', '2024-04-01'))).toBe(
      'month',
    );
  });

  it('reads month-end rows as monthly', () => {
    expect(detectCadence(times('2024-01-31', '2024-02-29', '2024-03-31'))).toBe(
      'month',
    );
  });

  it('reads quarterly and yearly rows', () => {
    expect(detectCadence(times('2024-01-01', '2024-04-01', '2024-10-01'))).toBe(
      'quarter',
    );
    expect(detectCadence(times('2020-01-01', '2021-01-01', '2023-01-01'))).toBe(
      'year',
    );
  });

  it('reads weekly, daily and business-day rows', () => {
    expect(detectCadence(times('2024-01-01', '2024-01-08', '2024-01-22'))).toBe(
      'week',
    );
    expect(detectCadence(times('2024-01-06', '2024-01-07', '2024-01-09'))).toBe(
      'day',
    );
    // Friday to Monday, no weekend day anywhere.
    expect(detectCadence(times('2024-01-04', '2024-01-05', '2024-01-08'))).toBe(
      'businessDay',
    );
  });

  it('reads nothing from irregular dates', () => {
    // Monthly, then a mid-month row: not daily.
    expect(
      detectCadence(
        times('2024-01-01', '2024-02-01', '2024-03-01', '2024-03-17'),
      ),
    ).toBeNull();
    // Weekly Fridays with one Thursday: not business days.
    expect(
      detectCadence(times('2024-01-05', '2024-01-11', '2024-01-19')),
    ).toBeNull();
  });

  it('reads nothing from fewer than three dates or unsorted ones', () => {
    expect(detectCadence(times('2024-01-01', '2024-03-01'))).toBeNull();
    expect(
      detectCadence(times('2024-03-01', '2024-01-01', '2024-02-01')),
    ).toBeNull();
  });
});

describe('fillMissingPeriods', () => {
  it('adds an empty row for a missing month', () => {
    const { rows, cadence } = fillMissingPeriods(
      [
        { date: '2024-01-01', v: 1 },
        { date: '2024-02-01', v: 2 },
        { date: '2024-05-01', v: 5 },
      ],
      'date',
    );
    expect(cadence).toBe('month');
    expect(dates(rows)).toEqual([
      '2024-01-01',
      '2024-02-01',
      '2024-03-01',
      '2024-04-01',
      '2024-05-01',
    ]);
    expect(rows[2]).toEqual({ date: '2024-03-01' });
  });

  it('keeps the rows’ date format', () => {
    const { rows } = fillMissingPeriods(
      [{ date: '2024-01' }, { date: '2024-02' }, { date: '2024-04' }],
      'date',
    );
    expect(dates(rows)).toEqual(['2024-01', '2024-02', '2024-03', '2024-04']);
  });

  it('adds missing quarters to quarterly rows, not months', () => {
    const { rows } = fillMissingPeriods(
      [{ date: '2024-01-01' }, { date: '2024-04-01' }, { date: '2024-10-01' }],
      'date',
    );
    expect(dates(rows)).toEqual([
      '2024-01-01',
      '2024-04-01',
      '2024-07-01',
      '2024-10-01',
    ]);
  });

  it('adds no weekend to business-day rows', () => {
    const { rows } = fillMissingPeriods(
      [{ date: '2024-01-04' }, { date: '2024-01-05' }, { date: '2024-01-09' }],
      'date',
    );
    expect(dates(rows)).toEqual([
      '2024-01-04',
      '2024-01-05',
      '2024-01-08',
      '2024-01-09',
    ]);
  });

  it('keeps a missing month inside a short month', () => {
    const { rows } = fillMissingPeriods(
      [{ date: '2023-01-30' }, { date: '2023-03-30' }, { date: '2023-04-30' }],
      'date',
    );
    expect(dates(rows)).toEqual([
      '2023-01-30',
      '2023-02-28',
      '2023-03-30',
      '2023-04-30',
    ]);
  });

  it('leaves rows that are not all dates as they are', () => {
    const rows = [{ date: '1' }, { date: '2' }, { date: '5' }];
    expect(fillMissingPeriods(rows, 'date')).toEqual({ rows, cadence: null });
  });
});

describe('seriesSpansRows', () => {
  const rows = [
    { date: '2024-01-01', m: 1, q: 1, g: 1 },
    { date: '2024-02-01', m: 2 },
    { date: '2024-03-01', m: 3 },
    { date: '2024-04-01', m: 4, q: 4 },
    { date: '2024-05-01', m: 5 },
    { date: '2024-06-01', m: 6 },
    { date: '2024-07-01', m: 7, q: 7, g: 7 },
    { date: '2024-08-01', m: 8 },
    { date: '2024-09-01', m: 9 },
    { date: '2024-10-01', m: 10, q: 10, g: 10 },
  ];

  it('draws a quarterly line across a monthly chart when it misses no quarter', () => {
    expect(seriesSpansRows(rows, 'q', 'date', 'month')).toBe(true);
  });

  it('breaks a quarterly line that misses a quarter', () => {
    expect(seriesSpansRows(rows, 'g', 'date', 'month')).toBe(false);
  });

  it('spans a quarterly forecast joined to its history the month before', () => {
    const joined = rows.map((r, i) => (i === 2 ? { ...r, q: 3 } : r));
    expect(seriesSpansRows(joined.slice(2), 'q', 'date', 'month', true)).toBe(
      true,
    );
  });

  it('spans a line whose dates differ from the other line’s', () => {
    const mixed = [
      { date: '2024-01-01', a: 1 },
      { date: '2024-01-28', b: 1 },
      { date: '2024-02-01', a: 2 },
      { date: '2024-02-28', b: 2 },
      { date: '2024-03-01', a: 3 },
      { date: '2024-03-28', b: 3 },
    ];
    expect(seriesSpansRows(mixed, 'a', 'date', null)).toBe(true);
    expect(seriesSpansRows(mixed, 'b', 'date', null)).toBe(true);
  });

  it('reads a history from its first value', () => {
    // Mar, then Sep, Dec, Mar: June is missing, so no span.
    const history = [
      { date: '2023-03-01', h: 1 },
      { date: '2023-06-01' },
      { date: '2023-09-01', h: 3 },
      { date: '2023-12-01', h: 4 },
      { date: '2024-03-01', h: 5 },
    ];
    expect(seriesSpansRows(history, 'h', 'date', 'month')).toBe(false);
  });

  it('never draws a line across its own missing periods', () => {
    expect(seriesSpansRows(rows, 'm', 'date', 'month')).toBe(false);
  });
});

describe('bridgeKey', () => {
  it('fills a value in straight between its neighbours', () => {
    const rows = [{ x: 'a', p: 1 }, { x: 'b' }, { x: 'c' }, { x: 'd', p: 4 }];
    expect(bridgeKey(rows, 'p').map(r => r.p)).toEqual([1, 2, 3, 4]);
  });
});

describe('the canvas chart’s line data', () => {
  it('leaves whitespace at a month with no row', () => {
    const points = buildHistoricalLineData([
      { date: '2024-01-01', historical: 1 },
      { date: '2024-02-01', historical: 2 },
      { date: '2024-04-01', historical: 4 },
    ]);
    expect(points.map(p => ('value' in p ? p.value : null))).toEqual([
      1,
      2,
      null,
      4,
    ]);
  });
});

describe('the canvas chart’s line data, rows sharing a date', () => {
  it('keeps each time once, the value over whitespace', () => {
    const points = buildHistoricalLineData([
      { date: '2024-01-01', historical: 5 },
      { date: '2024-01-01', forecast_1: 6 },
    ]);
    expect(points).toHaveLength(1);
    expect('value' in points[0] && points[0].value).toBe(5);
  });
});

describe('the driver chart’s data', () => {
  it('ends at the last value and keeps a null inside as a gap', () => {
    const points = generateDriverChartData({
      importance: 50,
      normalized_series: {
        '2024-01-01': 1,
        '2024-02-01': null,
        '2024-03-01': 3,
        '2024-04-01': null,
        '2024-05-01': null,
      },
    } as never);
    expect(points.map(p => p.value)).toEqual([1, null, 3]);
  });
});
