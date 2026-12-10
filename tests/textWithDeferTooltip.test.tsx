import { TextWithDeferTooltip } from '#uilib/components/ui/TextWithDeferTooltip';
import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';

// Radix sizes the arrow with ResizeObserver; jsdom has none.
class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  Object.assign(globalThis, { ResizeObserver: ResizeObserverMock });
});

// jsdom has no layout: make the text report that it overflows its box.
function makeOverflowing(el: HTMLElement) {
  Object.defineProperty(el, 'scrollWidth', { configurable: true, value: 300 });
  Object.defineProperty(el, 'clientWidth', { configurable: true, value: 100 });
}

describe('TextWithDeferTooltip', () => {
  it('shows no tooltip when the text fits', () => {
    render(<TextWithDeferTooltip>Short</TextWithDeferTooltip>);

    fireEvent.mouseEnter(screen.getByText('Short'));

    expect(
      document.querySelector('[data-slot="tooltip-content"]'),
    ).not.toBeInTheDocument();
  });

  it.each([false, true])(
    'keeps the text element on press so a click reaches the link around it (overTrigger %s)',
    overTrigger => {
      const onClick = jest.fn();
      render(
        <a href="#item" onClick={onClick}>
          <TextWithDeferTooltip overTrigger={overTrigger}>
            A long title that does not fit
          </TextWithDeferTooltip>
        </a>,
      );

      const text = screen.getByText('A long title that does not fit');
      makeOverflowing(text);
      fireEvent.mouseEnter(text);

      // Opening the tooltip keeps the same text element (a first tap on a
      // phone sends mouseenter right before the press).
      const trigger = document.querySelector<HTMLElement>(
        '[data-slot="tooltip-trigger"]',
      );
      expect(trigger).toBe(text);
      expect(
        document.querySelector('[data-slot="tooltip-content"]'),
      ).toBeInTheDocument();

      // Radix closes the tooltip on pointerdown: the text must stay the same node.
      fireEvent.pointerDown(text);
      expect(text.isConnected).toBe(true);
      fireEvent.click(text);

      expect(onClick).toHaveBeenCalledTimes(1);
      // Closed: the tooltip content (and its placement loop) is gone.
      expect(
        document.querySelector('[data-slot="tooltip-content"]'),
      ).not.toBeInTheDocument();
    },
  );
});
