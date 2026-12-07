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

  it("insets the rows' ring through --focus-outline-offset", () => {
    expect(css).toMatch(
      /\.subTrigger\s*\{\s*--focus-outline-offset: calc\(-1 \* var\(--focus-outline-width, 2px\)\);/,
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
    const e = new MouseEvent('pointermove', { bubbles: true });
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

  it('marks a row the mouse focused, until it blurs', () => {
    const onPointerMove = jest.fn();
    const onBlur = jest.fn();
    const [one] = renderRows({ onPointerMove, onBlur });
    pointerMove(one, 'mouse');
    expect(document.activeElement).toBe(one);
    expect(has(one)).toBe(true);
    // jsdom's document never has focus; a real page does while in use.
    const hasFocus = jest.spyOn(document, 'hasFocus').mockReturnValue(true);
    fireEvent.blur(one);
    hasFocus.mockRestore();
    expect(has(one)).toBe(false);
    expect(onPointerMove).toHaveBeenCalled();
    expect(onBlur).toHaveBeenCalled();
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
    act(() => one.focus());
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
    expect(has(one)).toBe(true);
  });

  it('keeps the mark when the window blurs the row', () => {
    const [one] = renderRows();
    pointerMove(one, 'mouse');
    // A window blur: the row blurs while the document has no focus.
    const hasFocus = jest.spyOn(document, 'hasFocus').mockReturnValue(false);
    fireEvent.blur(one);
    hasFocus.mockRestore();
    expect(has(one)).toBe(true);
  });

  it('marks a sub-menu trigger the same way', () => {
    const [, , more] = renderRows();
    pointerMove(more, 'mouse');
    expect(has(more)).toBe(true);
  });
});
