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
  it('defines one height scale and one corner', () => {
    expect(token('--control-h-xs')).toBe('28px');
    expect(token('--control-h-sm')).toBe('32px');
    expect(token('--control-h-md')).toBe('40px');
    expect(token('--control-h-lg')).toBe('48px');
    expect(token('--radius-control')).toBe('16px');
  });

  const H = { xs: '28px', sm: '32px', md: '40px', lg: '48px' } as const;
  const corner = 'var(--radius-control, 16px)';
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

  it('Select xs takes its height from the scale', () => {
    const css = compile('Select/Select.styl');
    expect(decls(css, '[data-size="xs"]', 'height').at(-1)).toBe(
      'var(--control-h-xs, 28px)',
    );
  });

  it.each(controls)('%s has the shared corner on every size', (_, file, sel) => {
    const css = compile(file);
    for (const s of sizes) {
      const radii = decls(css, sel(s), 'border-radius');
      // A size rule sets the shared corner or none (the base rule has it).
      for (const r of radii) expect(r).toBe(corner);
    }
    expect(css).toContain(`border-radius: ${corner}`);
  });

  it('gives a bordered Input the shared corner', () => {
    const css = compile('Input/Input.styl');
    expect(decls(css, '.root.variant-default', 'border-radius').at(-1)).toBe(corner);
  });

  it('gives a ToggleGroup item the shared corner, picked or not', () => {
    const css = compile('ToggleGroup/ToggleGroup.styl');
    expect(decls(css, '.item', 'border-radius').at(-1)).toBe(corner);
    expect(decls(css, ".item[data-state='on']", 'border-radius')).toEqual([]);
  });

  it('keeps a md icon button square', () => {
    const css = compile('Button/Button.styl');
    expect(decls(css, '.sizeIcon.sizeMd', 'width').at(-1)).toBe('var(--control-h-md, 40px)');
  });
});
