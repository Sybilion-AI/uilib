import { useLayoutEffect, useMemo } from 'react';

import type { XAxisTickContentProps } from 'recharts';

import { measureLabel, wrapLabel } from './wrapLabel';

/** Most lines a category label wraps onto; the rest ends in "…". */
export const CATEGORY_TICK_MAX_LINES = 3;
/** Height of one label line in px (the chart's text is 12px on 16px). */
export const CATEGORY_TICK_LINE_HEIGHT = 16;
/** The chart's text size (Chart.styl's `.chartContainer`). */
const TICK_FONT_SIZE = '0.75rem';
/** Room kept free between two neighbouring labels, in px. */
const TICK_GAP = 8;

export type CategoryTickProps = Partial<XAxisTickContentProps> & {
  /** Called with this tick's index and the number of lines it drew. */
  onLines?: (index: number, lines: number) => void;
  /** Called with this tick's index when it unmounts. */
  onRemove?: (index: number) => void;
};

const measure = (text: string) => measureLabel(text, TICK_FONT_SIZE);

/**
 * An upright bar chart's category label: it wraps between words onto up to
 * CATEGORY_TICK_MAX_LINES lines inside its own bar's slot, so every
 * category keeps its label instead of recharts dropping the ones that
 * would overlap. It reports how many lines it drew, so the axis can grow.
 */
export function CategoryTick({
  x,
  y,
  width,
  visibleTicksCount,
  payload,
  index = 0,
  tickFormatter,
  fill,
  onLines,
  onRemove,
}: CategoryTickProps) {
  const value = payload?.value;
  const text = tickFormatter
    ? tickFormatter(value, index)
    : String(value ?? '');
  const slot =
    Number(width) > 0 && Number(visibleTicksCount) > 0
      ? Number(width) / Number(visibleTicksCount)
      : 0;
  const { lines, truncated } = useMemo(
    () =>
      wrapLabel(
        text,
        slot > TICK_GAP ? slot - TICK_GAP : 0,
        CATEGORY_TICK_MAX_LINES,
        measure,
      ),
    [text, slot],
  );

  useLayoutEffect(() => {
    onLines?.(index, lines.length);
  }, [index, lines.length, onLines]);
  useLayoutEffect(() => () => onRemove?.(index), [index, onRemove]);

  return (
    <text
      x={x}
      y={y}
      className="recharts-text recharts-cartesian-axis-tick-value"
      textAnchor="middle"
      fill={fill}
      style={{ fontSize: TICK_FONT_SIZE }}
    >
      {truncated && <title>{text}</title>}
      {lines.map((line, i) => (
        <tspan
          key={i}
          x={x}
          // The first line hangs below the axis, as recharts' own tick does.
          dy={i === 0 ? '0.71em' : CATEGORY_TICK_LINE_HEIGHT}
        >
          {line}
        </tspan>
      ))}
    </text>
  );
}
