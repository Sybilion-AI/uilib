import {
  CSSProperties,
  PointerEvent,
  useCallback,
  useRef,
  useState,
} from 'react';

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
  onPointerEnter,
  onPointerLeave,
  ref: callerRef,
  ...props
}: TextWithDeferTooltipProps) {
  // Text that fits stays a plain div. Once it has overflowed, the tooltip
  // wrapper stays mounted and only `open` changes: dropping the wrapper on
  // close would rebuild the text element (Radix closes the tooltip on
  // pointerdown), so a click on it would never reach it or a link around it.
  const [withTooltip, setWithTooltip] = useState(false);
  const [open, setOpen] = useState(false);
  const [tooltipStyles, setTooltipStyles] = useState<CSSProperties>({});
  const ref = useRef<HTMLDivElement>(null);
  const cachedFontSizeRef = useRef<string | null>(null);

  // The caller's ref gets the text element too (we measure it through ours).
  // A callback ref's cleanup (React 19) is kept and run on detach.
  const setRef = useCallback(
    (node: HTMLDivElement | null) => {
      ref.current = node;
      if (typeof callerRef === 'function') {
        const cleanup = callerRef(node);
        if (typeof cleanup !== 'function') return undefined;
        return () => {
          ref.current = null;
          cleanup();
        };
      }
      if (callerRef) callerRef.current = node;
      return undefined;
    },
    [callerRef],
  );
  // Set by a pointer enter the caller prevented, until the pointer leaves:
  // meanwhile nothing opens the tooltip, Radix's own trigger included.
  const enterPreventedRef = useRef(false);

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

    styles.width = `${width ?? rectWidth}px`;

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
    setOpen(next && !enterPreventedRef.current && prepareTooltip());
  };

  // Pointer, not mouse, events: a pen opens it too. A touch does not, as
  // Radix's own trigger ignores touch (a tap is a click, not a hover). The
  // caller's own handler runs first and can stop it with preventDefault.
  const handlePointerEnter = (event: PointerEvent<HTMLDivElement>) => {
    onPointerEnter?.(event);
    enterPreventedRef.current = event.defaultPrevented;
    if (event.defaultPrevented || event.pointerType === 'touch') return;
    handleOpenChange(true);
  };

  const handlePointerLeave = (event: PointerEvent<HTMLDivElement>) => {
    onPointerLeave?.(event);
    enterPreventedRef.current = false;
  };

  const textElement = (
    <div
      {...props}
      ref={setRef}
      className={className}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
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
          style={{
            ...(maxWidth !== undefined && { maxWidth: `${maxWidth}px` }),
            ...tooltipStyles,
          }}
          overTrigger={overTrigger}
        >
          {children}
        </TooltipContent>
      )}
    </Tooltip>
  );
}

export { TextWithDeferTooltip };
