/**
 * @jest-environment node
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import stylus from 'stylus';

// jsdom applies no stylesheet, so this reads the compiled CSS instead.
// The show/hide rules override Select's and ToggleGroup's one-class
// `display`. If ours were a single class too, stylesheet order would decide,
// and an app that compiles uilib's styles itself showed the toggle row and
// the select together on a wide screen (ENG-2640).
const file = join(__dirname, 'TimeRangeControls.styl');
const css = stylus(readFileSync(file, 'utf8'))
  .set('filename', file)
  .include(join(__dirname, '../../..'))
  .render();

const block = (selector: string, wide: boolean) => {
  const escaped = selector.replace(/\./g, '\\.');
  const rule = `${escaped}\\s*\\{\\s*display: (\\w+);`;
  const re = wide
    ? new RegExp(`@media \\(min-width: 768px\\)\\s*\\{\\s*${rule}`)
    : new RegExp(`(?:^|\\})\\s*${rule}`);
  return css.match(re)?.[1];
};

describe('TimeRangeControls styles', () => {
  // Every selector naming these classes has at least two classes: no
  // selector lists, nothing that leaves a one-class selector behind.
  it.each(['timeRangeToggleGroup', 'timeRangeSelectTrigger'])(
    '%s is only ever selected with two classes or more',
    name => {
      const selectors = [...css.matchAll(/([^{}]+)\{/g)]
        .map(m => m[1].trim())
        .filter(sel => new RegExp(`\\.${name}(?![\\w-])`).test(sel));
      expect(selectors.length).toBeGreaterThan(0);
      for (const sel of selectors) {
        expect(sel).not.toContain(',');
        expect((sel.match(/\.[\w-]+/g) ?? []).length).toBeGreaterThanOrEqual(2);
      }
    },
  );

  it('shows the select on a phone and the toggle row from 768px up', () => {
    const toggle = '.timeRangeToggleGroup.timeRangeToggleGroup';
    const trigger = '.timeRangeSelectTrigger.timeRangeSelectTrigger';
    expect(block(toggle, false)).toBe('none');
    expect(block(toggle, true)).toBe('flex');
    expect(block(trigger, false)).toBe('flex');
    // Hidden only beside the toggle row; a TimeRangeSelect on its own stays.
    expect(block(trigger, true)).toBeUndefined();
    expect(block(`.timeRangeContainer ${trigger}`, true)).toBe(
      'none',
    );
  });
});
