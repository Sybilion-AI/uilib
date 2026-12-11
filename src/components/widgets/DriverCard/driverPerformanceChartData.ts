import type { DriverData } from '../DriverMap/driverMapGeography';

export type DriverPerformanceChartPoint = {
  date: Date;
  /** null: no value that month, a gap in the line. */
  value: number | null;
};

/**
 * The last 24 points of `normalized_series` (a null value stays, as a gap),
 * or a fallback sample when it has no value at all.
 */
export function generateDriverChartData(
  driver: DriverData,
  precision: number = 7,
): DriverPerformanceChartPoint[] {
  if (driver.normalized_series) {
    const entries = Object.entries(driver.normalized_series);

    const seriesData = entries
      .map(([date, value]) => {
        let parsedDate: Date;
        try {
          const dateStr = date.toString();

          if (dateStr.includes('-')) {
            parsedDate = new Date(`${dateStr}T00:00:00`);
          } else {
            parsedDate = new Date(dateStr);
          }

          if (Number.isNaN(parsedDate.getTime())) {
            return null;
          }
        } catch {
          return null;
        }

        const numericValue =
          typeof value === 'number'
            ? parseFloat(value.toFixed(precision))
            : null;

        return {
          date: parsedDate,
          value: numericValue,
        };
      })
      .filter((item): item is DriverPerformanceChartPoint => item !== null)
      .sort((a, b) => a.date.getTime() - b.date.getTime())
      .slice(-24);

    if (seriesData.some(p => p.value !== null)) {
      return seriesData;
    }
  }

  const data: DriverPerformanceChartPoint[] = [];
  const baseValue = driver.importance / 100;

  for (let i = 0; i < 12; i++) {
    const randomVariation = (Math.random() - 0.5) * 0.2;
    const value = Math.max(0, Math.min(1, baseValue + randomVariation));
    data.push({
      date: new Date(2023, i, 1),
      value: parseFloat(value.toFixed(precision)),
    });
  }
  return data;
}
