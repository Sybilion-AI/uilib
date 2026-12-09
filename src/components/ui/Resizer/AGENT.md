Resizer lays out panes side by side (or stacked with `vertical`) with a drag handle between each pair. Sizes are written to the panes as CSS variables (`--resizer-grow`, `--resizer-size`) while dragging, not React state, so dragging does not re-render the panes.

## When to use

- To let people share space between adjacent panels: a navigation column and the page, a conversation and its side panel.
- When the split should persist between visits: pass `rememberKey`; the saved split wins over `sizes` on mount; a later change of `sizes` applies while the pane kinds stay the same, and a change of kinds loads that layout's saved split (one saved split per layout, named by its panes' kinds such as `px pct pct`, so showing or hiding a pane keeps each layout's own; use another key for two layouts of the same kinds; a px pane's latest width is saved once for all layouts; a column saves apart from a row; new `sizes` from the props are saved too).

## How to use

- `content` is the list of panes, in order. `false`, `null`, `undefined`, `''` and `0` are no pane (`[nav, showSide && side]`); `sizes` and `minWidths` still follow `content`'s positions.
- `sizes` gives each pane's starting size:
  - a number or `"40%"`: a share of the space left by the px and `auto` panes; missing ones share what the given ones leave (when they leave nothing, each missing pane gets an equal share and all scale to 100), and the % panes always total 100.
  - `"280px"`: the pane keeps that width when the container resizes (a sidebar). When space runs short, % panes give way before px panes. With no % pane, the last px pane fills the rest.
  - `"auto"`: the pane takes its content's size and the handles beside it do not move and draw no line (give the pane its own edge if it needs one).
- `minWidths` keeps each pane at a minimum along the resize axis: a number or `"20%"` is percent of the container, `"200px"` is pixels. Other units are ignored. Both neighbours' mins hold while dragging; when the container grows again the chosen split comes back.
- Give each pane element a `key` when panes come and go, so the others keep their state. A px pane that stays keeps the latest width the person gave it when another pane is shown or hidden, over that layout's older saved split.
- Mins win over the chosen split. When a min holds a pane above its share, moving a handle beside it re-bases the other panes' shares on what is drawn, so that split may not come back exactly when the container grows again.
- Handles are focusable separators (right-to-left rows are supported): arrow keys move the boundary by 1% of the two panes beside it (Shift: 10%), Home and End to either limit; `aria-valuenow`, `aria-valuemin` and `aria-valuemax` are the pane's share of its pair.
- Give the parent a definite width and height; the Resizer fills it. Panes do not clip their content: an overlay inside a pane can reach past it.

## When not to use

- For a fixed two-column page layout nobody needs to change; use the page's own columns.
- For panels that open over the page (sheets, drawers, dialogs).
