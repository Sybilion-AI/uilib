ChartAreaInteractive is the full chart shell for time series data, combining an area chart with a time range selector, a legend with series toggles, and optional forecast overlays. Overlay modes add month pinning, quantile interval bands, or threshold controls on top of the base chart.

## When to use

- To present historical and forecast series together with built-in time range filtering.
- When users need to toggle series visibility, pin a month, or inspect quantile intervals and thresholds.
- As the main visualisation on an analysis or dataset page.

## When not to use

- For a simple static chart without controls; compose ChartContainer with Recharts directly.
- For non-temporal data such as categorical comparisons.

## Do

- Pass loading while data is being fetched so the chart shows its skeleton state.
- Pass `formatTooltipValue` for the tooltip's numbers (they print raw without it). A row with no value is always a gap in its line or band (there is no option to draw across it). Dated rows (`YYYY-MM-DD` or `YYYY-MM`) are read for their cadence (daily, business days, weekly, monthly, quarterly, yearly), and a period missing between two rows gets an empty row, so it is a gap too. This holds for every line and band, however its own values are spaced: a line with values only every third month on a monthly chart is dots, never a line across the months between. Lines and bands are straight between points; pass `smooth` for curves. A value with gaps on both sides gets a dot unless `dotLonePoints` is false.
- `historyOnTop` (passed through to BaseChartWrapper) draws the history lines over the forecasts, `showEndDots={false}` drops the last-point dots; `showAxes={false}` keeps a hidden x-axis so the tooltip still names the date.
- `shadedRanges` (passed through to BaseChartWrapper) shades labelled date ranges behind the bands and lines, such as a holdout or a past shock: `{ from, to, label, color }`, dates in the rows' own format (`2024-03-01`), `to` included. A range covers the rows from the first on or after `from` to the last on or before `to`, cut to the rows shown; a range with no row is not drawn (a period missing between two dated rows now has an empty row, so a range there is drawn), nor is one left on only the first or last row shown. A range whose `from` and `to` are the same date is an event, drawn as a dashed line, and must name a row's date: on a monthly chart, snap a day (`2022-02-24`) to its month's row (`2022-02-01`) yourself. Shade only ranges a person or the data states (a run's holdout, a cited event), not guessed ones.
- For several products, pass `historyData` (one history line each, data key `historical_<id>` in `chartData`) and set each forecast's `continues` to the history it extends. A forecast joins a history only when `continues` names it or there is exactly one history; otherwise it starts on its own first point. Without `historyData`, the single `historical` line works as before.

## Host provides

- `chartData`, `forecastData` built from API
- Optional `historyData` for several history lines, with `continues` on each forecast
- `timeRange` / `onTimeRangeChange` or brush-only range
- Optional `mode`: pin | intervals | thresholds + overlay state

## Requires

- `chartData`; `forecastData`; `loading`; `toggleLegendSeries` / `ensureAnalysisSeriesVisible` when legend is external.

## Empty/loading

- `loading`, `error`; empty data shows chart empty state via host message props.
