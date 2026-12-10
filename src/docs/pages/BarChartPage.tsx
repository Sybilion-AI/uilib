import type {
  BarChartDatum,
  BarChartSeries,
} from '#uilib/components/ui/BarChart';
import { BarChart } from '#uilib/components/ui/BarChart';
import BarChartGuidance from '#uilib/components/ui/BarChart/AGENT.md';
import { PageContentSection, SectionHeader } from '#uilib/components/ui/Page';

import { AppPageHeader } from '../components/AppPageHeader/AppPageHeader';
import { DocsGuidance } from '../components/DocsGuidance/DocsGuidance';
import { DocsHeaderActions } from '../docsHeaderActions';

const REVENUE_BY_REGION: BarChartDatum[] = [
  { month: 'Jan', emea: 42, americas: 38, apac: 21 },
  { month: 'Feb', emea: 47, americas: 41, apac: 24 },
  { month: 'Mar', emea: 44, americas: 45, apac: 27 },
  { month: 'Apr', emea: 52, americas: 43, apac: 30 },
  { month: 'May', emea: 49, americas: 48, apac: 33 },
  { month: 'Jun', emea: 55, americas: 51, apac: 35 },
];

const REGION_SERIES: BarChartSeries[] = [
  { key: 'emea', label: 'EMEA' },
  { key: 'americas', label: 'Americas' },
  { key: 'apac', label: 'APAC' },
];

const ACCURACY_BY_MODEL: BarChartDatum[] = [
  { model: 'Baseline', accuracy: 62 },
  { model: 'Seasonal', accuracy: 71 },
  { model: 'Ensemble', accuracy: 79 },
  { model: 'Neural', accuracy: 84 },
];

const ACCURACY_SERIES: BarChartSeries[] = [
  { key: 'accuracy', label: 'Accuracy' },
];

const formatPercent = (value: number) => `${value}%`;

// Seven invented cost drivers: every bar keeps its label, long ones wrap.
const COST_DRIVERS: BarChartDatum[] = [
  { driver: 'Feedstock price change', impact: 12 },
  { driver: 'Energy surcharge', impact: 7 },
  { driver: 'Freight and logistics', impact: 5 },
  { driver: 'Currency effect', impact: -3 },
  { driver: 'Conversion cost', impact: 4 },
  { driver: 'Packaging materials', impact: 2 },
  { driver: 'Supplier margin', impact: 6 },
];

const DRIVER_SERIES: BarChartSeries[] = [{ key: 'impact', label: 'Impact' }];

// An invented should-cost: what a kilo is made of, against the contract.
const COST_STACK: BarChartDatum[] = [
  {
    item: 'Resin A',
    feedstock: 1.263,
    electricity: 0.038,
    heat: 0.012,
    conversion: 0.153,
  },
];

const COST_SERIES: BarChartSeries[] = [
  { key: 'feedstock', label: 'Feedstock' },
  { key: 'electricity', label: 'Electricity' },
  { key: 'heat', label: 'Heat' },
  { key: 'conversion', label: 'Conversion' },
];

const formatUsdPerKg = (value: number) => `${value.toFixed(3)} USD/kg`;

// Invented monthly moves, either side of zero.
const MONTHLY_MOVES: BarChartDatum[] = [
  { month: 'Mar', change: 27 },
  { month: 'Apr', change: 9 },
  { month: 'May', change: 22 },
  { month: 'Jun', change: -14 },
  { month: 'Jul', change: -6 },
  { month: 'Aug', change: 4 },
];

const MOVE_SERIES: BarChartSeries[] = [
  {
    key: 'change',
    label: 'Monthly change',
    color: 'var(--sb-cyan-400)',
    negativeColor: 'var(--sb-red-400)',
  },
];

const formatSignedPercent = (value: number) =>
  `${value > 0 ? '+' : ''}${value}%`;

export default function BarChartPage() {
  return (
    <>
      <AppPageHeader
        breadcrumbs={[{ label: 'BarChart' }]}
        title="BarChart"
        subheader="Categorical bar chart with grouped and stacked modes."
        actions={<DocsHeaderActions />}
      />
      <DocsGuidance source={BarChartGuidance} />
      <PageContentSection>
        <SectionHeader
          title="Grouped"
          description="Monthly revenue by region, side by side."
          withMargin
        />
        <BarChart
          data={REVENUE_BY_REGION}
          categoryKey="month"
          series={REGION_SERIES}
          height={280}
        />
      </PageContentSection>
      <PageContentSection>
        <SectionHeader
          title="Stacked"
          description="The same data stacked to emphasise monthly totals."
          withMargin
        />
        <BarChart
          data={REVENUE_BY_REGION}
          categoryKey="month"
          series={REGION_SERIES}
          mode="stacked"
          height={280}
        />
      </PageContentSection>
      <PageContentSection>
        <SectionHeader
          title="Long category labels"
          description="Every bar keeps its label; long ones wrap onto up to three lines. Bars under 40px wide label every n-th bar."
          withMargin
        />
        <BarChart
          data={COST_DRIVERS}
          categoryKey="driver"
          series={DRIVER_SERIES}
          valueFormatter={formatPercent}
          showLegend={false}
          height={280}
        />
      </PageContentSection>
      <PageContentSection>
        <SectionHeader
          title="Horizontal"
          description="Single series with long category labels and formatted ticks."
          withMargin
        />
        <BarChart
          data={ACCURACY_BY_MODEL}
          categoryKey="model"
          series={ACCURACY_SERIES}
          orientation="horizontal"
          valueFormatter={formatPercent}
          showLegend={false}
          height={240}
        />
      </PageContentSection>
      <PageContentSection>
        <SectionHeader
          title="Price marker"
          description="A should-cost bar with the contract price marked across it (markers)."
          withMargin
        />
        <BarChart
          data={COST_STACK}
          categoryKey="item"
          series={COST_SERIES}
          orientation="horizontal"
          mode="stacked"
          markers={[{ value: 2.03, label: 'Contract' }]}
          valueFormatter={v => v.toFixed(1)}
          tooltipValueFormatter={formatUsdPerKg}
          height={160}
        />
        <BarChart
          data={[
            { ...COST_STACK[0], item: 'Resin A' },
            {
              item: 'Resin B',
              feedstock: 1.189,
              electricity: 0.04,
              heat: 0.01,
              conversion: 0.419,
            },
          ]}
          categoryKey="item"
          series={COST_SERIES}
          mode="stacked"
          markers={[{ value: 1.725, label: 'Contract' }]}
          valueFormatter={v => v.toFixed(1)}
          tooltipValueFormatter={formatUsdPerKg}
          showLegend={false}
          height={240}
        />
      </PageContentSection>
      <PageContentSection>
        <SectionHeader
          title="Plus and minus"
          description="Monthly moves either side of a zero line (zeroLine), falls in their own colour (negativeColor)."
          withMargin
        />
        <BarChart
          data={MONTHLY_MOVES}
          categoryKey="month"
          series={MOVE_SERIES}
          orientation="horizontal"
          zeroLine
          valueFormatter={formatSignedPercent}
          tooltipValueFormatter={formatSignedPercent}
          showLegend={false}
          height={240}
        />
        <BarChart
          data={MONTHLY_MOVES}
          categoryKey="month"
          series={MOVE_SERIES}
          zeroLine
          valueFormatter={formatSignedPercent}
          tooltipValueFormatter={formatSignedPercent}
          showLegend={false}
          height={240}
        />
      </PageContentSection>
    </>
  );
}
