import {
  type Size,
  clampPair,
  deserializeSizes,
  fitPx,
  initialSizes,
  layoutPx,
  minToPx,
  movePair,
  parseMin,
  parseSize,
  serializeSizes,
} from './Resizer.helpers';

const pct = (value: number): Size => ({ kind: 'pct', value });
const px = (value: number): Size => ({ kind: 'px', value });
const auto: Size = { kind: 'auto' };

describe('parseMin', () => {
  test('reads numbers and % as percent, px as pixels', () => {
    expect(parseMin(20)).toEqual({ kind: 'pct', value: 20 });
    expect(parseMin('15%')).toEqual({ kind: 'pct', value: 15 });
    expect(parseMin('200px')).toEqual({ kind: 'px', value: 200 });
    expect(parseMin('200PX' as '200px')).toEqual({ kind: 'px', value: 200 });
  });

  test('ignores other units, empty and non-positive values', () => {
    expect(parseMin(undefined)).toBeNull();
    expect(parseMin('' as '0%')).toBeNull();
    expect(parseMin(0)).toBeNull();
    expect(parseMin('-10px')).toBeNull();
    expect(parseMin('16rem' as '16px')).toBeNull();
    expect(parseMin('30vw' as '30px')).toBeNull();
    expect(parseMin('1e2px')).toEqual({ kind: 'px', value: 100 });
    expect(parseMin('px' as '0px')).toBeNull();
    expect(parseMin('0x10px' as '16px')).toBeNull();
  });
});

describe('minToPx', () => {
  test('converts % using the container size', () => {
    expect(minToPx('20%', 1000)).toBe(200);
    expect(minToPx(10, 800)).toBe(80);
    expect(minToPx('120px', 1000)).toBe(120);
    expect(minToPx('20%', 0)).toBe(0);
  });
});

describe('parseSize', () => {
  test('reads auto, px and %', () => {
    expect(parseSize('auto')).toEqual(auto);
    expect(parseSize('240px')).toEqual(px(240));
    expect(parseSize(30)).toEqual(pct(30));
    expect(parseSize(undefined)).toBeNull();
    expect(parseSize('0px')).toEqual(px(0));
    expect(parseSize('0%')).toEqual(pct(0));
  });
});

describe('initialSizes', () => {
  test('missing panes share what the given ones leave', () => {
    expect(initialSizes(3, [50])).toEqual([pct(50), pct(25), pct(25)]);
    expect(initialSizes(2, undefined)).toEqual([pct(50), pct(50)]);
    expect(initialSizes(0, undefined)).toEqual([]);
  });

  test('scales the % panes to 100', () => {
    expect(initialSizes(2, [30, 30])).toEqual([pct(50), pct(50)]);
    const [a, b, c] = initialSizes(3, [60, 60]);
    expect(a).toEqual(b);
    expect(c.kind === 'pct' && c.value).toBeGreaterThan(0);
    expect([a, b, c].reduce((acc, s) => acc + (s.kind === 'pct' ? s.value : 0), 0)).toBeCloseTo(100);
  });

  test('with no % pane, the last px pane fills', () => {
    expect(initialSizes(2, ['200px', '300px'])).toEqual([px(200), pct(100)]);
  });

  test('keeps px and auto panes', () => {
    expect(initialSizes(3, ['auto', '240px'])).toEqual([auto, px(240), pct(100)]);
  });
});

describe('fitPx', () => {
  test('grows a pane up to its min by taking slack from others', () => {
    // 100 missing, taken in proportion to the room (400 and 300).
    fitPx([100, 500, 400], [200, 100, 100], 1000).forEach((n, i) =>
      expect(n).toBeCloseTo([200, 442.857, 357.143][i], 2),
    );
  });

  test('uses unused space before taking from other panes', () => {
    expect(fitPx([100, 300], [200, 0], 1000)).toEqual([200, 300]);
  });

  test('shrinks panes above their mins when the sum is over the total', () => {
    // 200 over: taken from the slack above the mins (400 and 200) in proportion.
    const [a, b] = fitPx([600, 600], [200, 400], 1000);
    expect(a).toBeCloseTo(466.667, 2);
    expect(b).toBeCloseTo(533.333, 2);
  });

  test('takes from % panes before px panes', () => {
    expect(fitPx([200, 700, 100], [0, 0, 300], 1000, [false, true, true])).toEqual([200, 500, 300]);
  });

  test('scales mins that do not fit', () => {
    expect(fitPx([50, 50], [800, 400], 600)).toEqual([400, 200]);
  });
});

describe('layoutPx', () => {
  test('% panes share what px and auto panes leave', () => {
    expect(layoutPx([auto, px(200), pct(25), pct(75)], 1000, [100, 0, 0, 0], [0, 0, 0, 0])).toEqual([
      100, 200, 175, 525,
    ]);
  });

  test('a px pane gives way to a neighbour min when the container is small', () => {
    expect(layoutPx([px(400), pct(100)], 600, [], [0, 300])).toEqual([300, 300]);
  });

  test('the chosen split comes back when there is room again', () => {
    const chosen = [pct(80), pct(20)];
    expect(layoutPx(chosen, 500, [], [300, 300])).toEqual([250, 250]);
    expect(layoutPx(chosen, 1200, [], [300, 300])).toEqual([900, 300]);
  });
});

describe('movePair', () => {
  test('changes only the pair; other panes keep their chosen size', () => {
    // The px pane is squeezed on screen but stays 400 when chosen.
    const chosen = [px(400), pct(50), pct(50)];
    expect(movePair(chosen, 1, 350, 250, [400, 300, 300], 1000)).toEqual([px(400), pct(58.3333), pct(41.6667)]);
  });

  test('a % pane outside the pair keeps its weight', () => {
    const chosen = [pct(80), pct(10), pct(10)];
    // Drawn 800 / 100 / 100; the first handle moves 100 to the left.
    const next = movePair(chosen, 0, 700, 200, [800, 100, 100], 1000);
    expect(next).toEqual([pct(70), pct(20), pct(10)]);
    layoutPx(next, 2000, [], [0, 0, 0]).forEach((n, i) => expect(n).toBeCloseTo([1400, 400, 200][i], 2));
  });

  test('a px pane next to a % pane: the other % panes keep their px', () => {
    const chosen = [px(200), pct(50), pct(50)];
    // Sidebar 200 -> 300 takes 100 from the chat; the side panel stays 400.
    const next = movePair(chosen, 0, 300, 300, [200, 400, 400], 1000);
    expect(next[0]).toEqual(px(300));
    layoutPx(next, 1000, [], [0, 0, 0]).forEach((n, i) => expect(n).toBeCloseTo([300, 300, 400][i], 2));
  });
});

describe('movePair with px panes filling the container', () => {
  test('a pane outside the pair keeps its weight and comes back', () => {
    const next = movePair([px(800), pct(50), pct(50)], 0, 700, 100, [800, 0, 0], 800);
    expect(next[0]).toEqual(px(700));
    expect(next[2]).toEqual(pct(50));
    layoutPx(next, 2000, [], [0, 0, 0]).forEach((n, i) => expect(n).toBeCloseTo([700, 650, 650][i], 2));
  });
});

describe('movePair with a squeezed px pane', () => {
  test('keeps the px pane chosen and no % pane collapses', () => {
    const chosen = [px(400), pct(30), pct(30), pct(40)];
    // Pane 4 is held at its 100px min, above its share: the pair lands
    // close to its targets and pane 4 keeps a real weight.
    const next = movePair(chosen, 1, 120, 80, [200, 100, 100, 100], 500);
    expect(next[0]).toEqual(px(400));
    expect(next[3].kind === 'pct' && next[3].value).toBeGreaterThan(25);
  });
});

describe('clampPair', () => {
  test('keeps both panes at or above their mins', () => {
    expect(clampPair(-10, 600, 200, 150)).toBe(200);
    expect(clampPair(800, 600, 200, 150)).toBe(450);
    expect(clampPair(400, 500, 300, 300)).toBeNull();
  });
});

describe('remembered sizes', () => {
  test('round-trip when the kinds match the props', () => {
    const sizes = [auto, px(240), pct(100)];
    const stored = serializeSizes(sizes);
    expect(stored).toEqual([null, '240px', 100]);
    expect(deserializeSizes(stored, sizes)).toEqual(sizes);
  });

  test('are ignored when the count or a kind differs', () => {
    expect(deserializeSizes([50, 50], [pct(33), pct(33), pct(34)])).toBeNull();
    expect(deserializeSizes(['240px', 100], [pct(50), pct(50)])).toBeNull();
    expect(deserializeSizes([null, 100], [px(240), pct(100)])).toBeNull();
    expect(deserializeSizes('x', [pct(100)])).toBeNull();
  });
});
