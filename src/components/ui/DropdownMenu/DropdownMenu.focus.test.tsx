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

  it('marks a row the mouse moved over until it loses focus', () => {
    const onPointerMove = jest.fn();
    const onBlur = jest.fn();
    render(
      <DropdownMenu open>
        <DropdownMenuContent>
          <DropdownMenuItem onPointerMove={onPointerMove} onBlur={onBlur}>
            One
          </DropdownMenuItem>
          <DropdownMenuItem>Two</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    const [one] = screen.getAllByRole('menuitem');
    pointerMove(one, 'touch');
    pointerMove(one, 'pen');
    expect('pointerFocus' in one.dataset).toBe(false);
    pointerMove(one, 'mouse');
    expect('pointerFocus' in one.dataset).toBe(true);
    fireEvent.blur(one);
    expect('pointerFocus' in one.dataset).toBe(false);
    expect(onPointerMove).toHaveBeenCalledTimes(3);
    expect(onBlur).toHaveBeenCalled();
  });

  it('marks a sub-menu trigger the same way', () => {
    render(
      <DropdownMenu open>
        <DropdownMenuContent>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>More</DropdownMenuSubTrigger>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    const trigger = screen.getByRole('menuitem', { name: 'More' });
    pointerMove(trigger, 'mouse');
    expect('pointerFocus' in trigger.dataset).toBe(true);
  });
});
