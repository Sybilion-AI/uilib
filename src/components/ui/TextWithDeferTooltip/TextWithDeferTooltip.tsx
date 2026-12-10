import { CSSProperties, useRef, useState } from 'react';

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
    setOpen(next && prepareTooltip());
  };

  const textElement = (
    <div
      ref={ref}
      className={className}
      onMouseEnter={() => handleOpenChange(true)}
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
