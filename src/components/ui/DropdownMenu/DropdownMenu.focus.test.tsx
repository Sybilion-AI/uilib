import type React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import stylus from 'stylus';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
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

  it('insets the ring on the focused row only', () => {
    expect(css).toMatch(
      /\.subTrigger\[data-slot\]:focus-visible:not\(\[data-disabled\]\)\s*\{\s*--focus-outline-offset: calc\(-1 \* var\(--focus-outline-width, 2px\)\);/,
    );
    expect(css).not.toMatch(/\.subTrigger\s*\{\s*--focus-outline-offset/);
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

  // Each test starts as if the keyboard drove the menu last.
  beforeEach(() => {
    fireEvent.keyDown(document, { key: 'Tab' });
  });

  it('marks a row the mouse focused', () => {
    const onPointerMove = jest.fn();
    const [one] = renderRows({ onPointerMove });
    pointerMove(one, 'mouse');
    expect(document.activeElement).toBe(one);
    expect(has(one)).toBe(true);
    expect(onPointerMove).toHaveBeenCalled();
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

  it('keeps the mark when the window gives the row focus back', () => {
    const [one] = renderRows();
    pointerMove(one, 'mouse');
    fireEvent.focusOut(one);
    fireEvent.focusIn(one);
    expect(has(one)).toBe(true);
  });

  it('marks nothing a key focuses after the window comes back', () => {
    const [one, two] = renderRows();
    pointerMove(one, 'mouse');
    fireEvent.focusOut(one);
    // The window comes back with focus on the menu, not a row; a key then
    // moves focus to One.
    fireEvent.focusIn(two.parentElement!);
    fireEvent.keyDown(document, { key: 'ArrowDown' });
    fireEvent.focusIn(one);
    expect(has(one)).toBe(false);
  });

  it('marks a row the mouse focused while the window was away', () => {
    const [one, two] = renderRows();
    pointerMove(one, 'mouse');
    fireEvent.focusOut(one);
    // The focus event of a background window arrives when it comes back.
    pointerMove(two, 'mouse');
    fireEvent.focusIn(two);
    expect(has(two)).toBe(true);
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
