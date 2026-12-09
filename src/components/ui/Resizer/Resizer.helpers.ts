import type { SizeValue } from './Resizer.types';

export type ParsedMin =
  | { kind: 'pct'; value: number }
  | { kind: 'px'; value: number };

export function parseMinWidth(value: SizeValue | undefined): ParsedMin | null {
  if (value == null || value === '') return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? { kind: 'pct', value } : null;
  }
  const s = String(value).trim().toLowerCase();
  const n = parseFloat(s);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (s.endsWith('px')) return { kind: 'px', value: n };
  return { kind: 'pct', value: n };
}

export function isPxMin(value: SizeValue | undefined) {
  return parseMinWidth(value)?.kind === 'px';
}

export function minToPct(value: SizeValue | undefined, totalPx: number) {
  const parsed = parseMinWidth(value);
  if (!parsed) return 0;
  if (parsed.kind === 'pct') return parsed.value;
  return totalPx > 0 ? (parsed.value / totalPx) * 100 : 0;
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

/** Grows panes below their min by taking slack from the others; scales the mins when they exceed 100%. */
export function clampAll(sizes: number[], mins: number[]) {
  const next = sizes.slice();
  const minSum = mins.reduce((sum, n) => sum + n, 0);
  if (minSum >= 100 && minSum > 0) {
    return mins.map(n => (n / minSum) * 100);
  }

  for (let i = 0; i < next.length; i++) {
    const deficit = mins[i] - next[i];
    if (deficit <= 0) continue;
    let need = deficit;
    for (let j = 0; j < next.length && need > 0; j++) {
      if (j === i) continue;
      const slack = next[j] - mins[j];
      if (slack <= 0) continue;
      const take = Math.min(slack, need);
      next[j] -= take;
      need -= take;
    }
    next[i] += deficit - need;
  }

  return next;
}

/** Sizes from the props: the given ones, an equal share for the rest. */
export function initialSizes(count: number, sizes: number[] | undefined) {
  const equal = count ? 100 / count : 0;
  return Array.from({ length: count }, (_, i) => {
    const n = sizes?.[i];
    return typeof n === 'number' && Number.isFinite(n) ? n : equal;
  });
}

export function isValidSizes(value: unknown, count: number): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === count &&
    value.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0)
  );
}

export const toPct = (n: number) => `${Number(n.toFixed(4))}%`;
