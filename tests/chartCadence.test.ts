import {
  detectCadence,
  fillMissingPeriods,
  parseChartDate,
  seriesSpansRows,
} from '#uilib/components/ui/Chart/chartCadence';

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

  it('never draws a line across its own missing periods', () => {
    expect(seriesSpansRows(rows, 'm', 'date', 'month')).toBe(false);
  });
});
