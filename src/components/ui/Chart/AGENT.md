ChartContainer wraps Recharts charts with the library’s theming, mapping a ChartConfig of labels and colours onto CSS variables. Compose any Recharts chart inside it and reference series colours via var(--color-<key>).

## When to use

- To build bespoke line, bar, or area charts that follow the design system palette.
- When you need full control over Recharts composition but consistent theming.

## When not to use

- For the standard time series experience with range controls and overlays; use ChartAreaInteractive.

## Do

- Define every series in the ChartConfig so labels and colours stay consistent across tooltips and legends.
- With BaseChartWrapper or ChartAreaInteractive, pass `formatTooltipValue` so tooltip numbers match the axis format. A row with no value is always a gap in its line or band (there is no option to draw across it). Dated rows (`YYYY-MM-DD` or `YYYY-MM`) are read for their cadence (daily, business days, weekly, monthly, quarterly, yearly), and a period missing between two rows gets an empty row, so it is a gap too. This holds for every line and band, however its own values are spaced: a line with values only every third month on a monthly chart is dots, never a line across the months between. Lines and bands are straight between points; pass `smooth` for curves.
- `historyOnTop` draws the history lines over the forecast lines, for many faint forecasts that would otherwise cover them.
- `showAxes={false}` draws no axes but keeps a hidden x-axis, so the tooltip still names the row's date; fixed `yMin`/`yMax` (with `autoScaleYAxis={false}`) still set the y range.
- `showEndDots={false}` drops the dot on each line's last point (for many lines drawn as one bundle).
- A value with no value on either side (which its broken line would leave invisible) gets a dot; `dotLonePoints={false}` turns that off.
- `legendVariant="plain"` lists every line (history and forecast alike) in `legendOrder` (their data keys), each a button that calls `onLegendClick` with its data key; the default legend is the analyses selector (forecast icons, +N overflow, latest first). A band with `showInTooltip: false` stays out of the tooltip.
- `xAxisType="number"` places the rows by their `date` read as a number, spaced by value; `xTicks` names the x values to label (for example the first day of each month on a daily chart).
- Use ChartTooltip (not Recharts' Tooltip directly) so a chart narrower than 500px (`NARROW_CHART_PX`) opens its tooltip under the chart instead of over the lines, starting right under the x-axis labels (over any legend below). BaseChartWrapper, ChartAreaInteractive, BarChart, DonutChart, StackedAreaChart and the driver card chart already do. A parent that hides overflow (a chat bubble, a card) can clip it there. Pass `position` to place it yourself.

## Example

- [Chart.example.tsx](src/components/ui/Chart/Chart.example.tsx) — line chart demo with ChartContainer and Recharts.
