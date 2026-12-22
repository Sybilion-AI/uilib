import { TextWithDeferTooltip } from '#uilib/components/ui/TextWithDeferTooltip';
import '@testing-library/jest-dom';
import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';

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
      fireEvent.mouseEnter(trigger);
      expect(
        document.querySelector('[data-slot="tooltip-content"]'),
      ).toBeInTheDocument();
    },
  );
});

describe('TextWithDeferTooltip delay and outside placement', () => {
  afterEach(() => jest.useRealTimers());

  it('opens only after the delay', () => {
    jest.useFakeTimers();
    render(
      <TextWithDeferTooltip side="right" delay={300}>
        A long title that does not fit
      </TextWithDeferTooltip>,
    );
    const text = screen.getByText('A long title that does not fit');
    makeOverflowing(text);
    const content = () =>
      document.querySelector('[data-slot="tooltip-content"]');

    fireEvent.mouseEnter(text);
    act(() => jest.advanceTimersByTime(299));
    expect(content()).not.toBeInTheDocument();
    act(() => jest.advanceTimersByTime(1));
    expect(content()).toBeInTheDocument();
  });

  it.each([
    ['the pointer leaves', fireEvent.mouseLeave],
    ['a press starts', fireEvent.pointerDown],
  ])('does not open when %s before the delay', (_, end) => {
    jest.useFakeTimers();
    render(
      <TextWithDeferTooltip side="right" delay={300}>
        A long title that does not fit
      </TextWithDeferTooltip>,
    );
    const text = screen.getByText('A long title that does not fit');
    makeOverflowing(text);
    fireEvent.mouseEnter(text);
    end(text);
    act(() => jest.advanceTimersByTime(500));
    expect(
      document.querySelector('[data-slot="tooltip-content"]'),
    ).not.toBeInTheDocument();
    // The text was not rebuilt, so the click still lands on it.
    expect(text).toBeInTheDocument();
  });

  it('does not start the wait on touch', () => {
    jest.useFakeTimers();
    render(
      <TextWithDeferTooltip side="right" delay={300}>
        A long title that does not fit
      </TextWithDeferTooltip>,
    );
    const text = screen.getByText('A long title that does not fit');
    makeOverflowing(text);
    // jsdom's pointer events carry no pointerType.
    const enter = createEvent.pointerOver(text);
    Object.defineProperty(enter, 'pointerType', { value: 'touch' });
    fireEvent(text, enter);
    fireEvent.mouseEnter(text);
    act(() => jest.advanceTimersByTime(500));
    expect(
      document.querySelector('[data-slot="tooltip-content"]'),
    ).not.toBeInTheDocument();
  });

  it('keeps a click inside an outside tooltip from the row', () => {
    const onClick = jest.fn();
    render(
      <a href="#x" onClick={onClick}>
        <TextWithDeferTooltip side="right" outsideOf="a">
          A long title that does not fit
        </TextWithDeferTooltip>
      </a>,
    );
    const text = screen.getByText('A long title that does not fit');
    makeOverflowing(text);
    fireEvent.mouseEnter(text);
    const content = document.querySelector('[data-slot="tooltip-content"]');
    expect(content).toBeInTheDocument();
    fireEvent.click(content as Element);
    expect(onClick).not.toHaveBeenCalled();
  });
});
