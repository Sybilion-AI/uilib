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
  // Once the text has overflowed, the tooltip wrapper stays mounted and only
  // `open` changes. Swapping the wrapper in and out would rebuild the text
  // element on press (Radix closes the tooltip on pointerdown), so the click
  // would never reach it or a link around it.
  const [withTooltip, setWithTooltip] = useState(false);
  const [open, setOpen] = useState(false);
  const isOverflowingRef = useRef(false);
  const [tooltipStyles, setTooltipStyles] = useState<CSSProperties>({});
  const ref = useRef<HTMLDivElement>(null);
  const cachedFontSizeRef = useRef<string | null>(null);

  const handleMouseEnter = () => {
    if (!ref.current) return;

    const isOverflowingHorizontally =
      ref.current.scrollWidth - ref.current.clientWidth > 3;
    const isOverflowingVertically =
      ref.current.scrollHeight - ref.current.clientHeight > 3;

    isOverflowingRef.current =
      isOverflowingHorizontally || isOverflowingVertically;

    if (!isOverflowingRef.current) {
      setOpen(false);
      return;
    }

    const styles: CSSProperties = {
      fontSize: cachedFontSizeRef.current || undefined,
    };

    if (ref.current) {
      const {
        width: rectWidth,
        left,
        top,
      } = ref.current.getBoundingClientRect();

      styles.width = `${width ?? rectWidth}px`;

      if (!cachedFontSizeRef.current) {
        const { fontSize } = window.getComputedStyle(ref.current);
        cachedFontSizeRef.current = fontSize;
        styles.fontSize = fontSize;
      }

      if (overTrigger) {
        styles.transform = `translate(${left}px, ${top}px) !important`;
      }
    }

    setTooltipStyles(styles);
    setWithTooltip(true);
    setOpen(true);
  };

  const textElement = (
    <div
      ref={ref}
      className={className}
      onMouseEnter={handleMouseEnter}
      {...props}
    >
      {children}
    </div>
  );

  if (withTooltip) {
    const tooltipSide = overTrigger ? 'bottom' : side;

    return (
      <Tooltip
        open={open}
        onOpenChange={next => setOpen(next && isOverflowingRef.current)}
      >
        <TooltipTrigger asChild>{textElement}</TooltipTrigger>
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
      </Tooltip>
    );
  }

  return textElement;
}

export { TextWithDeferTooltip };
