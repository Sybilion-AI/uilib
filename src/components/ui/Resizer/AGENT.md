Resizer lays out panes side by side (or stacked with `vertical`) with a drag handle between each pair. Pane sizes are percentages of the container, kept on each pane as `--width` / `--height` and written to the DOM while dragging, not React state.

## When to use

- To let people share space between adjacent panels: a navigation column and the page, a conversation and its side panel.
- When the split should persist between visits: pass `rememberKey`.

## How to use

- `content` is the list of panes, in order. `sizes` gives the initial split in %; missing ones share the rest equally.
- `minWidths` keeps each pane at a minimum along the resize axis: a number or `"20%"` is percent, `"200px"` is pixels. Both neighbours' mins hold while dragging.
- Handles are focusable separators: arrow keys move the boundary by 1% (Shift: 10%), Home and End to either limit.
- Give the parent a definite width and height; the Resizer fills it.

## When not to use

- For a fixed two-column page layout nobody needs to change; use the page's own columns.
- For panels that open over the page (sheets, drawers, dialogs).
