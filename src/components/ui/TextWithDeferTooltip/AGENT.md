TextWithDeferTooltip shows the full value in a tooltip, but only when the text actually overflows its box. It does not cut the text itself: give it a className that does (for one line: `overflow: hidden; white-space: nowrap; text-overflow: ellipsis`, or a line clamp). Fully visible text gets no tooltip, avoiding redundant hover content.

## When to use

- For labels of unpredictable length in constrained spaces, such as table cells or list rows.
- When the full value should remain accessible on hover without widening the layout.

## When not to use

- When the full text is critical and must always be visible; let it wrap instead.
- For identifiers where the end of the string matters; consider SmartTextTruncate.

## Do

- Use overTrigger to position the tooltip directly over the truncated text, which reads like the text expanding in place.
- With overTrigger, put it inside a link or button row freely: the tooltip lets pointer events through, so a click on it reaches the row.
- Hover with a mouse or pen opens it; a touch does not.
- To hold the tooltip back (for example while dragging), call `preventDefault()` in `onPointerEnter`: nothing opens it until the pointer leaves. A `ref` you pass gets the text element; keep a callback ref stable, as it re-attaches while the text is wrapped in the tooltip.
