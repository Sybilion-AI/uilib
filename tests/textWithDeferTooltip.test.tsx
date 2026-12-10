import { createRef } from 'react';

import { TextWithDeferTooltip } from '#uilib/components/ui/TextWithDeferTooltip';
import '@testing-library/jest-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';

// Radix sizes the arrow with ResizeObserver; jsdom has none.
class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// jsdom has no PointerEvent: without one an event's pointerType is lost.
class PointerEventMock extends MouseEvent {
  pointerType: string;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerType = init.pointerType ?? 'mouse';
  }
}

beforeAll(() => {
  Object.assign(globalThis, {
    ResizeObserver: ResizeObserverMock,
    PointerEvent: globalThis.PointerEvent ?? PointerEventMock,
  });
});

// jsdom has no layout: make the text report that it overflows its box.
function makeOverflowing(el: HTMLElement) {
  Object.defineProperty(el, 'scrollWidth', { configurable: true, value: 300 });
  Object.defineProperty(el, 'clientWidth', { configurable: true, value: 100 });
}

afterEach(() => {
  jest.useRealTimers();
});

describe('TextWithDeferTooltip', () => {
  it('shows no tooltip when the text fits', () => {
    render(<TextWithDeferTooltip>Short</TextWithDeferTooltip>);

    fireEvent.pointerEnter(screen.getByText('Short'), {
      pointerType: 'mouse',
    });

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
      fireEvent.pointerEnter(text, { pointerType: 'mouse' });

      // The first open wraps the text in the trigger (a new element).
      const trigger = document.querySelector<HTMLElement>(
        '[data-slot="tooltip-trigger"]',
      )!;
      expect(
        document.querySelector('[data-slot="tooltip-content"]'),
      ).toBeInTheDocument();

      // Radix closes the tooltip on pointerdown: the text must stay the same node.
      fireEvent.pointerDown(trigger);
      expect(trigger.isConnected).toBe(true);
      fireEvent.click(trigger);

      expect(onClick).toHaveBeenCalledTimes(1);
      // Closed: the tooltip content (and its placement loop) is gone.
      expect(
        document.querySelector('[data-slot="tooltip-content"]'),
      ).not.toBeInTheDocument();

      // A later hover opens it again.
      makeOverflowing(trigger);
      fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
      expect(
        document.querySelector('[data-slot="tooltip-content"]'),
      ).toBeInTheDocument();
    },
  );

  it('does not open on a touch', () => {
    render(
      <TextWithDeferTooltip>
        A long title that does not fit
      </TextWithDeferTooltip>,
    );

    const text = screen.getByText('A long title that does not fit');
    makeOverflowing(text);
    fireEvent.pointerEnter(text, { pointerType: 'touch' });

    expect(
      document.querySelector('[data-slot="tooltip-content"]'),
    ).not.toBeInTheDocument();
  });

  it("keeps the caller's own pointer and mouse handlers", () => {
    const onPointerEnter = jest.fn();
    const onMouseEnter = jest.fn();
    render(
      <TextWithDeferTooltip
        onPointerEnter={onPointerEnter}
        onMouseEnter={onMouseEnter}
      >
        A long title that does not fit
      </TextWithDeferTooltip>,
    );

    const text = screen.getByText('A long title that does not fit');
    makeOverflowing(text);
    fireEvent.mouseEnter(text);
    fireEvent.pointerEnter(text, { pointerType: 'mouse' });

    expect(onPointerEnter).toHaveBeenCalledTimes(1);
    expect(onMouseEnter).toHaveBeenCalledTimes(1);
    expect(
      document.querySelector('[data-slot="tooltip-content"]'),
    ).toBeInTheDocument();
  });

  it('opens for a pen', () => {
    render(
      <TextWithDeferTooltip>
        A long title that does not fit
      </TextWithDeferTooltip>,
    );

    const text = screen.getByText('A long title that does not fit');
    makeOverflowing(text);
    fireEvent.pointerEnter(text, { pointerType: 'pen' });

    expect(
      document.querySelector('[data-slot="tooltip-content"]'),
    ).toBeInTheDocument();
  });

  it("does not open when the caller's onPointerEnter prevents it", () => {
    render(
      <TextWithDeferTooltip onPointerEnter={event => event.preventDefault()}>
        A long title that does not fit
      </TextWithDeferTooltip>,
    );

    const text = screen.getByText('A long title that does not fit');
    makeOverflowing(text);
    fireEvent.pointerEnter(text, { pointerType: 'mouse' });

    expect(
      document.querySelector('[data-slot="tooltip-content"]'),
    ).not.toBeInTheDocument();
  });

  it("gives the caller's ref the text element", () => {
    const callerRef = createRef<HTMLDivElement>();
    render(
      <TextWithDeferTooltip ref={callerRef}>
        A long title that does not fit
      </TextWithDeferTooltip>,
    );

    const text = screen.getByText('A long title that does not fit');
    expect(callerRef.current).toBe(text);

    // Still measured through its own ref: it opens when it overflows.
    makeOverflowing(text);
    fireEvent.pointerEnter(text, { pointerType: 'mouse' });
    expect(
      document.querySelector('[data-slot="tooltip-content"]'),
    ).toBeInTheDocument();
  });

  it("keeps the caller's veto after the tooltip has opened once", () => {
    jest.useFakeTimers();
    let block = false;
    render(
      <TextWithDeferTooltip
        onPointerEnter={event => {
          if (block) event.preventDefault();
        }}
      >
        A long title that does not fit
      </TextWithDeferTooltip>,
    );

    const text = screen.getByText('A long title that does not fit');
    makeOverflowing(text);
    fireEvent.pointerEnter(text, { pointerType: 'mouse' });
    const trigger = document.querySelector<HTMLElement>(
      '[data-slot="tooltip-trigger"]',
    )!;
    expect(
      document.querySelector('[data-slot="tooltip-content"]'),
    ).toBeInTheDocument();

    fireEvent.pointerDown(trigger);
    expect(
      document.querySelector('[data-slot="tooltip-content"]'),
    ).not.toBeInTheDocument();

    // Prevented: neither our enter nor Radix's pointer move opens it.
    block = true;
    makeOverflowing(trigger);
    fireEvent.pointerLeave(trigger, { pointerType: 'mouse' });
    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
    fireEvent.pointerMove(trigger, { pointerType: 'mouse' });
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(
      document.querySelector('[data-slot="tooltip-content"]'),
    ).not.toBeInTheDocument();
  });

  it("runs the cleanup a caller's callback ref returns", () => {
    const cleanup = jest.fn();
    const callerRef = jest.fn(() => cleanup);
    const { unmount } = render(
      <TextWithDeferTooltip ref={callerRef}>Short</TextWithDeferTooltip>,
    );

    expect(callerRef).toHaveBeenCalledWith(screen.getByText('Short'));
    unmount();
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(callerRef).not.toHaveBeenCalledWith(null);
  });

  it('lets focus open it once the prevented pointer has left', () => {
    let block = false;
    render(
      <TextWithDeferTooltip
        tabIndex={0}
        onPointerEnter={event => {
          if (block) event.preventDefault();
        }}
      >
        A long title that does not fit
      </TextWithDeferTooltip>,
    );

    const text = screen.getByText('A long title that does not fit');
    makeOverflowing(text);
    fireEvent.pointerEnter(text, { pointerType: 'mouse' });
    const trigger = document.querySelector<HTMLElement>(
      '[data-slot="tooltip-trigger"]',
    )!;
    fireEvent.pointerDown(trigger);
    fireEvent.pointerUp(document);

    block = true;
    makeOverflowing(trigger);
    fireEvent.pointerLeave(trigger, { pointerType: 'mouse' });
    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
    fireEvent.pointerLeave(trigger, { pointerType: 'mouse' });
    expect(
      document.querySelector('[data-slot="tooltip-content"]'),
    ).not.toBeInTheDocument();

    fireEvent.focus(trigger);
    expect(
      document.querySelector('[data-slot="tooltip-content"]'),
    ).toBeInTheDocument();
  });
});
