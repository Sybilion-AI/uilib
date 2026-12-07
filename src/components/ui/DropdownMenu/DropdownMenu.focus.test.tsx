import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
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
    expect(rule?.[1]).toMatch(/outline: var\(--focus-outline-width, 2px\) solid/);
    expect(rule?.[1]).toMatch(
      /outline-offset: calc\(-1 \* var\(--focus-outline-width, 2px\)\)/,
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

  it('marks a row that takes focus from the mouse, until it blurs', () => {
    const onPointerMove = jest.fn();
    const onBlur = jest.fn();
    const [one] = renderRows({ onPointerMove, onBlur });
    pointerMove(one, 'mouse');
    fireEvent.focus(one);
    expect(has(one)).toBe(true);
    fireEvent.blur(one);
    expect(has(one)).toBe(false);
    expect(onPointerMove).toHaveBeenCalled();
    expect(onBlur).toHaveBeenCalled();
  });

  it('does not mark a row that touch, pen or the keyboard focuses', () => {
    const [one, two] = renderRows();
    pointerMove(one, 'touch');
    pointerMove(one, 'pen');
    fireEvent.focus(one);
    expect(has(one)).toBe(false);
    // The mouse rests on Two, then a key moves focus onto it.
    pointerMove(two, 'mouse');
    fireEvent.keyDown(one, { key: 'ArrowDown' });
    fireEvent.focus(two);
    expect(has(two)).toBe(false);
  });

  it('does not mark a row the mouse only crossed', () => {
    const [one] = renderRows();
    pointerMove(one, 'mouse');
    fireEvent.pointerLeave(one);
    fireEvent.focus(one);
    expect(has(one)).toBe(false);
  });

  it('a key clears the mark; a modifier key does not', () => {
    const [one] = renderRows();
    pointerMove(one, 'mouse');
    fireEvent.focus(one);
    fireEvent.keyDown(one, { key: 'Meta' });
    expect(has(one)).toBe(true);
    fireEvent.keyDown(one, { key: 'ArrowDown' });
    expect(has(one)).toBe(false);
  });

  it('marks a sub-menu trigger the same way', () => {
    const [, , more] = renderRows();
    pointerMove(more, 'mouse');
    fireEvent.focus(more);
    expect(has(more)).toBe(true);
  });
});
