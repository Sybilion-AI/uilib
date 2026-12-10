/** Measures a string's rendered width in px. */
export type MeasureText = (text: string) => number;

const ELLIPSIS = '…';

/** Cuts `text` so that it plus "…" fits `maxWidth` (at least one character). */
function cutToFit(text: string, maxWidth: number, measure: MeasureText) {
  // Longest prefix that fits, by binary search (each measure is a layout).
  let lo = 1;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measure(text.slice(0, mid) + ELLIPSIS) <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return text.slice(0, lo).trimEnd() + ELLIPSIS;
}

export interface WrappedLabel {
  lines: string[];
  /** True when part of the label was cut off to fit. */
  truncated: boolean;
}

/**
 * Splits a label into lines no wider than `maxWidth`, breaking between
 * words, onto at most `maxLines` lines. A word wider than a line on its own
 * is cut and ends in "…", and so does the last line when the label needs
 * more lines than allowed. With no width known (`maxWidth` ≤ 0, before
 * layout or on the server) the label stays on one line.
 */
export function wrapLabel(
  text: string,
  maxWidth: number,
  maxLines: number,
  measure: MeasureText,
): WrappedLabel {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return { lines: [''], truncated: false };
  if (!(maxWidth > 0)) return { lines: [words.join(' ')], truncated: false };

  const lines: string[] = [];
  let truncated = false;
  let current = '';
  for (const word of words) {
    const joined = current ? `${current} ${word}` : word;
    if (measure(joined) <= maxWidth) {
      current = joined;
      continue;
    }
    if (current) lines.push(current);
    if (measure(word) <= maxWidth) {
      current = word;
    } else {
      lines.push(cutToFit(word, maxWidth, measure));
      truncated = true;
      current = '';
    }
  }
  if (current) lines.push(current);

  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    const last = kept[maxLines - 1];
    kept[maxLines - 1] = last.endsWith(ELLIPSIS)
      ? last
      : measure(last + ELLIPSIS) <= maxWidth
        ? last + ELLIPSIS
        : cutToFit(last, maxWidth, measure);
    return { lines: kept, truncated: true };
  }
  return { lines, truncated };
}

const MEASURE_ID = 'uilib-bar-chart-label-measure';
const cache = new Map<string, number>();

/**
 * Width in px of `text` at `fontSize`, measured in a hidden span in the
 * page's font (the way recharts measures its own labels). 0 on the server.
 */
export function measureLabel(text: string, fontSize: string): number {
  if (typeof document === 'undefined') return 0;
  const key = `${fontSize}\u0000${text}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;

  let span = document.getElementById(MEASURE_ID);
  if (!span) {
    span = document.createElement('span');
    span.id = MEASURE_ID;
    span.setAttribute('aria-hidden', 'true');
    Object.assign(span.style, {
      position: 'absolute',
      top: '-20000px',
      left: '0',
      padding: '0',
      margin: '0',
      border: 'none',
      whiteSpace: 'pre',
      visibility: 'hidden',
    });
    document.body.appendChild(span);
  }
  span.style.fontSize = fontSize;
  span.textContent = text;
  const width = span.getBoundingClientRect().width;
  span.textContent = '';
  if (cache.size > 2000) cache.clear();
  cache.set(key, width);
  return width;
}
