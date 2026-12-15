import {
  detectCadence,
  fillMissingPeriods,
  parseChartDate,
} from '#uilib/components/ui/Chart/chartCadence';
import { buildHistoricalLineData } from '#uilib/components/ui/Chart/lightweight/lightweightForecastChart.helpers';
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

  it('leaves whitespace at every month a quarterly-looking line has no value for', () => {
    const rows = [0, 1, 2, 3, 4, 5, 6].map(i => ({
      date: `2024-0${i + 1}-01`,
      ...(i % 3 === 0 ? { historical: i } : {}),
    }));
    const points = buildHistoricalLineData(rows);
    expect(points.map(p => ('value' in p ? p.value : null))).toEqual([
      0,
      null,
      null,
      3,
      null,
      null,
      6,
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
