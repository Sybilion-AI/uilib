import React from 'react';
import { Resizer } from '#uilib/components/ui/Resizer';
import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';

// Unkeyed on purpose: a Resizer's content is a prop, and unkeyed panes are saved by count.
const panes = (n: number) =>
  // eslint-disable-next-line react/jsx-key
  Array.from({ length: n }, (_, i) => <span>Pane {i + 1}</span>);

const paneOf = (text: string) =>
  screen.getByText(text).closest<HTMLElement>('[data-slot="resizer-pane"]')!;
const grow = (text: string) => Number(paneOf(text).style.getPropertyValue('--resizer-grow'));
const size = (text: string) => paneOf(text).style.getPropertyValue('--resizer-size');

// jsdom has no layout: the Resizer's root is 1000px wide.
const ROOT_PX = 1000;
let clientWidth: PropertyDescriptor | undefined;
let clientHeight: PropertyDescriptor | undefined;

beforeAll(() => {
  // jsdom has no PointerEvent: a MouseEvent with a pointerId stands in.
  if (!('PointerEvent' in window)) {
    class PointerEventPolyfill extends MouseEvent {
      pointerId: number;
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 0;
      }
    }
    Object.defineProperty(window, 'PointerEvent', { configurable: true, value: PointerEventPolyfill });
  }
  clientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
  clientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');
  const get = function (this: HTMLElement) {
    return this.dataset.slot === 'resizer' ? ROOT_PX : 0;
  };
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get });
});

afterAll(() => {
  if (clientWidth) Object.defineProperty(HTMLElement.prototype, 'clientWidth', clientWidth);
  if (clientHeight) Object.defineProperty(HTMLElement.prototype, 'clientHeight', clientHeight);
});

beforeEach(() => window.localStorage.clear());

describe('Resizer', () => {
  it('renders a handle between each pair of panes', () => {
    render(<Resizer content={panes(3)} />);
    expect(screen.getAllByRole('separator')).toHaveLength(2);
    expect(grow('Pane 1')).toBeCloseTo(ROOT_PX / 3);
  });

  it('starts from the given sizes and reports them on the handle', () => {
    render(<Resizer sizes={[20, 80]} content={panes(2)} />);
    expect(grow('Pane 1')).toBe(200);
    expect(grow('Pane 2')).toBe(800);
    const handle = screen.getByRole('separator');
    expect(handle).toHaveAttribute('aria-valuenow', '20');
    expect(handle).toHaveAttribute('aria-valuemin', '0');
    expect(handle).toHaveAttribute('aria-valuemax', '100');
  });

  it('moves the boundary with the arrow keys and keeps the pair total', () => {
    render(<Resizer sizes={[40, 60]} content={panes(2)} />);
    const handle = screen.getByRole('separator');
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(grow('Pane 1')).toBe(410);
    expect(grow('Pane 2')).toBe(590);
    fireEvent.keyDown(handle, { key: 'ArrowLeft', shiftKey: true });
    expect(grow('Pane 1')).toBe(310);
    expect(handle).toHaveAttribute('aria-valuenow', '31');
  });

  it('stops at the mins and reports them as the limits', () => {
    render(<Resizer sizes={[40, 60]} minWidths={[30, '250px']} content={panes(2)} />);
    const handle = screen.getByRole('separator');
    expect(handle).toHaveAttribute('aria-valuemin', '30');
    expect(handle).toHaveAttribute('aria-valuemax', '75');
    fireEvent.keyDown(handle, { key: 'Home' });
    expect(grow('Pane 1')).toBe(300);
    fireEvent.keyDown(handle, { key: 'End' });
    expect(grow('Pane 1')).toBe(750);
  });

  it('keeps a px pane in px', () => {
    render(<Resizer sizes={['240px']} minWidths={['200px']} content={panes(2)} />);
    expect(size('Pane 1')).toBe('240px');
    expect(paneOf('Pane 1')).toHaveAttribute('data-size', 'px');
    const handle = screen.getByRole('separator');
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(size('Pane 1')).toBe('250px');
    fireEvent.keyDown(handle, { key: 'Home' });
    expect(size('Pane 1')).toBe('200px');
  });

  it('does not move a handle next to an auto pane', () => {
    render(<Resizer sizes={['auto']} content={panes(2)} />);
    const handle = screen.getByRole('separator');
    expect(handle).toHaveAttribute('aria-disabled', 'true');
    expect(handle).toHaveAttribute('tabindex', '-1');
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(paneOf('Pane 1')).toHaveAttribute('data-size', 'auto');
    expect(size('Pane 1')).toBe('');
  });

  it('keeps the chosen split when the mins change', () => {
    const { rerender } = render(<Resizer sizes={[50, 50]} content={panes(2)} />);
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowRight', shiftKey: true });
    expect(grow('Pane 1')).toBe(600);
    rerender(<Resizer sizes={[50, 50]} minWidths={['100px']} content={panes(2)} />);
    expect(grow('Pane 1')).toBe(600);
  });

  it('remembers sizes under its key and restores them', () => {
    const { unmount } = render(
      <Resizer rememberKey="t" sizes={['300px', 100]} content={panes(2)} />,
    );
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowRight' });
    expect(JSON.parse(window.localStorage.getItem('uilib:resizer:h:t:px pct')!)).toEqual(['310px', 100]);
    unmount();

    render(<Resizer rememberKey="t" sizes={['300px', 100]} content={panes(2)} />);
    expect(size('Pane 1')).toBe('310px');
  });

  it('ignores remembered sizes of another shape', () => {
    window.localStorage.setItem('uilib:resizer:h:t:pct pct', JSON.stringify(['20px', 80]));
    render(<Resizer rememberKey="t" content={panes(2)} />);
    expect(grow('Pane 1')).toBe(500);
    window.localStorage.setItem('uilib:resizer:h:u:px pct', JSON.stringify([60, 40]));
    render(<Resizer rememberKey="u" sizes={['300px']} content={panes(2).map((p, i) => <b key={i}>{`X${i}`}</b>)} />);
    expect(paneOf('X0').style.getPropertyValue('--resizer-size')).toBe('300px');
  });

  it('a key press at a limit saves nothing', () => {
    render(<Resizer rememberKey="k" sizes={[30, 70]} minWidths={[30]} content={panes(2)} />);
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowLeft' });
    expect(window.localStorage.getItem('uilib:resizer:h:k:pct pct')).toBeNull();
  });

  it('a drag back to where it started draws there again', () => {
    render(<Resizer rememberKey="d" sizes={[50, 50]} content={panes(2)} />);
    const handle = screen.getByRole('separator');
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 500 });
    fireEvent.pointerMove(document, { pointerId: 1, clientX: 700 });
    expect(grow('Pane 1')).toBe(700);
    fireEvent.pointerMove(document, { pointerId: 1, clientX: 500 });
    expect(grow('Pane 1')).toBe(500);
    fireEvent.pointerUp(document, { pointerId: 1 });
  });

  it('a drag that moves nothing saves nothing', () => {
    render(<Resizer rememberKey="n" sizes={[30, 70]} minWidths={[30]} content={panes(2)} />);
    const handle = screen.getByRole('separator');
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 300 });
    fireEvent.pointerMove(document, { pointerId: 1, clientX: 100 });
    fireEvent.pointerUp(document, { pointerId: 1 });
    expect(window.localStorage.getItem('uilib:resizer:h:n:pct pct')).toBeNull();
  });

  it('keeps a pane mounted when an earlier pane is hidden', () => {
    let mounts = 0;
    function Counter() {
      const [n] = React.useState(() => ++mounts);
      return <span>Chat {n}</span>;
    }
    const { rerender } = render(
      <Resizer content={[<b key="nav">Nav</b>, <Counter key="chat" />]} />,
    );
    rerender(<Resizer content={[<Counter key="chat" />]} />);
    expect(screen.getByText('Chat 1')).toBeInTheDocument();
  });

  it('draws a swapped-in pane at the split, not the props size', () => {
    const { rerender } = render(
      <Resizer sizes={[50, 50]} content={[<b key="a">A</b>, <b key="b">B</b>]} />,
    );
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowRight', shiftKey: true });
    rerender(<Resizer sizes={[50, 50]} content={[<b key="a">A</b>, <b key="c">C</b>]} />);
    expect(grow('A')).toBe(600);
    expect(grow('C')).toBe(400);
  });

  it('applies new sizes for the same key and count', () => {
    window.localStorage.setItem('uilib:resizer:h:r:pct pct', JSON.stringify([60, 40]));
    const { rerender } = render(<Resizer rememberKey="r" sizes={[70, 30]} content={panes(2)} />);
    expect(grow('Pane 1')).toBe(600);
    rerender(<Resizer rememberKey="r" sizes={[100, 0]} content={panes(2)} />);
    expect(grow('Pane 1')).toBe(1000);
  });

  it('restores the saved split under StrictMode', () => {
    window.localStorage.setItem('uilib:resizer:h:s:pct pct', JSON.stringify([70, 30]));
    render(
      <React.StrictMode>
        <Resizer rememberKey="s" content={panes(2)} />
      </React.StrictMode>,
    );
    expect(grow('Pane 1')).toBe(700);
  });

  it('keeps one saved split per layout, whatever the panes are keyed by', () => {
    const { rerender } = render(
      <Resizer rememberKey="l" sizes={['240px']} content={[<b key="nav">Nav</b>, <b key="chat-a">A</b>]} />,
    );
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowRight' });
    expect(JSON.parse(window.localStorage.getItem('uilib:resizer:h:l:px pct')!)).toEqual(['250px', 100]);
    rerender(<Resizer rememberKey="l" sizes={['240px']} content={[<b key="nav">Nav</b>, <b key="chat-b">B</b>]} />);
    expect(size('Nav')).toBe('250px');
    // A layout of other kinds has its own.
    rerender(<Resizer rememberKey="l" content={[<b key="nav">Nav</b>, <b key="chat-b">B</b>]} />);
    expect(grow('Nav')).toBe(500);
  });

  it('keeps the split when one shown pane is swapped for another', () => {
    const view = (docs: boolean) => (
      <Resizer
        sizes={['240px', 60, 40, 30]}
        content={[<b key="nav">Nav</b>, <b key="chat">Chat</b>, docs && <b key="docs">Docs</b>, !docs && <b key="prev">Prev</b>]}
      />
    );
    const { rerender } = render(view(true));
    fireEvent.keyDown(screen.getAllByRole('separator')[0], { key: 'ArrowRight', shiftKey: true });
    const widened = size('Nav');
    expect(widened).not.toBe('240px');
    rerender(view(false));
    expect(size('Nav')).toBe(widened);
  });

  it('a widened px pane keeps its width when a pane is shown', () => {
    const view = (side: boolean) => (
      <Resizer
        sizes={['240px', 60, 40]}
        content={[<b key="nav">Nav</b>, <b key="chat">Chat</b>, side && <b key="side">Side</b>]}
      />
    );
    const { rerender } = render(view(false));
    fireEvent.keyDown(screen.getAllByRole('separator')[0], { key: 'End' });
    const widened = size('Nav');
    expect(widened).not.toBe('240px');
    rerender(view(true));
    expect(size('Nav')).toBe(widened);
  });

  it('a px pane keeps its width when the only % pane hides and shows', () => {
    const view = (chat: boolean) => (
      <Resizer sizes={['240px', 100]} content={[<b key="nav">Nav</b>, chat && <b key="chat">Chat</b>]} />
    );
    const { rerender } = render(view(true));
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowRight', shiftKey: true });
    const widened = size('Nav');
    rerender(view(false));
    rerender(view(true));
    expect(size('Nav')).toBe(widened);
  });

  it('a drag gives the same split however many moves it takes', () => {
    const drag = (steps: number) => {
      const { unmount } = render(
        <Resizer rememberKey={`d${steps}`} sizes={['240px', 50, 50]} minWidths={[undefined, '600px']} content={panes(3)} />,
      );
      const handle = screen.getAllByRole('separator')[0];
      fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 200 });
      for (let k = 1; k <= steps; k++) {
        fireEvent.pointerMove(document, { pointerId: 1, clientX: 200 - (50 * k) / steps });
      }
      fireEvent.pointerUp(document, { pointerId: 1 });
      const saved = window.localStorage.getItem(`uilib:resizer:h:d${steps}:px pct pct`);
      unmount();
      return saved;
    };
    expect(drag(50)).toBe(drag(1));
  });

  it('a saved px width carries into a layout with another pane shown', () => {
    window.localStorage.setItem('uilib:resizer:h:r2:px pct', JSON.stringify(['300px', 100]));
    const view = (side: boolean) => (
      <Resizer
        rememberKey="r2"
        sizes={['240px', 60, 40]}
        content={[<b key="nav">Nav</b>, <b key="chat">Chat</b>, side && <b key="side">Side</b>]}
      />
    );
    const { rerender } = render(view(false));
    expect(size('Nav')).toBe('300px');
    rerender(view(true));
    expect(size('Nav')).toBe('300px');
  });

  it('a hidden pane size change keeps the split', () => {
    const view = (hidden: number) => (
      <Resizer sizes={[50, 50, hidden]} content={[<b key="a">A</b>, <b key="b">B</b>, false]} />
    );
    const { rerender } = render(view(10));
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowRight', shiftKey: true });
    rerender(view(20));
    expect(grow('A')).toBe(600);
  });

  it('the latest px width survives a reload in either layout', () => {
    const view = (side: boolean) => (
      <Resizer
        rememberKey="w"
        sizes={['200px', 60, 40]}
        content={[<b key="nav">Nav</b>, <b key="chat">Chat</b>, side && <b key="side">Side</b>]}
      />
    );
    const first = render(view(false));
    fireEvent.keyDown(screen.getAllByRole('separator')[0], { key: 'ArrowRight', shiftKey: true });
    const widened = size('Nav');
    first.rerender(view(true));
    first.unmount();
    // Reload with the side pane shown, then hide it.
    const second = render(view(true));
    expect(size('Nav')).toBe(widened);
    second.rerender(view(false));
    expect(size('Nav')).toBe(widened);
  });

  it('new sizes from the props are saved', () => {
    const view = (sizes: number[], c: boolean) => (
      <Resizer rememberKey="q" sizes={sizes} content={[<b key="a">A</b>, <b key="b">B</b>, c && <b key="c">C</b>]} />
    );
    const { rerender } = render(view([50, 50, 50], false));
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowRight', shiftKey: true });
    rerender(view([20, 80, 50], false));
    expect(grow('A')).toBe(200);
    rerender(view([20, 80, 50], true));
    rerender(view([20, 80, 50], false));
    expect(grow('A')).toBe(200);
  });

  it('a column keeps its own saved split', () => {
    const { unmount } = render(<Resizer rememberKey="o" sizes={['300px']} content={panes(2)} />);
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowRight' });
    unmount();
    render(<Resizer vertical rememberKey="o" sizes={['300px']} content={panes(2)} />);
    expect(size('Pane 1')).toBe('300px');
  });

  it('switching a column to a row keeps the row\'s own widths', () => {
    const view = (vertical: boolean) => (
      <Resizer vertical={vertical} rememberKey="sw" sizes={['240px', 50]} content={panes(2)} />
    );
    const { rerender } = render(view(true));
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowUp', shiftKey: true });
    expect(size('Pane 1')).not.toBe('240px');
    rerender(view(false));
    expect(size('Pane 1')).toBe('240px');
  });

  it('the same sizes written differently are no change', () => {
    const { rerender } = render(<Resizer sizes={[60, undefined]} content={panes(2)} />);
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowRight', shiftKey: true });
    rerender(<Resizer sizes={[60]} content={panes(2)} />);
    expect(grow('Pane 1')).toBe(700);
  });

  it('a prop change for one pane keeps the widened px pane', () => {
    const view = (b: number) => (
      <Resizer sizes={['240px', b, 100 - b]} content={[<b key="nav">Nav</b>, <b key="c">Chat</b>, <b key="s">Side</b>]} />
    );
    const { rerender } = render(view(60));
    fireEvent.keyDown(screen.getAllByRole('separator')[0], { key: 'ArrowRight', shiftKey: true });
    const widened = size('Nav');
    rerender(view(50));
    expect(size('Nav')).toBe(widened);
  });

  it('a new px size given while the pane is hidden applies when it shows', () => {
    const view = (side: boolean, wide: boolean) => (
      <Resizer
        sizes={[undefined, 100, wide ? '600px' : '320px']}
        content={[<b key="m">Main</b>, false, side && <b key="s">Side</b>]}
      />
    );
    const { rerender } = render(view(true, false));
    expect(size('Side')).toBe('320px');
    rerender(view(false, false));
    rerender(view(false, true));
    rerender(view(true, true));
    expect(size('Side')).toBe('600px');
  });

  it('panes with the same key still render each', () => {
    render(<Resizer content={[<b key="p">One</b>, <b key="p">Two</b>]} />);
    expect(screen.getByText('One')).toBeInTheDocument();
    expect(screen.getByText('Two')).toBeInTheDocument();
  });

  it('a hidden container keeps the handle values from the markup', () => {
    render(<Resizer sizes={[30, 70]} content={panes(2)} />);
    expect(screen.getByRole('separator')).toHaveAttribute('aria-valuenow', '30');
  });

  it('a hidden pane leaves the others their own sizes and mins', () => {
    render(
      <Resizer
        sizes={['240px', 70, 30]}
        minWidths={['200px', '300px', '200px']}
        content={[false, <b key="chat">Chat</b>, <b key="side">Side</b>]}
      />,
    );
    expect(paneOf('Chat')).toHaveAttribute('data-size', 'pct');
    expect(grow('Chat')).toBe(700);
    const handle = screen.getByRole('separator');
    fireEvent.keyDown(handle, { key: 'Home' });
    expect(grow('Chat')).toBe(300);
  });

  it('skips false and null entries', () => {
    render(<Resizer content={[<b key="a">A</b>, false, null]} />);
    expect(screen.queryByRole('separator')).toBeNull();
  });

  it('moves the other way in a right-to-left row', () => {
    const { container } = render(<Resizer sizes={[50, 50]} content={panes(2)} />);
    // jsdom does not inherit `direction`: set it on the root itself.
    container.querySelector<HTMLElement>('[data-slot="resizer"]')!.style.direction = 'rtl';
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowRight' });
    expect(grow('Pane 1')).toBe(490);
  });

  it('uses the vertical keys in a column', () => {
    render(<Resizer vertical sizes={[50, 50]} content={panes(2)} />);
    const handle = screen.getByRole('separator');
    expect(handle).toHaveAttribute('aria-orientation', 'horizontal');
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(grow('Pane 1')).toBe(500);
    fireEvent.keyDown(handle, { key: 'ArrowDown' });
    expect(grow('Pane 1')).toBe(510);
  });

  it('a drag follows only the pointer that started it', () => {
    render(<Resizer sizes={[50, 50]} content={panes(2)} />);
    const handle = screen.getByRole('separator');
    document.body.style.userSelect = 'text';
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 500 });
    expect(document.body.style.userSelect).toBe('none');
    fireEvent.pointerMove(document, { pointerId: 2, clientX: 900 });
    expect(grow('Pane 1')).toBe(500);
    fireEvent.pointerMove(document, { pointerId: 1, clientX: 600 });
    expect(grow('Pane 1')).toBe(600);
    fireEvent.pointerUp(document, { pointerId: 2 });
    fireEvent.pointerMove(document, { pointerId: 1, clientX: 650 });
    expect(grow('Pane 1')).toBe(650);
    fireEvent.pointerUp(document, { pointerId: 1 });
    expect(document.body.style.userSelect).toBe('text');
    document.body.style.userSelect = '';
  });
});
