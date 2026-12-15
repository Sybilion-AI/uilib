BarChart compares values across categories. Provide rows of data, a category key, and a list of series; choose vertical or horizontal orientation and grouped or stacked mode. Grid, axes, tooltip, and legend follow the shared chart styling.

## When to use

- To compare discrete categories such as regions, models, or scenarios.
- Stacked mode when the per-category total matters as much as the breakdown.
- Horizontal orientation when category labels are long or there are many categories.

## When not to use

- For continuous time series; use ChartAreaInteractive or a line chart instead.
- For part-to-whole of a single total; use DonutChart.

## Do

- Start the value axis at zero so bar lengths stay proportional.
- Pass `valueFormatter` for the axis and `tooltipValueFormatter` for the tooltip (for example with a unit; without it the tooltip prints the raw value); `categoryTickFormatter` and `tooltipLabelFormatter` format the categories (dates, for instance).
- Name the axes with `categoryAxisLabel` and `valueAxisLabel`.
- Long labels go sideways, chosen automatically (no prop): when any category label is wider than 80px (about 13 characters, after `categoryTickFormatter`) and there are at most 12 bars, an upright chart draws horizontal bars (more bars, such as a long daily series, stay upright and tilt). Sideways bars show each label in full beside its bar: it wraps between words onto up to four lines in a column up to 160px wide (up to 240px for one long word, and never more than 40% of the chart), and the chart grows taller, past a given `height` too, so each row fits its label. Only a word wider than the column or a label past four lines is cut, with the full label on hover. A chart asked for horizontal with more than 12 bars keeps its height, and recharts labels as many bars as fit.
- Upright bars (short labels) label every bar, chosen automatically (no prop): when every word fits its bar, a label wraps between words onto up to three lines (a label past three lines ends in "…"); when some word would not fit, every label goes on one line tilted 45°, up to 120px long (longer ends in "…"). A cut label shows in full on hover. When tilted labels get less than 24px each (the bar plus its gap), every n-th bar is labelled, counted back from the last. The axis grows to fit; the tooltip names every bar.
- The legend sits under the chart box (it adds its own height to `height`). It is plain text unless `onToggleKey` is passed; then a click hides or shows a series. Pass `hiddenKeys` too when the host must remember which are hidden.
- `markers` draws a labelled line across the bars at a value, such as the contract price on a should-cost stack bar: `{ value, label, color }`. The label reads "label value", the value printed with `tooltipValueFormatter` (else `valueFormatter`); the value axis stretches to include it.
- For moves either side of zero (monthly % changes), set `zeroLine` and give the series a `negativeColor` for its bars below zero; the legend and the tooltip's dot show the series' own `color`.
- `showValues` prints each bar's value past its end, formatted with `valueFormatter` (a stacked bar prints its total past the stack; none for a stack with a piece below zero). The chart decides by itself whether they fit (no extra prop): over upright bars each bar's slot must be as wide as the widest value, beside sideways bars each bar must be a line of text tall and the values at most a quarter of the chart's width; otherwise it prints none and the tooltip still names every value. The chart makes room above (or right of) the bars for them.
- For one bar per category coloured by its group, give each group its own series with a value only in its own categories and set `mode="stacked"`: each category then draws one full-width bar in its group's colour, and the legend names the groups.
- `disableAnimation` draws the bars at once (for a page that is exported or printed).
