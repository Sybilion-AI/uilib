import { useLayoutEffect, useMemo } from 'react';

import type { XAxisTickContentProps } from 'recharts';

import { BREAKABLE_SPACE, measureLabel, wrapLabel } from './wrapLabel';

/** Most lines a category label wraps onto; the rest ends in "…". */
export const CATEGORY_TICK_MAX_LINES = 3;
/** Height of one label line in px (the chart's text is 12px on 16px). */
export const CATEGORY_TICK_LINE_HEIGHT = 16;
/** The chart's text size (Chart.styl's `.chartContainer`). */
const TICK_FONT_SIZE = '0.75rem';
const TICK_FONT_PX = 12;
/** Room kept free between two neighbouring labels, in px. */
const TICK_GAP = 8;
/**
 * Least room (px along the axis) between two tilted labels: 24px puts their
 * slanted lines 17px apart, against 12px text. On narrower bars only every
 * n-th bar is labelled.
 */
export const MIN_TILT_SLOT = 24;
/** Longest tilted label, in px along its slant; a longer one is cut. */
const MAX_TILTED_WIDTH = 120;
/** Angle of a tilted label, in degrees (it reads up to the right). */
const TILT_ANGLE = -45;
const SIN_TILT = Math.SQRT1_2;
/** Room recharts keeps between the axis line and its labels, in px. */
const TICK_OFFSET = 8;
/** recharts' x axis height, in px, which holds one line of labels. */
const ONE_LINE_AXIS_HEIGHT = 30;

export type CategoryTickProps = Partial<XAxisTickContentProps> & {
  /** Called with this tick's index and the lines of axis height it needs. */
  onLines?: (index: number, lines: number) => void;
  /** Called with this tick's index when it unmounts. */
  onRemove?: (index: number) => void;
  /** Width (px) of the widest word of all the labels, from `categoryLabelSlot`. */
  widestWord?: number;
  /** Changes when web fonts finish loading, so the label is measured again. */
  fontsVersion?: number;
  /** The chart's font, which labels are measured in. */
  fontFamily?: string;
};

/** Measures a label in the chart's text size and `fontFamily`. */
export const labelMeasure =
  (fontFamily = '') =>
  (text: string) =>
    measureLabel(text, TICK_FONT_SIZE, fontFamily);

/** Width (px) of the widest word of all the labels. */
export function widestLabelWord(labels: string[], fontFamily = ''): number {
  const measure = labelMeasure(fontFamily);
  let widest = 0;
  for (const label of labels) {
    for (const word of label.split(BREAKABLE_SPACE)) {
      if (word) widest = Math.max(widest, measure(word));
    }
  }
  return widest;
}

/**
 * An upright bar chart's category label. How every label is drawn is
 * decided once for the chart, from the bar width and the widest word:
 * - each word fits its bar: wrapped between words onto up to
 *   CATEGORY_TICK_MAX_LINES lines inside the bar's slot;
 * - some word would not fit: every label on one line, tilted 45°, and on
 *   bars narrower than MIN_TILT_SLOT only every n-th bar labelled.
 * So every category keeps its label wherever it can, instead of recharts
 * dropping the ones that would overlap. Each tick reports the axis height it
 * needs, in lines, so the axis can grow.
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
  widestWord = 0,
  fontsVersion = 0,
  fontFamily = '',
}: CategoryTickProps) {
  const measure = labelMeasure(fontFamily);
  const value = payload?.value;
  const text = tickFormatter
    ? tickFormatter(value, index)
    : String(value ?? '');
  const barSlot =
    Number(width) > 0 && Number(visibleTicksCount) > 0
      ? Number(width) / Number(visibleTicksCount)
      : 0;
  const wordsFit = barSlot <= 0 || widestWord + TICK_GAP <= barSlot;
  // Label every `step`-th bar when bars are too narrow for a tilted label
  // each, counted back from the last bar, so the latest one keeps its label.
  const tilted = !wordsFit;
  const step =
    tilted && barSlot < MIN_TILT_SLOT ? Math.ceil(MIN_TILT_SLOT / barSlot) : 1;
  const count = Number(visibleTicksCount) || 1;
  const shown = (count - 1 - index) % step === 0;
  // A tilted label ends under its bar and runs down to the left: it gets no
  // more slant than there is room for left of it in the chart.
  const maxWidth = tilted
    ? Math.min(MAX_TILTED_WIDTH, Number(x) / SIN_TILT - TICK_GAP)
    : barSlot > 0
      ? barSlot - TICK_GAP
      : // 0 when the axis has no width yet (or on the server): one line, uncut.
        0;
  // A hidden tick measures nothing.
  const { lines, truncated, slant } = useMemo(() => {
    if (!shown) return { lines: [], truncated: false, slant: 0 };
    const wrapped = wrapLabel(
      text,
      maxWidth,
      tilted ? 1 : CATEGORY_TICK_MAX_LINES,
      measure,
    );
    return {
      ...wrapped,
      slant: tilted ? measure(wrapped.lines[0] ?? '') : 0,
    };
    // fontsVersion: measure again with the loaded font.
  }, [shown, text, maxWidth, tilted, fontsVersion, fontFamily]);
  // Axis height this label needs, in lines of the flat layout.
  const axisLines = !shown
    ? 1
    : tilted
      ? Math.max(
          1,
          1 +
            Math.ceil(
              (TICK_OFFSET +
                (slant + TICK_FONT_PX) * SIN_TILT -
                ONE_LINE_AXIS_HEIGHT) /
                CATEGORY_TICK_LINE_HEIGHT,
            ),
        )
      : lines.length;

  useLayoutEffect(() => {
    onLines?.(index, axisLines);
  }, [index, axisLines, onLines]);
  useLayoutEffect(() => () => onRemove?.(index), [index, onRemove]);

  if (!shown) return null;

  return (
    // The full label of a cut one is the group's title (hover), kept out of
    // the text itself so it is not read twice.
    <g>
      {truncated && <title>{text}</title>}
      {tilted ? (
        <text
          x={x}
          y={y}
          className="recharts-text recharts-cartesian-axis-tick-value"
          textAnchor="end"
          dy="0.71em"
          transform={`rotate(${TILT_ANGLE}, ${x}, ${y})`}
          fill={fill}
          style={{ fontSize: TICK_FONT_SIZE }}
        >
          {lines[0]}
        </text>
      ) : (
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
      )}
    </g>
  );
}
