import { CSSProperties, useEffect, useRef, useState } from 'react';

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#uilib/components/ui/Tooltip';

import type { TextWithDeferTooltipProps } from './TextWithDeferTooltip.types';

function TextWithDeferTooltip({
  className,
  children,
  width,
  maxWidth,
  side = 'bottom',
  overTrigger = false,
  delay = 0,
  sideOffset = 0,
  outsideOf,
  ...props
}: TextWithDeferTooltipProps) {
  // Text that fits stays a plain div. Once it has overflowed, the tooltip
  // wrapper stays mounted and only `open` changes: dropping the wrapper on
  // close would rebuild the text element (Radix closes the tooltip on
  // pointerdown), so a click on it would never reach it or a link around it.
  const [withTooltip, setWithTooltip] = useState(false);
  const [open, setOpen] = useState(false);
  const [tooltipStyles, setTooltipStyles] = useState<CSSProperties>({});
  const [offset, setOffset] = useState(sideOffset);
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touch = useRef(false);
  const clearTimer = () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => clearTimer, []);
  const cachedFontSizeRef = useRef<string | null>(null);

  /** Measures the text; when it overflows, sizes the tooltip and returns true. */
  const prepareTooltip = () => {
    if (!ref.current) return false;

    const isOverflowingHorizontally =
      ref.current.scrollWidth - ref.current.clientWidth > 3;
    const isOverflowingVertically =
      ref.current.scrollHeight - ref.current.clientHeight > 3;

    if (!isOverflowingHorizontally && !isOverflowingVertically) return false;

    const styles: CSSProperties = {
      fontSize: cachedFontSizeRef.current || undefined,
    };
    const { width: rectWidth, left, top } = ref.current.getBoundingClientRect();

    // Over or under the text it matches the text; to its side it takes the
    // width it needs (up to `maxWidth`).
    const beside = !overTrigger && (side === 'left' || side === 'right');
    if (!beside || width !== undefined)
      styles.width = `${width ?? rectWidth}px`;
    setOffset(
      sideOffset +
        (overTrigger ? 0 : gapToOutside(ref.current, outsideOf, side)),
    );

    if (!cachedFontSizeRef.current) {
      const { fontSize } = window.getComputedStyle(ref.current);
      cachedFontSizeRef.current = fontSize;
      styles.fontSize = fontSize;
    }

    if (overTrigger) {
      styles.transform = `translate(${left}px, ${top}px) !important`;
    }

    setTooltipStyles(styles);
    setWithTooltip(true);
    return true;
  };

  const handleOpenChange = (next: boolean) => {
    clearTimer();
    if (!next) {
      setOpen(false);
      return;
    }
    if (delay <= 0) {
      setOpen(prepareTooltip());
      return;
    }
    timer.current = setTimeout(() => {
      timer.current = null;
      setOpen(prepareTooltip());
    }, delay);
  };

  const textElement = (
    <div
      ref={ref}
      className={className}
      onPointerEnter={e => {
        touch.current = e.pointerType === 'touch';
      }}
      onMouseEnter={() => {
        // A tap is a click, not a rest: no wait on touch.
        if (delay > 0 && touch.current) return;
        handleOpenChange(true);
      }}
      onMouseLeave={clearTimer}
      // A press ends the wait: opening mid-click would rebuild the text and
      // lose the click.
      onPointerDownCapture={clearTimer}
      {...props}
    >
      {children}
    </div>
  );

  if (!withTooltip) return textElement;

  const tooltipSide = overTrigger ? 'bottom' : side;

  return (
    <Tooltip open={open} onOpenChange={handleOpenChange}>
      <TooltipTrigger asChild>{textElement}</TooltipTrigger>
      {/* Only while open: the over-the-text placement runs a frame loop. */}
      {open && (
        <TooltipContent
          side={tooltipSide}
          sideOffset={offset}
          style={{
            ...(maxWidth !== undefined && { maxWidth: `${maxWidth}px` }),
            ...tooltipStyles,
          }}
          overTrigger={overTrigger}
          // Outside its row, a click in the tooltip is not a click on the row
          // (React bubbles it there through the portal).
          onClick={outsideOf ? e => e.stopPropagation() : undefined}
        >
          {children}
        </TooltipContent>
      )}
    </Tooltip>
  );
}

/** Distance from the text's edge on `side` to the same edge of its closest
 * `selector` ancestor, so the tooltip starts outside that box. */
function gapToOutside(
  el: HTMLElement,
  selector: string | undefined,
  side: 'top' | 'bottom' | 'left' | 'right',
): number {
  const box = selector ? el.closest(selector) : null;
  if (!box) return 0;
  const t = el.getBoundingClientRect();
  const b = box.getBoundingClientRect();
  const gap =
    side === 'right'
      ? b.right - t.right
      : side === 'left'
        ? t.left - b.left
        : side === 'top'
          ? t.top - b.top
          : b.bottom - t.bottom;
  return Math.max(0, gap);
}

export { TextWithDeferTooltip };
