export type TooltipSide = 'top' | 'bottom' | 'left' | 'right';

export interface TextWithDeferTooltipProps extends Omit<
  React.ComponentProps<'div'>,
  'style'
> {
  width?: number;
  maxWidth?: number;
  side?: TooltipSide;
  overTrigger?: boolean;
  /** Milliseconds the pointer rests on the text before the tooltip opens. Default 0. */
  delay?: number;
  /** Gap in px between the text (or `outsideOf`'s box) and the tooltip. Default 0. */
  sideOffset?: number;
  /** A CSS selector of an ancestor (a sidebar row): the tooltip starts outside
   * that box rather than at the text's own edge. Not with `overTrigger`. */
  outsideOf?: string;
}
