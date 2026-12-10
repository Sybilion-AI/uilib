import { useEffect, useRef, useState } from 'react';

/** Measures a string's rendered width in px. */
export type MeasureText = (text: string) => number;

const ELLIPSIS = '…';
/**
 * Spaces a label may wrap at; not the no-break spaces (U+00A0, U+202F) that
 * number and date formatters put in on purpose.
 */
export const BREAKABLE_SPACE = /[ \t\n\r]+/;

/** Cuts `text` so that it plus "…" fits `maxWidth` (at least one character). */
function cutToFit(text: string, maxWidth: number, measure: MeasureText) {
  // By characters, not UTF-16 units, so an emoji is never cut in half.
  const chars = Array.from(text);
  const prefix = (n: number) => chars.slice(0, n).join('');
  // Longest prefix that fits, by binary search (each measure is a layout).
  let lo = 1;
  let hi = chars.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measure(prefix(mid) + ELLIPSIS) <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return prefix(lo).trimEnd() + ELLIPSIS;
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
  const words = text.split(BREAKABLE_SPACE).filter(Boolean);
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
/** A width was taken while a web font was loading (the fallback font's). */
let measuredWhileLoading = false;

/**
 * Width in px of `text` at `fontSize` in `fontFamily` (the chart's font; the
 * page's when empty), measured in a hidden span the way recharts measures
 * its own labels. 0 on the server.
 */
export function measureLabel(
  text: string,
  fontSize: string,
  fontFamily = '',
): number {
  if (typeof document === 'undefined') return 0;
  const key = `${fontFamily}\u0000${fontSize}\u0000${text}`;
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
  span.style.fontFamily = fontFamily;
  span.textContent = text;
  const width = span.getBoundingClientRect().width;
  span.textContent = '';
  // A width taken while a web font is still loading is the fallback font's;
  // fontsLoaded clears the cache once loading is done.
  if (document.fonts?.status === 'loading') measuredWhileLoading = true;
  if (cache.size > 10000) cache.clear();
  cache.set(key, width);
  return width;
}

/** Goes up each time web fonts finish loading and the cache is dropped. */
let fontsGeneration = 0;
const fontSubscribers = new Set<() => void>();
let listening = false;

function fontsLoaded() {
  // Any font that finished loading may be the labels' (one requested only
  // after the first measure reads as 'loaded' then): measure again.
  measuredWhileLoading = false;
  fontsGeneration += 1;
  cache.clear();
  fontSubscribers.forEach(notify => notify());
}

/**
 * A number that goes up each time the page's web fonts finish loading,
 * after dropping the widths measured before; use it to measure again. One
 * listener serves every chart on the page.
 */
export function useFontsVersion(): number {
  const [version, setVersion] = useState(0);
  // The cache generation this chart last measured with.
  const seen = useRef(fontsGeneration);
  seen.current = fontsGeneration;
  useEffect(() => {
    const fonts = typeof document === 'undefined' ? undefined : document.fonts;
    if (!fonts?.addEventListener) return;
    const bump = () => setVersion(v => v + 1);
    fontSubscribers.add(bump);
    if (!listening) {
      listening = true;
      // Fires when a load finishes, including one under way at mount.
      fonts.addEventListener('loadingdone', fontsLoaded);
    }
    // A load that finished before the listener was attached.
    if (measuredWhileLoading && fonts.status !== 'loading') fontsLoaded();
    // Another chart's effect already dropped the widths this one used.
    else if (seen.current !== fontsGeneration) bump();
    return () => {
      fontSubscribers.delete(bump);
    };
  }, []);
  return version;
}
