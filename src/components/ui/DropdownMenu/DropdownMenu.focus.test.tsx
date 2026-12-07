import type React from 'react';

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import stylus from 'stylus';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from './DropdownMenu';

// ENG-2730: a keyboard-focused row draws the ring inside its edge; a row the
// mouse focused draws none (Radix focuses the row under the mouse).
const file = join(__dirname, 'DropdownMenu.styl');
const css = stylus(readFileSync(file, 'utf8'))
  .set('filename', file)
  .include(join(__dirname, '../../..'))
  .render();

const ROWS = ['item', 'checkboxItem', 'radioItem', 'subTrigger'];

describe('DropdownMenu focus ring', () => {
  it.each(ROWS)('%s draws an inset ring above base.css', row => {
    const rule = css.match(
      new RegExp(
        `\\.${row}\\[data-slot\\]:focus-visible:not\\(\\[data-disabled\\]\\)[^{]*\\{([^}]*)\\}`,
      ),
    );
    expect(rule?.[1]).toMatch(
      /outline: var\(--focus-outline-width, 2px\) solid/,
    );
    expect(rule?.[1]).toMatch(
      /outline-offset: var\(--focus-outline-offset, 2px\)/,
    );
  });

  it.each(ROWS)('%s insets the ring on the focused row only', row => {
    expect(css).toMatch(
      new RegExp(
        `\\.${row}\\[data-slot\\]:focus-visible:not\\(\\[data-disabled\\]\\)[^{]*\\{\\s*--focus-outline-offset: calc\\(-1 \\* var\\(--focus-outline-width, 2px\\)\\);`,
      ),
    );
    expect(css).not.toMatch(
      new RegExp(`\\.${row}\\s*\\{[^}]*--focus-outline-offset`),
    );
  });

  it.each(ROWS)('%s hides the ring on a row the mouse focused', row => {
    expect(css).toMatch(
      new RegExp(
        `\\.${row}\\[data-slot\\]:focus-visible:not\\(\\[data-disabled\\]\\)\\[data-pointer-focus\\][^{]*\\{\\s*outline-color: transparent`,
      ),
    );
  });

  // jsdom has no PointerEvent, so give the event its pointerType by hand.
  const pointerMove = (el: Element, pointerType: string) => {
    const e = new MouseEvent('pointermove', {
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(e, 'pointerType', { value: pointerType });
    fireEvent(el, e);
  };

  const has = (el: HTMLElement) => 'pointerFocus' in el.dataset;

  const renderRows = (handlers = {}) => {
    render(
      <DropdownMenu open>
        <DropdownMenuContent>
          <DropdownMenuItem {...handlers}>One</DropdownMenuItem>
          <DropdownMenuItem>Two</DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>More</DropdownMenuSubTrigger>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    return screen.getAllByRole('menuitem');
  };

  // Each test starts as if the keyboard drove the menu last, in a page that
  // has focus (jsdom's document never does).
  let hasFocus: jest.SpyInstance;
  beforeEach(() => {
    fireEvent.keyDown(document, { key: 'Tab' });
    hasFocus = jest.spyOn(document, 'hasFocus').mockReturnValue(true);
  });
  afterEach(() => hasFocus.mockRestore());

  it('marks a row the mouse focused', () => {
    const onPointerMove = jest.fn();
    const [one] = renderRows({ onPointerMove });
    pointerMove(one, 'mouse');
    expect(document.activeElement).toBe(one);
    expect(has(one)).toBe(true);
    expect(onPointerMove).toHaveBeenCalled();
  });

  it('does not mark the row a key on a real trigger focuses', async () => {
    const [one] = renderRows();
    pointerMove(one, 'mouse');
    expect(has(one)).toBe(true);
    cleanup();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger>Open</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Uno</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    const trigger = screen.getByRole('button', { name: 'Open' });
    act(() => trigger.focus());
    fireEvent.keyDown(trigger, { key: 'ArrowDown', altKey: true });
    const uno = await screen.findByRole('menuitem', { name: 'Uno' });
    await act(async () => {});
    expect(document.activeElement).toBe(uno);
    expect(has(uno)).toBe(false);
  });

  it('does not mark a row Shift with an arrow focuses', () => {
    const [one, two] = renderRows();
    pointerMove(one, 'mouse');
    fireEvent.keyDown(document, { key: 'ArrowRight', shiftKey: true });
    act(() => two.focus());
    expect(has(two)).toBe(false);
  });

  it('a row the mouse only crossed changes nothing', async () => {
    const [one, two] = renderRows({
      onPointerMove: (e: React.PointerEvent) => e.preventDefault(),
    });
    fireEvent.keyDown(document, { key: 'ArrowDown' });
    act(() => two.focus());
    pointerMove(one, 'mouse');
    await act(async () => {});
    // The window takes focus and gives it back to Two.
    fireEvent.focusOut(two);
    fireEvent.focusIn(two);
    expect(has(two)).toBe(false);
  });

  it('a row the mouse crossed in a background window changes nothing', async () => {
    const [one, two] = renderRows({
      onPointerMove: (e: React.PointerEvent) => e.preventDefault(),
    });
    fireEvent.keyDown(document, { key: 'ArrowDown' });
    act(() => two.focus());
    hasFocus.mockReturnValue(false);
    fireEvent.focusOut(two);
    pointerMove(one, 'mouse');
    await act(async () => {});
    hasFocus.mockReturnValue(true);
    fireEvent.focusIn(two);
    expect(has(two)).toBe(false);
  });

  it('does not mark a row a key on the trigger focuses', () => {
    const [one] = renderRows();
    fireEvent.keyDown(document, { key: 'Enter' });
    act(() => one.focus());
    expect(has(one)).toBe(false);
  });

  it('does not mark a row that touch or pen moves over', () => {
    const [one] = renderRows();
    pointerMove(one, 'touch');
    pointerMove(one, 'pen');
    expect(has(one)).toBe(false);
  });

  it('does not mark a row the keyboard reaches under a resting mouse', async () => {
    const [one, two] = renderRows();
    pointerMove(one, 'mouse');
    await act(async () => {});
    // The mouse rests; a key moves focus on.
    fireEvent.keyDown(one, { key: 'ArrowDown' });
    act(() => two.focus());
    expect(document.activeElement).toBe(two);
    expect(has(two)).toBe(false);
  });

  it('does not mark a row the mouse crossed without focusing', async () => {
    const [one] = renderRows({
      onPointerMove: (e: React.PointerEvent) => e.preventDefault(),
    });
    pointerMove(one, 'mouse');
    expect(document.activeElement).not.toBe(one);
    await act(async () => {});
    expect(has(one)).toBe(false);
  });

  it('a key clears the mark; a modifier or shortcut does not', () => {
    const [one] = renderRows();
    pointerMove(one, 'mouse');
    fireEvent.keyDown(one, { key: 'Meta' });
    fireEvent.keyDown(one, { key: 'c', metaKey: true });
    expect(has(one)).toBe(true);
    fireEvent.keyDown(one, { key: 'ArrowDown' });
    expect(has(one)).toBe(false);
  });

  it('marks a keyboard-focused row once the mouse moves onto it', async () => {
    const [one] = renderRows();
    act(() => one.focus());
    expect(has(one)).toBe(false);
    pointerMove(one, 'mouse');
    await act(async () => {});
    expect(has(one)).toBe(true);
  });

  it('leaves a keyboard-focused row alone when the move is prevented', async () => {
    const [one] = renderRows({
      onPointerMove: (e: React.PointerEvent) => e.preventDefault(),
    });
    act(() => one.focus());
    pointerMove(one, 'mouse');
    await act(async () => {});
    expect(has(one)).toBe(false);
  });

  // The window losing focus blurs the row while the page has no focus.
  const windowAway = (row: HTMLElement) => {
    hasFocus.mockReturnValue(false);
    fireEvent.focusOut(row);
  };
  const windowBack = () => hasFocus.mockReturnValue(true);

  it('clears the mark when focus moves on in the page', async () => {
    const [one] = renderRows();
    pointerMove(one, 'mouse');
    await act(async () => {});
    fireEvent.focusOut(one);
    expect(has(one)).toBe(false);
  });

  it('keeps the mark across a window switch, after a shortcut too', async () => {
    const [one] = renderRows();
    pointerMove(one, 'mouse');
    await act(async () => {});
    fireEvent.keyDown(one, { key: 'c', metaKey: true });
    windowAway(one);
    windowBack();
    fireEvent.focusIn(one);
    expect(has(one)).toBe(true);
  });

  it('forgets a kept mark when focus comes back elsewhere', async () => {
    const [one, two] = renderRows();
    pointerMove(one, 'mouse');
    await act(async () => {});
    windowAway(one);
    windowBack();
    // The window comes back with focus on the menu, not a row; a key then
    // moves focus to One.
    fireEvent.focusIn(two.parentElement!);
    expect(has(one)).toBe(false);
    fireEvent.focusIn(one);
    expect(has(one)).toBe(false);
  });

  it('marks a row the mouse focused while the window was away', async () => {
    const [one, two] = renderRows();
    pointerMove(one, 'mouse');
    await act(async () => {});
    windowAway(one);
    // A background window holds the focus event back until it comes back.
    const focus = jest
      .spyOn(HTMLElement.prototype, 'focus')
      .mockImplementation(() => {});
    pointerMove(two, 'mouse');
    focus.mockRestore();
    await act(async () => {});
    windowBack();
    fireEvent.focusIn(two);
    expect(has(two)).toBe(true);
    expect(has(one)).toBe(false);
  });

  it('does not mark a row code or assistive technology focuses', async () => {
    const [one, two] = renderRows();
    pointerMove(one, 'mouse');
    await act(async () => {});
    act(() => two.focus());
    expect(has(two)).toBe(false);
  });

  it('Shift with a navigation key leaves the mark', () => {
    const [one] = renderRows();
    pointerMove(one, 'mouse');
    fireEvent.keyDown(one, { key: 'ArrowDown', shiftKey: true });
    expect(has(one)).toBe(true);
  });

  it('a lock or IME key leaves the mark', () => {
    const [one] = renderRows();
    pointerMove(one, 'mouse');
    fireEvent.keyDown(one, { key: 'NumLock' });
    fireEvent.keyDown(one, { key: 'Process' });
    expect(has(one)).toBe(true);
  });

  it('marks a sub-menu trigger the same way', () => {
    const [, , more] = renderRows();
    pointerMove(more, 'mouse');
    expect(has(more)).toBe(true);
  });
});
