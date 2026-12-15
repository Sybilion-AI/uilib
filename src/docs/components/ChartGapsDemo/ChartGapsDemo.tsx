import { useState } from 'react';

import { BaseChartWrapper } from '#uilib/components/ui/Chart/components/BaseChartWrapper';
import type { ChartDataPoint } from '#uilib/components/ui/ChartAreaInteractive/ChartAreaInteractive.types';
import type { HistoryItemData } from '#uilib/components/ui/ChartAreaInteractive/chartHistories';
import { Label } from '#uilib/components/ui/Label';
import { Switch } from '#uilib/components/ui/Switch';

/** Invented monthly prices, Jan 2024 to Dec 2025. */
const price = (i: number) =>
  Number((10 + 2 * Math.sin(i / 2.5) + i * 0.15).toFixed(2));
const monthDate = (i: number) =>
  `${2024 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`;

// April and May 2024 have no row at all; September 2024 has a row with no
// value; November 2024 is a value alone between two gaps.
const MISSING_MONTHS: ChartDataPoint[] = Array.from({ length: 24 }, (_, i) => i)
  .filter(i => i !== 3 && i !== 4)
  .map(i =>
    i === 8 || i === 9 || i === 11
      ? { date: monthDate(i) }
      : { date: monthDate(i), historical: price(i) },
  );

// A monthly line with two lines that have a value only every third month: a
// month with no value is a gap, so both are dots, never joined across.
const QUARTERLY_LINES: HistoryItemData[] = [
  { id: 'm', name: 'Monthly price', color: '#000000' },
  { id: 'q', name: 'Quarterly contract price', color: '#216BF7' },
  { id: 's', name: 'Quarterly survey (one quarter missing)', color: '#059643' },
];
const QUARTERLY: ChartDataPoint[] = Array.from({ length: 24 }, (_, i) => ({
  date: monthDate(i),
  historical_m: price(i),
  ...(i % 3 === 0 ? { historical_q: price(i) + 1.5 } : {}),
  ...(i % 3 === 0 && i !== 9 ? { historical_s: price(i) - 1.5 } : {}),
}));

// Business days (no weekends): weekends are not gaps, but Wednesday 10 April
// has no row, so the line breaks there.
const BUSINESS_DAYS: ChartDataPoint[] = (() => {
  const out: ChartDataPoint[] = [];
  for (let d = 1; d <= 30; d += 1) {
    const date = new Date(Date.UTC(2024, 3, d));
    const day = date.getUTCDay();
    if (day === 0 || day === 6 || d === 10) continue;
    out.push({
      date: date.toISOString().slice(0, 10),
      historical: Number((50 + 3 * Math.sin(d / 3)).toFixed(2)),
    });
  }
  return out;
})();

const formatDay = (value: string) =>
  new Date(`${value}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

function Demo({
  title,
  description,
  chartData,
  historyData,
  formatDate,
  smooth,
  isDarkTheme,
  renderId,
}: {
  title: string;
  description: string;
  chartData: ChartDataPoint[];
  historyData?: HistoryItemData[];
  formatDate?: (value: string) => string;
  smooth: boolean;
  isDarkTheme: boolean;
  renderId: string;
}) {
  return (
    <div style={{ marginBottom: 32 }}>
      <h4 style={{ marginBottom: 4 }}>{title}</h4>
      <p style={{ marginBottom: 12 }}>{description}</p>
      <BaseChartWrapper
        renderId={`${renderId}-${smooth ? 'smooth' : 'straight'}`}
        chartData={chartData}
        historyData={historyData}
        formatDate={formatDate}
        historicalLineColor={isDarkTheme ? '#ffffff' : '#000000'}
        loading={false}
        hasCombinedData
        isDarkTheme={isDarkTheme}
        height={260}
        smooth={smooth}
      />
    </div>
  );
}

/**
 * Missing data in the line charts: a period with no row or no value is a gap,
 * the cadence is read from the dates, and `smooth` curves the lines.
 */
export function ChartGapsDemo({ isDarkTheme }: { isDarkTheme: boolean }) {
  const [smooth, setSmooth] = useState(false);
  return (
    <>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          marginBottom: 16,
        }}
      >
        <Switch
          id="chart-gaps-smooth"
          checked={smooth}
          onCheckedChange={setSmooth}
        />
        <Label htmlFor="chart-gaps-smooth">smooth</Label>
      </div>
      <Demo
        title="Missing months"
        description="Apr–May 2024 have no row, Sep–Oct 2024 no value: the line breaks at both. Nov 2024, alone between two gaps, is a dot."
        chartData={MISSING_MONTHS}
        smooth={smooth}
        isDarkTheme={isDarkTheme}
        renderId="gaps-missing-months"
      />
      <Demo
        title="Values every third month on a monthly chart"
        description="The blue and green lines have a value only every third month. The months between have no value, so they are gaps: each value is a dot, never a line drawn through months nobody gave a value for."
        chartData={QUARTERLY}
        historyData={QUARTERLY_LINES}
        smooth={smooth}
        isDarkTheme={isDarkTheme}
        renderId="gaps-quarterly"
      />
      <Demo
        title="Business days"
        description="Weekdays only, read as business days: weekends are not gaps, but Wed 10 Apr 2024 has no row, so the line breaks there."
        chartData={BUSINESS_DAYS}
        formatDate={formatDay}
        smooth={smooth}
        isDarkTheme={isDarkTheme}
        renderId="gaps-business-days"
      />
    </>
  );
}
