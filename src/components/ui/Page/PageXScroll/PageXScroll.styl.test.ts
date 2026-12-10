/**
 * @jest-environment node
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import stylus from 'stylus';

// jsdom applies no stylesheet, so this reads the compiled CSS instead.
const compile = (file: string) =>
  stylus(readFileSync(file, 'utf8'))
    .set('filename', file)
    .include(join(__dirname, '../../../..'))
    .render();

const scrollCss = compile(join(__dirname, 'PageXScroll.styl'));
const tableCss = compile(join(__dirname, '../../Table/Table.styl'));

const printBlock = (css: string) => {
  const at = css.indexOf('@media print');
  expect(at).toBeGreaterThanOrEqual(0);
  return css.slice(at);
};

// The body of the rule whose selector list names `selector`.
const rule = (css: string, selector: string) => {
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = m[1].split(',').map(sel => sel.trim());
    if (selectors.includes(selector)) return m[2];
  }
  return '';
};

// ENG-2798: a screenshot export marks the captured tree with
// `data-pdf-export`; print gets the same. A wide table must show whole.
describe('export mode', () => {
  describe.each([
    ['data-pdf-export', '[data-pdf-export] ', (css: string) => css],
    ['print', '', printBlock],
  ])('under %s', (_name, prefix, scope) => {
    it('a PageXScroll whose content is a Table neither scrolls nor fades, and hides its scrollbar', () => {
      const css = scope(scrollCss);
      const inner = rule(css, `${prefix}.root:has(> .inner > [data-slot='table']) > .inner`);
      expect(inner).toMatch(/overflow: visible !important/);
      expect(inner).toMatch(/(^|[^-])mask-image: none !important/);
      expect(inner).toMatch(/-webkit-mask-image: none !important/);
      expect(rule(css, `${prefix}.root:has(> .inner > [data-slot='table']) > :not(.inner)`)).toMatch(
        /display: none !important/,
      );
    });

    it('Table cells wrap between words, never inside a number', () => {
      const css = scope(tableCss);
      for (const cell of ['.tableHead', '.tableCell']) {
        const body = rule(css, `${prefix}.table ${cell}`);
        expect(body).toMatch(/white-space: normal/);
        expect(body).toMatch(/overflow-wrap: break-word/);
      }
    });
  });

  it('draws row dividers without base.css: collapsed borders', () => {
    // In :where(), so an app's own class on the table still wins.
    const table = rule(tableCss, ':where(.table:not(.withBackground))');
    expect(table).toMatch(/border-collapse: collapse/);
    expect(table).toMatch(/border-spacing: 0/);
  });

  it('leaves a row without a Table (a PageTabs strip) scrolling', () => {
    for (const m of scrollCss.matchAll(/([^{}]+)\{[^{}]*overflow: visible/g)) {
      // Its own content is the table, and only its own inner box changes,
      // so a nested row (a PageTabs strip beside the table) keeps scrolling.
      expect(m[1]).toContain(":has(> .inner > [data-slot='table']) > .inner");
    }
  });

  it('leaves the screen alone: cells stay on one line and the row scrolls', () => {
    const screenTable = tableCss.slice(0, tableCss.indexOf('[data-pdf-export]'));
    expect(screenTable).not.toMatch(/white-space: normal/);
    const screenScroll = scrollCss.slice(0, scrollCss.indexOf('[data-pdf-export]'));
    expect(screenScroll).not.toMatch(/overflow: visible/);
  });
});
