import cn from 'classnames';
import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';

import {
  clampAll,
  clampPair,
  initialSizes,
  isPxMin,
  isValidSizes,
  minToPct,
  toPct,
} from './Resizer.helpers';
import S from './Resizer.styl';
import type { ResizerProps, SizeValue } from './Resizer.types';

const LS_PREFIX = 'uilib:resizer:';
const KEY_STEP = 1;
const KEY_STEP_LARGE = 10;

// useLayoutEffect warns during a server render; the effect only touches the DOM.
const useIsomorphicLayoutEffect =
  typeof window === 'undefined' ? useEffect : useLayoutEffect;

function readPct(el: HTMLElement, prop: string, fallback: number) {
  const n = parseFloat(el.style.getPropertyValue(prop));
  return Number.isFinite(n) ? n : fallback;
}

function writePct(el: HTMLElement, value: number) {
  const v = toPct(value);
  el.style.setProperty('--width', v);
  el.style.setProperty('--height', v);
}

function loadRemembered(rememberKey: string | undefined, count: number) {
  if (!rememberKey || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${LS_PREFIX}${rememberKey}`);
    const stored: unknown = raw ? JSON.parse(raw) : null;
    return isValidSizes(stored, count) ? stored : null;
  } catch {
    return null;
  }
}

function saveRemembered(rememberKey: string, sizes: number[]) {
  try {
    window.localStorage.setItem(
      `${LS_PREFIX}${rememberKey}`,
      JSON.stringify(sizes.map(n => Number(n.toFixed(4)))),
    );
  } catch {
    // Storage full or blocked: sizes still apply for this page view.
  }
}

function minsToPct(
  minWidths: SizeValue[] | undefined,
  count: number,
  totalPx: number,
) {
  return Array.from({ length: count }, (_, i) =>
    minToPct(minWidths?.[i], totalPx),
  );
}

function applySizes(
  panes: (HTMLDivElement | null)[],
  values: number[],
  mins: number[],
) {
  const next = clampAll(values, mins);
  panes.forEach((el, i) => {
    if (el) writePct(el, next[i]);
  });
  return next;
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
  const count = content.length;
  const equal = count ? 100 / count : 0;
  const prop = vertical ? '--height' : '--width';
  const sizesKey = sizes?.join(' ') ?? '';
  const minKey = minWidths?.map(String).join(' ') ?? '';

  // Sizes from the props go into the markup, so a server render is laid out
  // before the effects run; remembered sizes replace them on the client.
  const initial = useMemo(
    () => initialSizes(count, sizes),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [count, sizesKey],
  );

  const totalPx = () => {
    const root = rootRef.current;
    if (!root) return 0;
    return vertical ? root.clientHeight : root.clientWidth;
  };

  const currentSizes = () =>
    panesRef.current.map(el => (el ? readPct(el, prop, equal) : equal));

  // Each handle reports the size of the pane before it.
  const syncHandles = () => {
    handlesRef.current.forEach((el, i) => {
      const pane = panesRef.current[i];
      if (el && pane) {
        el.setAttribute(
          'aria-valuenow',
          String(Math.round(readPct(pane, prop, equal))),
        );
      }
    });
  };

  useIsomorphicLayoutEffect(() => {
    panesRef.current.length = count;
    handlesRef.current.length = Math.max(count - 1, 0);
    applySizes(
      panesRef.current,
      loadRemembered(rememberKey, count) ?? initial,
      minsToPct(minWidths, count, totalPx()),
    );
    syncHandles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, initial, rememberKey, minKey, vertical]);

  // Pixel mins change in % whenever the container does.
  useIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !minWidths?.some(isPxMin) || typeof ResizeObserver === 'undefined') {
      return;
    }
    const ro = new ResizeObserver(() => {
      applySizes(
        panesRef.current,
        currentSizes(),
        minsToPct(minWidths, count, totalPx()),
      );
      syncHandles();
    });
    ro.observe(root);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, minKey, vertical]);

  // A drag still running when the component unmounts.
  useEffect(() => () => stopDragRef.current?.(), []);

  const remember = () => {
    if (rememberKey) saveRemembered(rememberKey, currentSizes());
  };

  /** Moves the boundary after pane `index` to `nextLeft` (%), within both panes' mins. */
  const moveBoundary = (
    index: number,
    nextLeft: number,
    startLeft: number,
    combined: number,
  ) => {
    const left = panesRef.current[index];
    const right = panesRef.current[index + 1];
    if (!left || !right) return;
    const total = totalPx();
    const minLeft = minToPct(minWidths?.[index], total);
    const minRight = minToPct(minWidths?.[index + 1], total);
    const clamped = clampPair(nextLeft, combined, minLeft, minRight) ?? startLeft;
    writePct(left, clamped);
    writePct(right, combined - clamped);
    syncHandles();
  };

  const onPointerDown = (index: number) => (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const left = panesRef.current[index];
    const right = panesRef.current[index + 1];
    const root = rootRef.current;
    if (!left || !right || !root) return;

    e.preventDefault();
    stopDragRef.current?.();
    const handle = e.currentTarget;
    const pointerId = e.pointerId;
    handle.setPointerCapture?.(pointerId);

    const startPos = vertical ? e.clientY : e.clientX;
    const total = totalPx();
    const startLeft = readPct(left, prop, equal);
    const combined = startLeft + readPct(right, prop, equal);

    root.classList.add(S.dragging);
    handle.setAttribute('data-active', '');
    document.body.style.userSelect = 'none';

    const onMove = (ev: PointerEvent) => {
      if (total <= 0) return;
      const pos = vertical ? ev.clientY : ev.clientX;
      const delta = ((pos - startPos) / total) * 100;
      moveBoundary(index, startLeft + delta, startLeft, combined);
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
      root.classList.remove(S.dragging);
      handle.removeAttribute('data-active');
      document.body.style.removeProperty('user-select');
      stopDragRef.current = null;
    };

    const onUp = () => {
      stop();
      remember();
    };

    stopDragRef.current = stop;
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
  };

  const onKeyDown = (index: number) => (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const left = panesRef.current[index];
    const right = panesRef.current[index + 1];
    if (!left || !right) return;
    const back = vertical ? 'ArrowUp' : 'ArrowLeft';
    const forward = vertical ? 'ArrowDown' : 'ArrowRight';
    const startLeft = readPct(left, prop, equal);
    const combined = startLeft + readPct(right, prop, equal);
    const step = e.shiftKey ? KEY_STEP_LARGE : KEY_STEP;

    let next: number;
    if (e.key === back) next = startLeft - step;
    else if (e.key === forward) next = startLeft + step;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = combined;
    else return;

    e.preventDefault();
    moveBoundary(index, next, startLeft, combined);
    remember();
  };

  return (
    <div
      ref={rootRef}
      className={cn(S.root, vertical && S.vertical, className)}
      data-slot="resizer"
    >
      {content.map((item, i) => (
        <Fragment key={i}>
          <div
            ref={el => {
              panesRef.current[i] = el;
            }}
            className={S.pane}
            data-slot="resizer-pane"
            style={
              {
                '--width': toPct(initial[i]),
                '--height': toPct(initial[i]),
              } as CSSProperties
            }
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
              tabIndex={0}
              aria-label={handleLabel}
              aria-orientation={vertical ? 'horizontal' : 'vertical'}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(initial[i])}
              onPointerDown={onPointerDown(i)}
              onKeyDown={onKeyDown(i)}
            />
          )}
        </Fragment>
      ))}
    </div>
  );
}
