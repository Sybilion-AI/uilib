import cn from 'classnames';
import type React from 'react';

import { CaretRight, Check, Circle } from '@phosphor-icons/react';
import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';

import S from './DropdownMenu.styl';
import type {
  DropdownMenuCheckboxItemProps,
  DropdownMenuContentProps,
  DropdownMenuGroupProps,
  DropdownMenuItemProps,
  DropdownMenuLabelProps,
  DropdownMenuPortalProps,
  DropdownMenuProps,
  DropdownMenuRadioGroupProps,
  DropdownMenuRadioItemProps,
  DropdownMenuSeparatorProps,
  DropdownMenuShortcutProps,
  DropdownMenuSubContentProps,
  DropdownMenuSubProps,
  DropdownMenuSubTriggerProps,
  DropdownMenuTriggerProps,
} from './DropdownMenu.types';

type RowHandlers = {
  onPointerMove?: React.PointerEventHandler<HTMLDivElement>;
  onFocus?: React.FocusEventHandler<HTMLDivElement>;
  onBlur?: React.FocusEventHandler<HTMLDivElement>;
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
};

// What last drove a menu: a mouse move that focused a row, or a key pressed
// anywhere (the trigger included), as Radix itself tells keyboard use from
// pointer use. Starts as the keyboard, so a row nothing has shown to be the
// mouse's draws its ring.
let lastInput: 'keyboard' | 'pointer' = 'keyboard';

// Keys held for another key or for the system: on their own they say nothing
// about who drives the menu (Alt+Tab to another window, a lock key).
const MODIFIER_KEYS = new Set([
  'Shift',
  'Control',
  'Alt',
  'AltGraph',
  'Meta',
  'OS',
  'Hyper',
  'Super',
  'Fn',
  'FnLock',
  'CapsLock',
  'NumLock',
  'ScrollLock',
  'Symbol',
  'SymbolLock',
  'Process',
  'Dead',
  'Unidentified',
]);

// Keys a row acts on: they move focus from it or act on it, so the row is
// the keyboard's from then on. Shift with a navigation key, a shortcut, and
// the keys above leave the row's mark alone, since the row keeps focus.
const NAV_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);
const ACTION_KEYS = new Set(['Enter', ' ', 'Tab', 'Escape']);

const isRowKey = (e: React.KeyboardEvent) =>
  !(e.metaKey || e.ctrlKey || e.altKey) &&
  (NAV_KEYS.has(e.key)
    ? !e.shiftKey
    : ACTION_KEYS.has(e.key) || e.key.length === 1);

// One capture listener per document, added the first time a row is used.
const listening = new WeakSet<Document>();
function listenForKeys(doc: Document) {
  if (listening.has(doc)) return;
  listening.add(doc);
  doc.addEventListener(
    'keydown',
    e => {
      if (!MODIFIER_KEYS.has(e.key)) {
        lastInput = 'keyboard';
        awayRow = null;
      }
    },
    true,
  );
}

// The row a mouse move is focusing, set only while that move's handlers run:
// Radix's handler calls row.focus() synchronously after ours, and the focus
// event fires inside that call. Cleared in a microtask, so no detached row is
// kept.
let movingOnto: HTMLElement | null = null;

// The row a mouse move asked to focus while the window was in the
// background: its focus event is held back until the window is active again,
// after the move's microtask. Forgotten on the next key.
let awayRow: HTMLElement | null = null;

function markPointerFocus(row: HTMLElement, on: boolean) {
  if (on === 'pointerFocus' in row.dataset) return;
  if (on) row.dataset.pointerFocus = '';
  else delete row.dataset.pointerFocus;
}

/**
 * Marks a row that the mouse focused (`data-pointer-focus`). Radix focuses the
 * row under the mouse, and Chrome can count that as :focus-visible, so the
 * stylesheet draws no ring on such a row; its background marks it. A row is
 * marked when it gets focus and the last thing that drove the menu was a
 * mouse move that focused a row, so a row the keyboard reaches is not, a row
 * the mouse only crossed changes nothing, and the window giving focus back
 * keeps what the row had. A key the row acts on, or the row losing focus,
 * clears its mark. Radix moves focus for a mouse only, so a
 * pen or touch sets nothing. A DOM attribute, not state: no re-render on
 * pointer moves.
 */
function withPointerFocus({
  onPointerMove,
  onFocus,
  onBlur,
  onKeyDown,
}: RowHandlers) {
  return {
    // Runs before Radix's own handler, which focuses the row.
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse') {
        const row = e.currentTarget;
        const native = e.nativeEvent;
        const doc = row.ownerDocument;
        const wasFocused = row.matches(':focus');
        listenForKeys(doc);
        const away = !doc.hasFocus();
        movingOnto = row;
        queueMicrotask(() => {
          if (movingOnto === row) movingOnto = null;
          if (away && !native.defaultPrevented) awayRow = row;
          // Already focused (by a key): no focus event follows, so mark it
          // here, unless a handler said this move is not a pointer focus (a
          // consumer's preventDefault, or Radix's move into a sub-menu).
          if (wasFocused && !native.defaultPrevented && row.matches(':focus')) {
            lastInput = 'pointer';
            markPointerFocus(row, true);
          }
        });
      }
      onPointerMove?.(e);
    },
    onFocus: (e: React.FocusEvent<HTMLDivElement>) => {
      const row = e.currentTarget;
      if (e.target === row) {
        listenForKeys(row.ownerDocument);
        if (movingOnto === row || awayRow === row) lastInput = 'pointer';
        awayRow = null;
        markPointerFocus(row, lastInput === 'pointer');
      }
      onFocus?.(e);
    },
    // The mark means something only on the focused row; a focus coming back
    // with the window works it out again.
    onBlur: (e: React.FocusEvent<HTMLDivElement>) => {
      if (e.target === e.currentTarget)
        markPointerFocus(e.currentTarget, false);
      onBlur?.(e);
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (isRowKey(e)) markPointerFocus(e.currentTarget, false);
      onKeyDown?.(e);
    },
  };
}

function DropdownMenu({ ...props }: DropdownMenuProps) {
  return <DropdownMenuPrimitive.Root data-slot="dropdown-menu" {...props} />;
}

function DropdownMenuPortal({ ...props }: DropdownMenuPortalProps) {
  return (
    <DropdownMenuPrimitive.Portal data-slot="dropdown-menu-portal" {...props} />
  );
}

function DropdownMenuTrigger({ ...props }: DropdownMenuTriggerProps) {
  return (
    <DropdownMenuPrimitive.Trigger
      data-slot="dropdown-menu-trigger"
      {...props}
    />
  );
}

function DropdownMenuContent({
  className,
  sideOffset = 4,
  collisionPadding = 8,
  elevation = 'sm',
  ...props
}: DropdownMenuContentProps) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        data-slot="dropdown-menu-content"
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        className={cn(S.content, S[`elevation-${elevation}`], className)}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  );
}

function DropdownMenuGroup({ ...props }: DropdownMenuGroupProps) {
  return (
    <DropdownMenuPrimitive.Group data-slot="dropdown-menu-group" {...props} />
  );
}

function DropdownMenuItem({
  className,
  inset,
  variant = 'default',
  onPointerMove,
  onFocus,
  onBlur,
  onKeyDown,
  ...props
}: DropdownMenuItemProps) {
  return (
    <DropdownMenuPrimitive.Item
      data-slot="dropdown-menu-item"
      data-inset={inset}
      data-variant={variant}
      className={cn(S.item, className)}
      {...props}
      {...withPointerFocus({
        onPointerMove,
        onFocus,
        onBlur,
        onKeyDown,
      })}
    />
  );
}

function DropdownMenuCheckboxItem({
  className,
  children,
  checked,
  onPointerMove,
  onFocus,
  onBlur,
  onKeyDown,
  ...props
}: DropdownMenuCheckboxItemProps) {
  return (
    <DropdownMenuPrimitive.CheckboxItem
      data-slot="dropdown-menu-checkbox-item"
      className={cn(S.checkboxItem, className)}
      checked={checked}
      {...props}
      {...withPointerFocus({
        onPointerMove,
        onFocus,
        onBlur,
        onKeyDown,
      })}
    >
      <span className={S.indicator}>
        <DropdownMenuPrimitive.ItemIndicator>
          <Check size={16} />
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
      {children}
    </DropdownMenuPrimitive.CheckboxItem>
  );
}

function DropdownMenuRadioGroup({ ...props }: DropdownMenuRadioGroupProps) {
  return (
    <DropdownMenuPrimitive.RadioGroup
      data-slot="dropdown-menu-radio-group"
      {...props}
    />
  );
}

function DropdownMenuRadioItem({
  className,
  children,
  onPointerMove,
  onFocus,
  onBlur,
  onKeyDown,
  ...props
}: DropdownMenuRadioItemProps) {
  return (
    <DropdownMenuPrimitive.RadioItem
      data-slot="dropdown-menu-radio-item"
      className={cn(S.radioItem, className)}
      {...props}
      {...withPointerFocus({
        onPointerMove,
        onFocus,
        onBlur,
        onKeyDown,
      })}
    >
      <span className={S.indicator}>
        <DropdownMenuPrimitive.ItemIndicator>
          <Circle size={8} weight="fill" />
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
      {children}
    </DropdownMenuPrimitive.RadioItem>
  );
}

function DropdownMenuLabel({
  className,
  inset,
  ...props
}: DropdownMenuLabelProps) {
  return (
    <DropdownMenuPrimitive.Label
      data-slot="dropdown-menu-label"
      data-inset={inset}
      className={cn(S.label, className)}
      {...props}
    />
  );
}

function DropdownMenuSeparator({
  className,
  ...props
}: DropdownMenuSeparatorProps) {
  return (
    <DropdownMenuPrimitive.Separator
      data-slot="dropdown-menu-separator"
      className={cn(S.separator, className)}
      {...props}
    />
  );
}

function DropdownMenuShortcut({
  className,
  ...props
}: DropdownMenuShortcutProps) {
  return (
    <span
      data-slot="dropdown-menu-shortcut"
      className={cn(S.shortcut, className)}
      {...props}
    />
  );
}

function DropdownMenuSub({ ...props }: DropdownMenuSubProps) {
  return <DropdownMenuPrimitive.Sub data-slot="dropdown-menu-sub" {...props} />;
}

function DropdownMenuSubTrigger({
  className,
  inset,
  children,
  onPointerMove,
  onFocus,
  onBlur,
  onKeyDown,
  ...props
}: DropdownMenuSubTriggerProps) {
  return (
    <DropdownMenuPrimitive.SubTrigger
      data-slot="dropdown-menu-sub-trigger"
      data-inset={inset}
      className={cn(S.subTrigger, className)}
      {...props}
      {...withPointerFocus({
        onPointerMove,
        onFocus,
        onBlur,
        onKeyDown,
      })}
    >
      {children}
      <CaretRight size={16} className={S.subTriggerIcon} />
    </DropdownMenuPrimitive.SubTrigger>
  );
}

function DropdownMenuSubContent({
  className,
  collisionPadding = 8,
  ...props
}: DropdownMenuSubContentProps) {
  return (
    <DropdownMenuPrimitive.SubContent
      data-slot="dropdown-menu-sub-content"
      collisionPadding={collisionPadding}
      className={cn(S.subContent, className)}
      {...props}
    />
  );
}

export {
  DropdownMenu,
  DropdownMenuPortal,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
};
