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
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
};

// What last drove a menu: a mouse move over a row, or a key the menu acts
// on (pressed anywhere, the trigger included). Starts as the keyboard, so a
// row nothing has shown to be the mouse's draws its ring.
let lastInput: 'keyboard' | 'pointer' = 'keyboard';

// Keys the menu acts on: they open it, move focus or act on the row. Any
// other key (a modifier, a lock key, an IME key, a shortcut, Shift with a
// navigation key, which Radix ignores) leaves the mark alone.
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

const isMenuKey = (e: KeyboardEvent | React.KeyboardEvent) =>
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
      if (isMenuKey(e)) lastInput = 'keyboard';
    },
    true,
  );
}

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
 * mouse move over a row, so a row the keyboard reaches is not, and the window
 * giving focus back keeps what the row had. A key the menu acts on clears the
 * mark of the row it is pressed on. Radix moves focus for a mouse only, so a
 * pen or touch sets nothing. A DOM attribute, not state: no re-render on
 * pointer moves.
 */
function withPointerFocus({ onPointerMove, onFocus, onKeyDown }: RowHandlers) {
  return {
    // Runs before Radix's own handler, which focuses the row.
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse') {
        const row = e.currentTarget;
        const native = e.nativeEvent;
        const wasFocused = row.matches(':focus');
        listenForKeys(row.ownerDocument);
        lastInput = 'pointer';
        // Already focused (by a key): no focus event follows, so mark it
        // once the move's handlers ran, unless one said this move is not a
        // pointer focus (a consumer's preventDefault, or Radix's move into a
        // sub-menu).
        if (wasFocused) {
          queueMicrotask(() => {
            if (!native.defaultPrevented && row.matches(':focus')) {
              markPointerFocus(row, true);
            }
          });
        }
      }
      onPointerMove?.(e);
    },
    onFocus: (e: React.FocusEvent<HTMLDivElement>) => {
      const row = e.currentTarget;
      if (e.target === row) {
        listenForKeys(row.ownerDocument);
        markPointerFocus(row, lastInput === 'pointer');
      }
      onFocus?.(e);
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (isMenuKey(e)) markPointerFocus(e.currentTarget, false);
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
