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
  // The text always sits inside the tooltip trigger and only `open` changes.
  // Mounting or dropping the wrapper on hover or close would rebuild the text
  // element (Radix closes the tooltip on pointerdown), so a click on it would
  // never reach it or a link around it.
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
    return true;
  };

  const handleOpenChange = (next: boolean) => {
    setOpen(next && prepareTooltip());
  };

  const tooltipSide = overTrigger ? 'bottom' : side;

  return (
    <Tooltip open={open} onOpenChange={handleOpenChange}>
      <TooltipTrigger asChild>
        <div
          ref={ref}
          className={className}
          onMouseEnter={() => handleOpenChange(true)}
          {...props}
        >
          {children}
        </div>
      </TooltipTrigger>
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
