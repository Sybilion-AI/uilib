BacktestChart shows how a forecast did in the past against the simplest baseline, the last known value held flat. It draws the actual values (solid), and from each past month a forecast was made in (an origin) the forecast out to one horizon (dashed, with a dot where it lands) and the origin's value held flat over the same months (dotted grey). Under the chart, one line per window says how much of the baseline's error the forecast removes, with both mean absolute percentage errors (MAPE).

## When to use

- To show that a forecast beats knowing only the last price, for one horizon at a time.

## When not to use

- For the latest forecast with its range; use ChartAreaInteractive.
- For every horizon of every vintage at once; use PerformanceChart's spaghetti view.

## Do

- Cut each origin's `forecast` to the horizon shown: its last point is the landing month the scores use.
- Set an origin's `value` to the actual value at the origin month (the last price known when the forecast was made), and leave out an origin with none.
- `windows` (default 24 and 12) are the last N calendar months up to the latest actual; a window longer than the actuals, or with no landing in it, has no line.
- Dates are matched by month (`2024-03-01` and `2024-03-28` are one month), and the chart has one column per month, missing months included. Leave a month with no actual (or no forecast value) out: the line breaks there and is never drawn across it, and a value with gaps on both sides is a dot. Every line is straight between months unless `smooth` is set. The baseline holds its value on every month from the origin to the landing.
- `backtestScore(actuals, origins, months)` is the same computation, for a score shown elsewhere.
- `showEndLabels` labels where the latest forecast lands (the one landing last; of two in one month, the later in `origins`): the value held flat, the forecast's call and the actual print, each beside a dot at its line's end, nudged apart so they don't overlap. Rename them with `heldLabel`, `callLabel`, `printLabel` and format with `formatEndValue`. There is no print label when that month has no actual, and a group hidden from the legend loses its label. The labels sit in a right margin sized to the longest one, and are drawn only when the landing month is the chart's last month (later actuals would run under them). `backtestEnd(actuals, origins)` gives the same three values.
- Only forecasts are dashed: the baseline is dotted and the actuals solid.

## Requires

- `actuals`: one point per month, ISO dates (`2024-03-01`); a date that does not start `YYYY-MM` is left out.
- `origins`: `{ date, value, forecast: [{ date, value }] }`, forecast in date order.
