import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import stylus from 'stylus';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
} from './DropdownMenu';

// ENG-2730: a keyboard-focused row draws the ring inside its edge; a
// pointer-driven panel draws none (Radix focuses the row under the pointer).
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

  it.each(ROWS)('%s hides the ring in a pointer-driven panel', row => {
    expect(css).toMatch(
      new RegExp(
        `\\[data-input='pointer'\\]\\) \\.${row}\\[data-slot\\]:focus-visible:not\\(\\[data-disabled\\]\\)[^{]*\\{\\s*outline-color: transparent`,
      ),
    );
  });

  it('marks the panel with the last input and keeps the caller handlers', () => {
    const onKeyDown = jest.fn();
    const onPointerMove = jest.fn();
    render(
      <DropdownMenu open>
        <DropdownMenuContent onKeyDown={onKeyDown} onPointerMove={onPointerMove}>
          <DropdownMenuItem>One</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    const panel = screen.getByRole('menu');
    fireEvent.pointerMove(panel, { pointerType: 'mouse' });
    expect(panel.dataset.input).toBe('pointer');
    fireEvent.keyDown(panel, { key: 'ArrowDown' });
    expect(panel.dataset.input).toBe('keyboard');
    expect(onPointerMove).toHaveBeenCalled();
    expect(onKeyDown).toHaveBeenCalled();
  });
});
