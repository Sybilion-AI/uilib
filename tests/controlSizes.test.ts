/**
 * @jest-environment node
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import stylus from 'stylus';

// jsdom applies no stylesheet, so this reads the compiled CSS instead.
// Button, Input, Select and Toggle share one height scale and one corner
// (ENG-2766): a md Button sits level with a md Input or Select in a row.
const root = join(__dirname, '..');
const ui = join(root, 'src/components/ui');
const compile = (file: string) =>
  stylus(readFileSync(join(ui, file), 'utf8'))
    .set('filename', join(ui, file))
    .include(join(root, 'src'))
    .render();

// Every declaration of `prop`, in order, in the rules whose selector ends
// with `tail`; the last one is the one that wins.
const decls = (css: string, tail: string, prop: string) => {
  const escaped = tail.replace(/[.[\]"]/g, '\\$&');
  const rules = [...css.matchAll(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, 'g'))];
  return rules.flatMap(([, body]) =>
    [...body.matchAll(new RegExp(`(?:^|[;\\s])${prop}: ([^;]+);`, 'g'))].map(m => m[1]),
  );
};

const tokens = readFileSync(join(root, 'assets/tokens.css'), 'utf8');
const token = (name: string) =>
  tokens.match(new RegExp(`${name}: ([^;]+);`))?.[1];

describe('control sizes', () => {
  it('defines one height scale and one corner scale', () => {
    expect(token('--control-h-xs')).toBe('28px');
    expect(token('--control-h-sm')).toBe('32px');
    expect(token('--control-h-md')).toBe('40px');
    expect(token('--control-h-lg')).toBe('48px');
    expect(token('--radius-control-sm')).toBe('10px');
    expect(token('--radius-control-md')).toBe('12px');
    expect(token('--radius-control-lg')).toBe('14px');
    expect(token('--radius-button')).toBe('var(--radius-control-md)');
  });

  const H = { xs: '28px', sm: '32px', md: '40px', lg: '48px' } as const;
  const R = { xs: '10px', sm: '10px', md: '12px', lg: '14px' } as const;
  const corner = (s: keyof typeof R) =>
    `var(--radius-control-${s === 'xs' ? 'sm' : s}, ${R[s]})`;
  const sizes = ['sm', 'md', 'lg'] as const;
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  const controls: [string, string, (s: string) => string][] = [
    ['Button', 'Button/Button.styl', s => `.size${cap(s)}`],
    ['Input', 'Input/Input.styl', s => `.root.size-${s}`],
    ['Select', 'Select/Select.styl', s => `[data-size="${s}"]`],
    ['Toggle', 'Toggle/Toggle.styl', s => `.size-${s}`],
  ];

  it.each(controls)('%s takes its heights from the scale', (_, file, sel) => {
    const css = compile(file);
    for (const s of sizes) {
      expect(decls(css, sel(s), 'height').at(-1)).toBe(
        `var(--control-h-${s}, ${H[s]})`,
      );
    }
  });

  const F = { xs: '12px', sm: '13px', md: '14px', lg: '16px' } as const;
  it.each(controls)('%s takes its text size from the scale', (_, file, sel) => {
    const css = compile(file);
    for (const s of sizes) {
      expect(decls(css, sel(s), 'font-size').at(-1)).toBe(
        `var(--control-text-${s}, ${F[s]})`,
      );
    }
  });

  it('defines one text scale', () => {
    for (const [s, px] of Object.entries(F)) {
      expect(token(`--control-text-${s}`)).toBe(px);
    }
  });

  it('Select xs takes its height from the scale', () => {
    const css = compile('Select/Select.styl');
    expect(decls(css, '[data-size="xs"]', 'height').at(-1)).toBe(
      'var(--control-h-xs, 28px)',
    );
  });

  // A clean Input has no corner: its renderer sets one.
  const cornerSel: Record<string, (s: string) => string> = {
    Input: s => `.root.variant-default.size-${s}`,
  };
  it.each(controls)('%s has the corner of its size', (name, file, sizeSel) => {
    const sel = cornerSel[name] ?? sizeSel;
    const css = compile(file);
    for (const s of sizes) {
      expect(decls(css, sel(s), 'border-radius').at(-1)).toBe(corner(s));
    }
  });

  it('Select xs has the sm corner', () => {
    const css = compile('Select/Select.styl');
    expect(decls(css, '[data-size="xs"]', 'border-radius').at(-1)).toBe(corner('xs'));
  });

  it.each([
    ['Button', 'Button/Button.styl', '.round', '.sizeLg {'],
    ['Input', 'Input/Input.styl', '.root.variant-default.round', '.root.variant-default.size-lg {'],
  ])('%s round is a pill, after the size rules', (_, file, sel, lg) => {
    const css = compile(file);
    expect(decls(css, sel, 'border-radius').at(-1)).toBe('100px');
    const at = (needle: string) => css.lastIndexOf(needle);
    expect(at(lg)).toBeGreaterThan(-1);
    expect(at(`${sel} {`)).toBeGreaterThan(at(lg));
  });

  it('leaves a ToggleGroup item its Toggle size corner, picked or not', () => {
    const css = compile('ToggleGroup/ToggleGroup.styl');
    expect(css).toMatch(/\.item\s*\{/);
    expect(css).toMatch(/\.item\[data-state='on'\]\s*\{/);
    expect(decls(css, '.item', 'border-radius')).toEqual([]);
    expect(decls(css, ".item[data-state='on']", 'border-radius')).toEqual([]);
  });

  it('keeps a md icon button square', () => {
    const css = compile('Button/Button.styl');
    expect(decls(css, '.sizeIcon.sizeMd', 'width').at(-1)).toBe('var(--control-h-md, 40px)');
  });
});

describe('clean Input', () => {
  it('sets no corner, so its renderer can', () => {
    const css = compile('Input/Input.styl');
    for (const s of ['sm', 'md', 'lg']) {
      expect(decls(css, `.root.size-${s}`, 'border-radius')).toEqual([]);
    }
  });
});
