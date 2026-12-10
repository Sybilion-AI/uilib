import { useLayoutEffect, useMemo } from 'react';

import type { XAxisTickContentProps } from 'recharts';

import { BREAKABLE_SPACE, measureLabel, wrapLabel } from './wrapLabel';

/** Most lines a category label wraps onto; the rest ends in "…". */
export const CATEGORY_TICK_MAX_LINES = 3;
/** Height of one label line in px (the chart's text is 12px on 16px). */
export const CATEGORY_TICK_LINE_HEIGHT = 16;
/** The chart's text size (Chart.styl's `.chartContainer`). */
const TICK_FONT_SIZE = '0.75rem';
/** Room kept free between two neighbouring labels, in px. */
const TICK_GAP = 8;
/**
 * Bars narrower than this (px) don't each get a label: only every n-th bar
 * is labelled, each label taking n bars' room (`labelSlot`), so a dense
 * chart shows labels that can be read rather than all cut to "J…" or "20…".
 * Labels of one word each (dates, codes) can't wrap, so they thin out as
 * soon as a bar is narrower than the longest of them (`thinBelow`).
 */
export const MIN_LABEL_SLOT = 40;
/** Widest room a label of a dense chart is given, in px; a longer word is cut. */
const MAX_LABEL_SLOT = 96;

export type CategoryTickProps = Partial<XAxisTickContentProps> & {
  /** Called with this tick's index and the number of lines it drew. */
  onLines?: (index: number, lines: number) => void;
  /** Called with this tick's index when it unmounts. */
  onRemove?: (index: number) => void;
  /**
   * Room (px) a label needs on a dense chart: its longest word plus the gap,
   * from `categoryLabelSlot`.
   */
  labelSlot?: number;
  /** Bars narrower than this (px) label every n-th bar only. */
  thinBelow?: number;
  /** Changes when web fonts finish loading, so the label is measured again. */
  fontsVersion?: number;
};

const measure = (text: string) => measureLabel(text, TICK_FONT_SIZE);

/**
 * `labelSlot`: room a label of a dense chart needs so its longest word is
 * not cut, the widest word of all the labels plus the gap, kept between
 * MIN_LABEL_SLOT and MAX_LABEL_SLOT. `thinBelow`: that room when every
 * label is one word (it can't wrap), else MIN_LABEL_SLOT.
 */
export function categoryLabelSlot(labels: string[]): {
  labelSlot: number;
  thinBelow: number;
} {
  let widest = 0;
  let oneWordEach = true;
  for (const label of labels) {
    const words = label.split(BREAKABLE_SPACE).filter(Boolean);
    if (words.length > 1) oneWordEach = false;
    for (const word of words) widest = Math.max(widest, measure(word));
  }
  const labelSlot = Math.min(
    Math.max(widest + TICK_GAP, MIN_LABEL_SLOT),
    MAX_LABEL_SLOT,
  );
  return { labelSlot, thinBelow: oneWordEach ? labelSlot : MIN_LABEL_SLOT };
}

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
  labelSlot = MIN_LABEL_SLOT,
  thinBelow = MIN_LABEL_SLOT,
  fontsVersion = 0,
}: CategoryTickProps) {
  const value = payload?.value;
  const text = tickFormatter
    ? tickFormatter(value, index)
    : String(value ?? '');
  const barSlot =
    Number(width) > 0 && Number(visibleTicksCount) > 0
      ? Number(width) / Number(visibleTicksCount)
      : 0;
  // Label every `step`-th bar when bars are too narrow for a label each,
  // counted back from the last bar whose label fits inside the plot.
  const step =
    barSlot > 0 && barSlot < Math.max(thinBelow, MIN_LABEL_SLOT)
      ? Math.ceil(Math.max(labelSlot, MIN_LABEL_SLOT) / barSlot)
      : 1;
  const count = Number(visibleTicksCount) || 1;
  // A dense chart's label is wider than its bar: leave out the bars at each
  // end whose label would run past the plot, so none is clipped or moved
  // onto its neighbour.
  // At least the middle bar keeps a label on a chart too small for more.
  const edge = Math.min(
    step > 1
      ? Math.ceil(Math.max(0, labelSlot / 2 - barSlot / 2) / barSlot)
      : 0,
    Math.floor((count - 1) / 2),
  );
  const lastShown = count - 1 - edge;
  const shown =
    index >= edge && index <= lastShown && (lastShown - index) % step === 0;
  // 0 when the axis has no width yet (or on the server): one line, uncut.
  const maxWidth = barSlot > 0 ? barSlot * step - TICK_GAP : 0;
  // A hidden tick measures nothing.
  const { lines, truncated } = useMemo(
    () =>
      shown
        ? wrapLabel(text, maxWidth, CATEGORY_TICK_MAX_LINES, measure)
        : { lines: [], truncated: false },
    // fontsVersion: measure again with the loaded font.
    [shown, text, maxWidth, fontsVersion],
  );
  const lineCount = shown ? lines.length : 1;

  useLayoutEffect(() => {
    onLines?.(index, lineCount);
  }, [index, lineCount, onLines]);
  useLayoutEffect(() => () => onRemove?.(index), [index, onRemove]);

  if (!shown) return null;

  return (
    // The full label of a cut one is the group's title (hover), kept out of
    // the text itself so it is not read twice.
    <g>
      {truncated && <title>{text}</title>}
      <text
        x={x}
        y={y}
        className="recharts-text recharts-cartesian-axis-tick-value"
        textAnchor="middle"
        fill={fill}
        style={{ fontSize: TICK_FONT_SIZE }}
      >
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
    </g>
  );
}
