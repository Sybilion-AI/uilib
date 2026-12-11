StackedAreaChart shows how a total is built from parts over time: cost layers stacked bottom first, an optional margin layer on top, and lines drawn over the stack (for example the prices actually paid). An overlay with `compare` shades the ranges where it sits above or below the stacked total.

## When to use

- A should-cost or cost-breakdown view: raw material, energy, labour and freight adding up to a cost, next to what was paid.
- Any time series where the parts and the total both matter.

## When not to use

- Categories without an x order; use BarChart in stacked mode.
- A single total over time; use ChartAreaInteractive.
- Parts that can be negative: the stack assumes every layer is zero or more.

## Do

- Pass rows in x order, with layer and overlay values as numbers (a numeric string counts as missing). A row where any drawn layer has no value has no stack: every layer and the margin break there (a missing value is never stacked as 0), the tooltip still lists the values the row has, and the row is never compared. A row with a stack but no stack on either side draws no area, so each layer gets a dot at its top there. With dated rows, a period missing between two rows (at the rows' own cadence) is an empty row, so the stack and every line break there. Every area and line is drawn straight between rows unless `smooth` is set; an overlay breaks at a missing value (unless it comes less often than the rows and misses none of its own periods), and no compare zone spans a gap.
- Expect zones to change at rows: a crossing between two rows shows at the next row. Hiding a layer or the compare line in the legend updates the margin, the zones and the weights to match what is drawn.
- Give each layer a `label`; the legend and tooltip use it.
- Keep `margin.pct` in the host's state and pass it on every change; the margin layer stays mounted, so typing does not redraw the chart.
- An overlay value with gaps on both sides (for example one price paid) draws no line, so it gets a dot; set the overlay's `dotLonePoints: false` to leave it out.
- Expect no layer weights in the legend when no row has every layer: a row with a missing layer has no true total.
- Set `yearTicks` for multi-year monthly data so the axis reads one label per year.
- Pass `hiddenKeys` and `onToggleKey` when the host must remember which series are hidden.
- Name the axes with `xAxisLabel` and `yAxisLabel`; pass `tooltipValueFormatter` when the tooltip should read differently from the axis (for example with a unit).

## Don't

- Set `compare` on more than one overlay; only the first is used.
- Rely on areas for one or two rows; below `barsBelow` rows (default 3) the stack draws as bars.
