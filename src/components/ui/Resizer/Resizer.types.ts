import type { ReactNode } from 'react';

/** A number or `"20%"` is percent of the container; `"200px"` is pixels. */
export type MinSize = number | `${number}%` | `${number}px`;

/**
 * A pane's size. A number or `"40%"` is a share of the space the px and
 * `auto` panes leave; `"280px"` keeps the pane at that width when the
 * container resizes; `"auto"` sizes the pane by its content and its handles
 * do not move.
 */
export type PaneSize = MinSize | 'auto';

/** @deprecated Use MinSize. */
export type SizeValue = MinSize;

export type ResizerProps = {
  /** Column layout (heights) when true; row layout (widths) when false. */
  vertical?: boolean;
  /** Resizable panes. A drag handle is rendered between each pair. */
  content: ReactNode[];
  /** Initial pane sizes, in content order. Missing % panes share what is left equally. */
  sizes?: (PaneSize | undefined)[];
  /** Min size per pane along the resize axis. */
  minWidths?: (MinSize | undefined)[];
  /** Persist pane sizes in localStorage under this key (namespaced). */
  rememberKey?: string;
  /** Accessible name of each handle. */
  handleLabel?: string;
  className?: string;
};
