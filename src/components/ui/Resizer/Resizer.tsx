import cn from 'classnames';
import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  Fragment,
  isValidElement,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';

import {
  notifyPanelWidthDragEnd,
  notifyPanelWidthDragStart,
} from '#uilib/components/ui/SmartTextTruncate/SmartTextTruncate';

import {
  type Size,
  clampPair,
  deserializeSizes,
  initialSizes,
  layoutPx,
  minToPx,
  round,
  serializeSizes,
  movePair,
} from './Resizer.helpers';
import S from './Resizer.styl';
import type { ResizerProps } from './Resizer.types';

const LS_PREFIX = 'uilib:resizer:';
/** Keyboard step, in % of the handle's pair (Shift: the large one). */
const KEY_STEP = 1;
const KEY_STEP_LARGE = 10;

// useLayoutEffect warns during a server render; the effects only touch the DOM.
const useIsomorphicLayoutEffect =
  typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * One saved split per layout (its panes' kinds, e.g. `px pct pct`), so
 * showing a pane does not lose the other layout's.
 */
const storageKey = (rememberKey: string, layout: string) =>
  `${LS_PREFIX}${rememberKey}:${layout}`;

function loadRemembered(
  rememberKey: string | undefined,
  layout: string,
  kinds: Size[],
) {
  if (!rememberKey || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(storageKey(rememberKey, layout));
    return raw ? deserializeSizes(JSON.parse(raw), kinds) : null;
  } catch {
    return null;
  }
}

function saveRemembered(
  rememberKey: string,
  layout: string,
  sizes: Size[],
  pxByOrig: Map<number, number>,
) {
  try {
    window.localStorage.setItem(
      storageKey(rememberKey, layout),
      JSON.stringify(serializeSizes(sizes)),
    );
    window.localStorage.setItem(
      storageKey(rememberKey, 'px'),
      JSON.stringify(Object.fromEntries(pxByOrig)),
    );
  } catch {
    // Storage full or blocked: the sizes still apply for this page view.
  }
}

/**
 * The latest px width of each px pane, by its index in `content`, saved
 * once for every layout, so a sidebar keeps its width as panels come and go.
 */
function loadRememberedPx(rememberKey: string | undefined) {
  const out = new Map<number, number>();
  if (!rememberKey || typeof window === 'undefined') return out;
  try {
    const raw = window.localStorage.getItem(storageKey(rememberKey, 'px'));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object') {
      Object.entries(parsed as Record<string, unknown>).forEach(([k, v]) => {
        const i = Number(k);
        if (Number.isInteger(i) && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
          out.set(i, v);
        }
      });
    }
  } catch {
    // Unreadable: no kept widths.
  }
  return out;
}

/** CSS variables a pane is drawn with: `--resizer-size` for a px pane, `--resizer-grow` for a % pane. */
function paneVars(size: Size, drawnPx?: number): CSSProperties {
  if (size.kind === 'px') {
    return { '--resizer-size': `${round(drawnPx ?? size.value)}px` } as CSSProperties;
  }
  if (size.kind === 'pct') {
    return { '--resizer-grow': String(round(size.value)) } as CSSProperties;
  }
  return {};
}

// Drags running at once, across every Resizer: the body's user-select and
// the truncation fast mode are shared, so the first drag sets them and the
// last one to end puts them back.
let bodyDrags = 0;
let bodyUserSelect = '';
let panelDrags = 0;

function beginBodyDrag() {
  if (bodyDrags++ === 0) {
    bodyUserSelect = document.body.style.userSelect;
    document.body.style.userSelect = 'none';
  }
}

function endBodyDrag() {
  if (bodyDrags > 0 && --bodyDrags === 0) {
    document.body.style.userSelect = bodyUserSelect;
  }
}

function beginPanelDrag() {
  if (panelDrags++ === 0) notifyPanelWidthDragStart();
}

function endPanelDrag() {
  if (panelDrags > 0 && --panelDrags === 0) notifyPanelWidthDragEnd();
}

/** A handle's value before layout: its pane's share of the pair, from the % sizes. */
function initialAria(initial: Size[], i: number) {
  const a = initial[i];
  const b = initial[i + 1];
  if (!a || !b || a.kind === 'auto' || b.kind === 'auto') return {};
  // A % pair by its weights; a px pane beside a % pane is not known before
  // layout, so it starts in the middle.
  const now =
    a.kind === 'pct' && b.kind === 'pct' && a.value + b.value > 0
      ? (a.value / (a.value + b.value)) * 100
      : a.kind === 'px' && b.kind === 'px' && a.value + b.value > 0
        ? (a.value / (a.value + b.value)) * 100
        : 50;
  return {
    'aria-valuenow': Math.round(now),
    'aria-valuemin': 0,
    'aria-valuemax': 100,
  };
}

export function Resizer({
  vertical = false,
  content,
  className,
  sizes,
  minWidths,
  rememberKey,
  handleLabel = 'Resize panes',
}: ResizerProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const panesRef = useRef<(HTMLDivElement | null)[]>([]);
  const handlesRef = useRef<(HTMLDivElement | null)[]>([]);
  const stopDragRef = useRef<(() => void) | null>(null);
  // false, null, undefined, '' and 0 are no pane (`[nav, showSide && side]`).
  // `sizes` and `minWidths` stay matched to `content` by its own index.
  const isPane = (item: unknown) =>
    item !== null &&
    item !== undefined &&
    item !== '' &&
    item !== 0 &&
    typeof item !== 'boolean';
  const origIndex = content.flatMap((item, i) => (isPane(item) ? [i] : []));
  const items = origIndex.map(i => content[i]);
  const origKey = origIndex.join(' ');
  const count = items.length;
  const minKey = (minWidths ?? []).map(String).join(' ');
  // A repeated key falls back to the position, so siblings stay unique.
  const keyCounts = new Map<string, number>();
  items.forEach(item => {
    if (isValidElement(item) && item.key != null) {
      keyCounts.set(String(item.key), (keyCounts.get(String(item.key)) ?? 0) + 1);
    }
  });
  const paneKey = (item: unknown, i: number) =>
    isValidElement(item) && item.key != null && keyCounts.get(String(item.key)) === 1
      ? `k:${item.key}`
      : `o:${origIndex[i]}`;
  const paneKeys = items.map(paneKey).join(' ');

  // Sizes from the props go into the markup, so a server render is laid out
  // before the effects run; remembered sizes replace them on the client.
  const shownSizesKey = origIndex.map(i => String(sizes?.[i])).join(' ');
  const initial = useMemo(
    () => initialSizes(count, origIndex.map(i => sizes?.[i])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [count, shownSizesKey, origKey],
  );

  // A layout is named by its panes' kinds (`px pct pct`), not their keys, so
  // a pane keyed by an id (one chat, then another) keeps the same saved split.
  const layoutKey = initial.map(s => s.kind).join(' ');
  // A column keeps its own saved splits: px there are heights.
  const storeKey = rememberKey ? `${vertical ? 'v' : 'h'}:${rememberKey}` : undefined;

  /** The sizes the person chose (or the props gave); drawn sizes are these fitted to the mins. */
  const chosenRef = useRef<Size[]>(initial);
  /** The px each pane was last drawn at. */
  const drawnRef = useRef<number[]>([]);
  const minWidthsRef = useRef(minWidths);
  const minKeyRef = useRef(minKey);
  minKeyRef.current = minKey;
  const origIndexRef = useRef(origIndex);
  origIndexRef.current = origIndex;
  minWidthsRef.current = minWidths;

  // The content box: flex panes share no padding.
  const totalPx = () => {
    const root = rootRef.current;
    if (!root) return 0;
    const cs = typeof getComputedStyle === 'function' ? getComputedStyle(root) : null;
    const pad = (a: string, b: string) =>
      (parseFloat(cs?.getPropertyValue(a) ?? '') || 0) +
      (parseFloat(cs?.getPropertyValue(b) ?? '') || 0);
    return vertical
      ? root.clientHeight - pad('padding-top', 'padding-bottom')
      : root.clientWidth - pad('padding-left', 'padding-right');
  };

  const minsPx = (total: number) =>
    Array.from({ length: count }, (_, i) =>
      minToPx(minWidthsRef.current?.[origIndexRef.current[i]], total),
    );

  // Only auto panes are measured: the others' sizes are known.
  const autoPx = () =>
    panesRef.current.map((el, i) => {
      if (!el || chosenRef.current[i]?.kind !== 'auto') return 0;
      // Layout size, not the transformed one.
      return vertical ? el.offsetHeight : el.offsetWidth;
    });

  /** The pair's mins, scaled down like the layout does when they do not fit. */
  const pairMins = (index: number, combined: number, total: number) => {
    const mins = minsPx(total);
    const a = mins[index] ?? 0;
    const b = mins[index + 1] ?? 0;
    const scale = a + b > combined && a + b > 0 ? combined / (a + b) : 1;
    return [a * scale, b * scale];
  };

  /** Each handle reports where it sits in its pair, and the pair's limits, in %. */
  const syncHandles = (total: number) => {
    // Not laid out yet (hidden): keep the values from the markup.
    if (total <= 0) return;
    const drawn = drawnRef.current;
    handlesRef.current.forEach((el, i) => {
      if (!el || el.hasAttribute('aria-disabled')) return;
      const combined = (drawn[i] ?? 0) + (drawn[i + 1] ?? 0);
      if (combined <= 0) {
        el.setAttribute('aria-valuenow', '0');
        el.setAttribute('aria-valuemin', '0');
        el.setAttribute('aria-valuemax', '0');
        return;
      }
      const [minLeft, minRight] = pairMins(i, combined, total);
      const pct = (n: number) => String(Math.round((n / combined) * 100));
      el.setAttribute('aria-valuenow', pct(drawn[i] ?? 0));
      el.setAttribute('aria-valuemin', pct(minLeft));
      el.setAttribute('aria-valuemax', pct(combined - minRight));
    });
  };

  /** Draws the chosen sizes, fitted to the container and the mins. */
  const draw = (total = totalPx()) => {
    const chosen = chosenRef.current;
    const drawn = layoutPx(chosen, total, autoPx(), minsPx(total));
    drawnRef.current = drawn;
    panesRef.current.forEach((el, i) => {
      const size = chosen[i];
      if (!el || !size) return;
      el.style.removeProperty('--resizer-size');
      el.style.removeProperty('--resizer-grow');
      // Before the container has a size the chosen values are drawn as given.
      const vars = paneVars(
        size.kind === 'pct' && total > 0
          ? { kind: 'pct', value: drawn[i] }
          : size,
        total > 0 ? drawn[i] : undefined,
      ) as Record<string, string>;
      Object.entries(vars).forEach(([k, v]) => el.style.setProperty(k, v));
    });
    syncHandles(total);
  };

  // New sizes from the props, a new key or pane count: start over from them.
  // The saved split is read when the layout changes (with rememberKey: the
  // panes' kinds; without: their count); new `sizes` for the same layout
  // apply as given.
  const loadedRef = useRef<{
    key: string;
    storeKey: string | undefined;
    vertical: boolean;
    sizes: ResizerProps['sizes'];
    origIndex: number[];
  } | null>(null);
  /** The px the person gave each px pane, by its index in `content`; kept while panes come and go. */
  const pxByOrigRef = useRef(new Map<number, number>());
  useIsomorphicLayoutEffect(() => {
    // A drag of the old layout would save it under the new one.
    stopDragRef.current?.();
    panesRef.current.length = count;
    handlesRef.current.length = Math.max(count - 1, 0);
    // Without a saved split, a swapped pane keeps the split by position.
    const loadKey = storeKey ? `${storeKey}:${layoutKey}` : `${vertical ? 'v' : 'h'}::${count}`;
    const last = loadedRef.current;
    // First load (or a new key): the kept widths come from storage.
    if (!last || last.storeKey !== storeKey || last.vertical !== vertical) {
      pxByOrigRef.current = loadRememberedPx(storeKey);
    }
    // New `sizes` from the props (by value, for panes shown before and now)
    // start over from them; a pane appearing or a hidden pane's entry is no change.
    const changedPanes = last
      ? origIndex.filter(
          i => last.origIndex.includes(i) && String(last.sizes?.[i]) !== String(sizes?.[i]),
        )
      : [];
    const sizesChanged = changedPanes.length > 0;
    changedPanes.forEach(i => pxByOrigRef.current.delete(i));
    // A px pane that stays (a widened sidebar) keeps the person's width
    // when another pane is shown, hidden or swapped.
    const withKeptPx = (sizes: Size[]) =>
      sizes.map((size, i): Size => {
        const kept = pxByOrigRef.current.get(origIndex[i]);
        return size.kind === 'px' && kept !== undefined ? { kind: 'px', value: kept } : size;
      });
    if (last?.key !== loadKey) {
      // The latest width the person gave a px pane wins over a layout's
      // older save, so a sidebar keeps its width as panels open and close.
      const loaded = loadRemembered(storeKey, layoutKey, initial);
      // A saved px width is the person's: kept for later layouts too,
      // unless a newer one is kept already.
      loaded?.forEach((size, i) => {
        if (
          size.kind === 'px' &&
          !changedPanes.includes(origIndex[i]) &&
          !pxByOrigRef.current.has(origIndex[i])
        ) {
          pxByOrigRef.current.set(origIndex[i], size.value);
        }
      });
      chosenRef.current = withKeptPx(loaded ?? initial);
    } else if (sizesChanged) {
      // Same layout, new sizes: they apply as given (and are saved); a px
      // pane whose own size did not change keeps the person's width.
      chosenRef.current = withKeptPx(initial);
    } else if (
      chosenRef.current.length !== initial.length ||
      chosenRef.current.some((size, i) => size.kind !== initial[i].kind)
    ) {
      // Same sizes, other panes shown: px panes keep the person's widths.
      chosenRef.current = withKeptPx(initial);
    }
    // Otherwise (a swap of panes of the same kinds, or StrictMode's second
    // run) the split stays as it is.
    loadedRef.current = { key: loadKey, storeKey, vertical, sizes: sizes?.slice(), origIndex };
    if (sizesChanged) remember();
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial, storeKey, layoutKey, vertical]);

  // New mins or direction, a resized container or auto pane: fit the chosen
  // sizes again, so the person's split comes back when there is room.
  const verticalRef = useRef(vertical);
  useIsomorphicLayoutEffect(() => {
    // A drag measured in the old direction would land on the wrong axis;
    // other changes redraw and the drag carries on.
    if (verticalRef.current !== vertical) stopDragRef.current?.();
    verticalRef.current = vertical;
    draw();
    const root = rootRef.current;
    if (!root || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => draw());
    ro.observe(root);
    chosenRef.current.forEach((s, i) => {
      const el = panesRef.current[i];
      if (s.kind === 'auto' && el) ro.observe(el);
    });
    return () => ro.disconnect();
    // A pane swapped for another (new key) mounts with the props' size: redraw it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minKey, vertical, initial, paneKeys, origKey]);

  // A drag still running when the component unmounts.
  useEffect(() => () => stopDragRef.current?.(), []);

  function remember() {
    if (storeKey) {
      saveRemembered(storeKey, layoutKey, chosenRef.current, pxByOrigRef.current);
    }
  }

  const isFixed = (i: number) => chosenRef.current[i]?.kind === 'auto';
  const handleDisabled = (i: number) =>
    initial[i]?.kind === 'auto' || initial[i + 1]?.kind === 'auto';

  /**
   * Moves the boundary after pane `index` so the pane before it is
   * `nextLeft` px, from the sizes drawn (`start`) and chosen (`from`) when
   * the move began. Returns whether the boundary moved.
   */
  const moveBoundary = (
    index: number,
    nextLeft: number,
    start: number[],
    total = totalPx(),
    from = chosenRef.current,
  ) => {
    const combined = start[index] + start[index + 1];
    if (!(combined > 0)) return false;
    const [minLeft, minRight] = pairMins(index, combined, total);
    const left = clampPair(nextLeft, combined, minLeft, minRight);
    // Nothing to do when the boundary is already drawn there.
    const drawnLeft = drawnRef.current[index] ?? start[index];
    if (left == null || Math.abs(left - drawnLeft) < 0.01) return false;
    chosenRef.current = movePair(
      from,
      index,
      left,
      combined - left,
      start,
      total,
    );
    // The person's px for each px pane, kept across layouts.
    chosenRef.current.forEach((s, i) => {
      if (s.kind === 'px') pxByOrigRef.current.set(origIndexRef.current[i], s.value);
    });
    draw(total);
    return true;
  };

  /** +1, or -1 when a row is laid out right to left. */
  const dirSign = () => {
    const root = rootRef.current;
    if (vertical || !root || typeof getComputedStyle !== 'function') return 1;
    return getComputedStyle(root).direction === 'rtl' ? -1 : 1;
  };

  const onPointerDown =
    (index: number) => (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || isFixed(index) || isFixed(index + 1)) return;
      const root = rootRef.current;
      if (!root) return;

      e.preventDefault();
      stopDragRef.current?.();
      const handle = e.currentTarget;
      const pointerId = e.pointerId;
      handle.setPointerCapture?.(pointerId);

      const sign = dirSign();
      let startPos = vertical ? e.clientY : e.clientX;
      let start = drawnRef.current.slice();
      let startTotal = totalPx();
      // One snapshot per drag: every move works from it, so the result does
      // not depend on how many pointer events arrive.
      let from = chosenRef.current;
      let startMins = minKeyRef.current;

      // Attributes React does not own, so a className change mid-drag keeps them.
      root.setAttribute('data-dragging', '');
      handle.setAttribute('data-active', '');
      beginBodyDrag();

      let changed = false;
      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        const pos = vertical ? ev.clientY : ev.clientX;
        const total = totalPx(); // one measure per move
        // The container or an auto pane resized mid-drag: carry on from what
        // is drawn now, keeping the pointer's offset (overshoot included).
        const autoSum = (d: number[]) =>
          d.reduce((acc, n, i) => acc + (chosenRef.current[i]?.kind === 'auto' ? n : 0), 0);
        if (
          total !== startTotal ||
          minKeyRef.current !== startMins ||
          Math.abs(autoSum(drawnRef.current) - autoSum(start)) > 0.5
        ) {
          const target = start[index] + sign * (pos - startPos);
          draw(total);
          start = drawnRef.current.slice();
          from = chosenRef.current;
          startPos = pos - sign * (target - start[index]);
          startTotal = total;
          startMins = minKeyRef.current;
        }
        if (moveBoundary(index, start[index] + sign * (pos - startPos), start, total, from)) {
          // Truncated text stays cheap while a pane width changes on every move.
          if (!changed) beginPanelDrag();
          changed = true;
        }
      };

      const stop = () => {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        document.removeEventListener('pointercancel', onUp);
        try {
          handle.releasePointerCapture?.(pointerId);
        } catch {
          // Capture already released.
        }
        root.removeAttribute('data-dragging');
        handle.removeAttribute('data-active');
        endBodyDrag();
        if (changed) endPanelDrag();
        stopDragRef.current = null;
        // Saved however the drag ends (pointer up, a new drag, unmount), when it moved something.
        if (changed) remember();
      };

      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId === pointerId) stop();
      };

      stopDragRef.current = stop;
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
      document.addEventListener('pointercancel', onUp);
    };

  const onKeyDown =
    (index: number) => (e: ReactKeyboardEvent<HTMLDivElement>) => {
      if (isFixed(index) || isFixed(index + 1)) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const back = vertical ? 'ArrowUp' : 'ArrowLeft';
      const forward = vertical ? 'ArrowDown' : 'ArrowRight';
      const start = drawnRef.current.slice();
      const sign = dirSign();
      // A share of the pair, the same unit its aria values are in.
      const step =
        ((e.shiftKey ? KEY_STEP_LARGE : KEY_STEP) / 100) *
        ((start[index] ?? 0) + (start[index + 1] ?? 0));
      const left = start[index] ?? 0;

      let next: number;
      if (e.key === back) next = left - sign * step;
      else if (e.key === forward) next = left + sign * step;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = left + (start[index + 1] ?? 0);
      else return;

      e.preventDefault();
      if (moveBoundary(index, next, start)) remember();
    };

  return (
    <div
      ref={rootRef}
      className={cn(S.root, vertical && S.vertical, className)}
      data-slot="resizer"
    >
      {items.map((item, i) => (
        // A pane keyed by its item's key keeps its state when an earlier pane is shown or hidden.
        <Fragment key={paneKey(item, i)}>
          <div
            ref={el => {
              panesRef.current[i] = el;
            }}
            className={S.pane}
            data-slot="resizer-pane"
            data-size={initial[i]?.kind}
            style={paneVars(initial[i])}
          >
            {item}
          </div>
          {i < count - 1 && (
            <div
              ref={el => {
                handlesRef.current[i] = el;
              }}
              className={S.handle}
              data-slot="resizer-handle"
              role="separator"
              tabIndex={handleDisabled(i) ? -1 : 0}
              aria-label={handleLabel}
              aria-orientation={vertical ? 'horizontal' : 'vertical'}
              aria-disabled={handleDisabled(i) || undefined}
              {...initialAria(initial, i)}
              onPointerDown={onPointerDown(i)}
              onKeyDown={onKeyDown(i)}
            />
          )}
        </Fragment>
      ))}
    </div>
  );
}
