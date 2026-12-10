import { wrapLabel } from '#uilib/components/ui/BarChart/wrapLabel';

// 10px a character keeps the arithmetic readable.
const measure = (text: string) => text.length * 10;

describe('wrapLabel', () => {
  it('keeps a label that fits on one line', () => {
    expect(wrapLabel('Energy', 100, 3, measure)).toEqual({
      lines: ['Energy'],
      truncated: false,
    });
  });

  it('breaks between words', () => {
    expect(wrapLabel('Freight and logistics', 100, 3, measure)).toEqual({
      lines: ['Freight', 'and', 'logistics'],
      truncated: false,
    });
    expect(wrapLabel('Freight and logistics', 110, 3, measure)).toEqual({
      lines: ['Freight and', 'logistics'],
      truncated: false,
    });
    expect(wrapLabel('Price per unit', 100, 3, measure)).toEqual({
      lines: ['Price per', 'unit'],
      truncated: false,
    });
  });

  it('cuts a word wider than a line', () => {
    expect(wrapLabel('Polypropylene resin', 60, 3, measure)).toEqual({
      lines: ['Polyp…', 'resin'],
      truncated: true,
    });
  });

  it('does not wrap at a no-break space', () => {
    expect(wrapLabel('1\u202f234 €', 60, 3, measure).lines).toEqual([
      '1\u202f234',
      '€',
    ]);
  });

  it('never cuts a character in half', () => {
    const { lines } = wrapLabel('📦📦📦📦📦📦', 50, 3, measure);
    expect(lines[0]).toBe('📦📦…');
    expect(lines[0].isWellFormed()).toBe(true);
  });

  it('ends the last allowed line in an ellipsis', () => {
    expect(wrapLabel('a b c d e', 30, 2, measure)).toEqual({
      lines: ['a b', 'c…'],
      truncated: true,
    });
  });

  it('stays on one line with no width to wrap to', () => {
    expect(wrapLabel('Long label here', 0, 3, measure)).toEqual({
      lines: ['Long label here'],
      truncated: false,
    });
  });
});
