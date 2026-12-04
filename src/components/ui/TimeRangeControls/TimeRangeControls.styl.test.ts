/**
 * @jest-environment node
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import stylus from 'stylus';

// jsdom applies no stylesheet, so this reads the compiled CSS instead.
// Every rule here overrides a child component's one-class rule (Select's,
// ToggleGroup's). If one of ours is a single class too, stylesheet order
// decides, and an app that compiles uilib's styles itself showed the toggle
// row and the select together on a wide screen (ENG-2640).
const file = join(__dirname, 'TimeRangeControls.styl');
const css = stylus(readFileSync(file, 'utf8'))
  .set('filename', file)
  .include(join(__dirname, '../../..'))
  .render();

const selectorsFor = (name: string) =>
  [...css.matchAll(/([^{}]+)\{/g)]
    .map(m => m[1].trim())
    .filter(sel => sel.includes(`.${name}`));

describe('TimeRangeControls styles', () => {
  it.each([
    'timeRangeToggleGroup',
    'timeRangeSelectTrigger',
    'timeRangeSelectContent',
    'timeRangeToggleItem',
    'timeRangeSelectItem',
  ])('%s outranks a one-class rule', name => {
    const selectors = selectorsFor(name);
    expect(selectors.length).toBeGreaterThan(0);
    for (const sel of selectors) {
      expect((sel.match(/\.[\w-]+/g) ?? []).length).toBeGreaterThan(1);
    }
  });

  it('hides the select and shows the toggle row from 768px up', () => {
    const wide = css.slice(css.indexOf('@media (min-width: 768px)'));
    expect(wide).toMatch(
      /\.timeRangeToggleGroup\.timeRangeToggleGroup\s*\{\s*display: flex/,
    );
    expect(css).toMatch(
      /@media \(min-width: 768px\)\s*\{\s*\.timeRangeSelectTrigger\.timeRangeSelectTrigger\s*\{\s*display: none/,
    );
  });
});
