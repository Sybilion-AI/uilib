import type { MinSize, PaneSize } from './Resizer.types';

export type Size =
  | { kind: 'pct'; value: number }
  | { kind: 'px'; value: number }
  | { kind: 'auto' };

const NUMBER_UNIT = /^(-?\d+(?:\.\d+)?|-?\.\d+)\s*(px|%)?$/;

/** A min size in % or px; anything else (other units, zero, negative) is no min. */
export function parseMin(
  value: MinSize | undefined,
): { kind: 'pct' | 'px'; value: number } | null {
  if (value == null) return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? { kind: 'pct', value } : null;
  }
  const m = NUMBER_UNIT.exec(String(value).trim().toLowerCase());
  if (!m) return null;
  const n = parseFloat(m[1]);
  if (!Number.isFinite(n) || n <= 0) return null;
  return { kind: m[2] === 'px' ? 'px' : 'pct', value: n };
}

/** A min in px against the container's size. */
export function minToPx(value: MinSize | undefined, totalPx: number) {
  const parsed = parseMin(value);
  if (!parsed || totalPx <= 0) return parsed?.kind === 'px' ? parsed.value : 0;
  return parsed.kind === 'px' ? parsed.value : (parsed.value / 100) * totalPx;
}

/** A pane size from the props; invalid values are null (filled as an equal share). */
export function parseSize(value: PaneSize | undefined): Size | null {
  if (value === 'auto') return { kind: 'auto' };
  const parsed = parseMin(value as MinSize | undefined);
  if (parsed) return parsed;
  // A pane dragged to nothing is a size too (parseMin treats 0 as no min).
  if (value === 0) return { kind: 'pct', value: 0 };
  const m = typeof value === 'string' ? NUMBER_UNIT.exec(value.trim().toLowerCase()) : null;
  if (m && parseFloat(m[1]) === 0) return { kind: m[2] === 'px' ? 'px' : 'pct', value: 0 };
  return null;
}

/** Scales the % panes so they total 100. */
export function normalizePct(sizes: Size[]): Size[] {
  const pct = sizes.filter(s => s.kind === 'pct') as { value: number }[];
  const sum = pct.reduce((acc, s) => acc + s.value, 0);
  const equal = pct.length ? 100 / pct.length : 0;
  return sizes.map(s =>
    s.kind === 'pct'
      ? { kind: 'pct', value: sum > 0 ? (s.value / sum) * 100 : equal }
      : s,
  );
}

/** Sizes from the props: the given ones, and what the given % leave shared by the rest. */
export function initialSizes(
  count: number,
  sizes: (PaneSize | undefined)[] | undefined,
): Size[] {
  const parsed = Array.from({ length: count }, (_, i) => parseSize(sizes?.[i]));
  const givenPct = parsed.reduce(
    (acc, s) => acc + (s?.kind === 'pct' ? s.value : 0),
    0,
  );
  const missing = parsed.filter(s => s === null).length;
  const pctPanes = parsed.filter(s => s?.kind === 'pct').length;
  const rest = 100 - givenPct;
  // Missing panes share what the given ones leave; nothing when they leave nothing.
  const fill = pctPanes === 0 ? 100 / Math.max(missing, 1) : Math.max(rest, 0) / Math.max(missing, 1);
  const out = parsed.map((s): Size => s ?? { kind: 'pct', value: fill });
  // With no % pane nothing would fill the container: the last px pane does.
  if (!out.some(s => s.kind === 'pct')) {
    const last = out.map(s => s.kind).lastIndexOf('px');
    if (last >= 0) out[last] = { kind: 'pct', value: 100 };
  }
  return normalizePct(out);
}

/** Takes up to `amount` from the `panes`, in proportion to their room above the min; returns what is still missing. */
function takeRoom(next: number[], mins: number[], panes: number[], amount: number) {
  if (amount <= 0) return 0;
  const room = panes.map(i => Math.max(next[i] - mins[i], 0));
  const roomSum = room.reduce((sum, n) => sum + n, 0);
  if (roomSum <= 0) return amount;
  const take = Math.min(amount, roomSum);
  panes.forEach((i, k) => {
    next[i] -= (room[k] / roomSum) * take;
  });
  return amount - take;
}

/**
 * Fits sizes (px) into `total`. Space for a pane below its min, or to bring
 * the sum down to `total`, comes from unused space first, then from the
 * panes of `giveFirst` (the % panes), then from the rest (the px panes), each
 * in proportion to its room above its min. Mins that alone do not fit are
 * scaled down.
 */
export function fitPx(
  sizes: number[],
  mins: number[],
  total: number,
  giveFirst: boolean[] = sizes.map(() => true),
) {
  const minSum = mins.reduce((sum, n) => sum + n, 0);
  if (minSum >= total) {
    return minSum > 0
      ? mins.map(n => (n / minSum) * Math.max(total, 0))
      : sizes.map(() => 0);
  }

  const next = sizes.map(n => Math.max(n, 0));
  const first = next.map((_, i) => i).filter(i => giveFirst[i]);
  const then = next.map((_, i) => i).filter(i => !giveFirst[i]);
  const take = (amount: number, except: number) => {
    const without = (list: number[]) => list.filter(i => i !== except);
    const rest = takeRoom(next, mins, without(first), amount);
    return takeRoom(next, mins, without(then), rest);
  };

  for (let i = 0; i < next.length; i++) {
    const deficit = mins[i] - next[i];
    if (deficit <= 0) continue;
    const spare = Math.max(total - next.reduce((sum, n) => sum + n, 0), 0);
    const fromSpare = Math.min(spare, deficit);
    const missing = take(deficit - fromSpare, i);
    next[i] += deficit - missing;
  }

  const over = next.reduce((sum, n) => sum + n, 0) - total;
  if (over > 0) take(over, -1);
  return next;
}

/**
 * The size in px each pane is drawn at: px panes at their px, auto panes at
 * their measured size, % panes sharing what is left; then fitted to the mins.
 */
export function layoutPx(
  sizes: Size[],
  totalPx: number,
  autoPx: number[],
  minsPx: number[],
) {
  const fixed = sizes.reduce((acc, s, i) => acc + (s.kind === 'auto' ? autoPx[i] ?? 0 : 0), 0);
  const pxSum = sizes.reduce((acc, s) => acc + (s.kind === 'px' ? s.value : 0), 0);
  const pctSum = sizes.reduce((acc, s) => acc + (s.kind === 'pct' ? s.value : 0), 0);
  const free = Math.max(totalPx - fixed - pxSum, 0);
  const raw = sizes.map((s, i) => {
    if (s.kind === 'auto') return autoPx[i] ?? 0;
    if (s.kind === 'px') return s.value;
    return pctSum > 0 ? (s.value / pctSum) * free : 0;
  });

  const movable = sizes.map((s, i) => (s.kind === 'auto' ? -1 : i)).filter(i => i >= 0);
  const fitted = fitPx(
    movable.map(i => raw[i]),
    movable.map(i => minsPx[i] ?? 0),
    Math.max(totalPx - fixed, 0),
    movable.map(i => sizes[i].kind === 'pct'),
  );
  const out = raw.slice();
  movable.forEach((i, k) => {
    out[i] = fitted[k];
  });
  return out;
}

/**
 * Chosen sizes after the boundary between `index` and `index + 1` moved so
 * the pair is drawn at `leftPx` / `rightPx` in a container of `totalPx`
 * (auto panes at `autoPx`). The pair takes its new sizes; every other pane
 * keeps the size the person chose: px panes their px, % panes their weight.
 */
export function movePair(
  chosen: Size[],
  index: number,
  leftPx: number,
  rightPx: number,
  totalPx: number,
  autoPx: number[] = [],
): Size[] {
  const target = new Map([
    [index, leftPx],
    [index + 1, rightPx],
  ]);
  const next = chosen.map((s, i): Size =>
    target.has(i) && s.kind === 'px'
      ? { kind: 'px', value: round(target.get(i)!) }
      : s,
  );

  const pairPct = [index, index + 1].filter(i => next[i]?.kind === 'pct');
  if (pairPct.length) {
    const weight = (s: Size) => (s.kind === 'pct' ? s.value : 0);
    const otherWeight = next.reduce(
      (acc, s, i) => acc + (target.has(i) ? 0 : weight(s)),
      0,
    );
    const fixed = next.reduce(
      (acc, s, i) =>
        acc + (s.kind === 'auto' ? autoPx[i] ?? 0 : s.kind === 'px' ? s.value : 0),
      0,
    );
    // The space the % panes share once the px panes have their new sizes.
    const free = Math.max(totalPx - fixed, 0);
    const pairPx = pairPct.reduce((acc, i) => acc + target.get(i)!, 0);
    // Weight that gives the pair `pairPx` of `free` next to the others' weight.
    const pairWeight =
      otherWeight > 0
        ? free > pairPx
          ? (pairPx * otherWeight) / (free - pairPx)
          : otherWeight * 1000
        : 100;
    pairPct.forEach(i => {
      const share = pairPx > 0 ? target.get(i)! / pairPx : 1 / pairPct.length;
      next[i] = { kind: 'pct', value: pairWeight * share };
    });
  }

  return normalizePct(next).map(s =>
    s.kind === 'pct' ? { kind: 'pct', value: round(s.value) } : s,
  );
}

/** The left pane's next size, keeping both panes of the pair at or above their mins. */
export function clampPair(
  nextLeft: number,
  combined: number,
  minLeft: number,
  minRight: number,
) {
  const maxLeft = combined - minRight;
  if (minLeft > maxLeft) return null;
  return Math.min(Math.max(nextLeft, minLeft), maxLeft);
}

/** Stored form: a number for %, `"Npx"` for px, null for auto. */
export function serializeSizes(sizes: Size[]) {
  return sizes.map(s =>
    s.kind === 'auto' ? null : s.kind === 'px' ? `${s.value}px` : s.value,
  );
}

/** Remembered sizes, only when each pane has the kind the props give it now. */
export function deserializeSizes(value: unknown, kinds: Size[]): Size[] | null {
  if (!Array.isArray(value) || value.length !== kinds.length) return null;
  const out: Size[] = [];
  for (let i = 0; i < kinds.length; i++) {
    const v = value[i];
    const kind = kinds[i].kind;
    if (kind === 'auto') {
      if (v !== null) return null;
      out.push({ kind: 'auto' });
      continue;
    }
    const parsed = typeof v === 'number' || typeof v === 'string' ? parseSize(v as PaneSize) : null;
    if (!parsed || parsed.kind !== kind) return null;
    out.push(parsed);
  }
  return normalizePct(out);
}

export const round = (n: number) => Number(n.toFixed(4));
