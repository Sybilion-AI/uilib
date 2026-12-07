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

// The row a mouse move is focusing, set only while that move's handlers run:
// Radix's handler calls row.focus() synchronously after ours, and the focus
// event fires inside that call. Cleared in a microtask, so a focus that comes
// later (a key, a click elsewhere) never sees it, and no detached row is kept.
let focusingRow: HTMLElement | null = null;

// The marked row the window took focus from, so its focus coming back with
// the window keeps the mark. Any other focus forgets it.
let windowBlurredRow: HTMLElement | null = null;

// Keys the menu acts on: they move focus or act on the row, so the row is
// the keyboard's from then on. Any other key (a modifier, a lock key, an IME
// key) leaves the mark alone.
const MENU_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Enter',
  ' ',
  'Tab',
  'Escape',
]);

const isMenuKey = (e: React.KeyboardEvent) =>
  !(e.metaKey || e.ctrlKey || e.altKey) &&
  (MENU_KEYS.has(e.key) || e.key.length === 1);

function markPointerFocus(row: HTMLElement, on: boolean) {
  if (on === 'pointerFocus' in row.dataset) return;
  if (on) row.dataset.pointerFocus = '';
  else delete row.dataset.pointerFocus;
}

/**
 * Marks a row that the mouse focused (`data-pointer-focus`). Radix focuses the
 * row under the mouse, and Chrome can count that as :focus-visible, so the
 * stylesheet draws no ring on such a row; its background marks it. Only a
 * focus that a mouse move itself caused sets the mark, so a row the mouse
 * only crossed, or one the keyboard reaches, has none. The mark goes when the
 * row blurs or a key the menu acts on is pressed on it. Radix
 * moves focus for a mouse only, so a pen or touch sets nothing. A DOM
 * attribute, not state: no re-render on pointer moves.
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
        const wasFocused = row.matches(':focus');
        focusingRow = row;
        queueMicrotask(() => {
          if (focusingRow === row) focusingRow = null;
          // Already focused (by a key): no focus event follows, so mark it
          // here, unless a handler said this move is not a pointer focus
          // (a consumer's preventDefault, or Radix's move into a sub-menu).
          if (wasFocused && !native.defaultPrevented && row.matches(':focus')) {
            markPointerFocus(row, true);
          }
        });
      }
      onPointerMove?.(e);
    },
    onFocus: (e: React.FocusEvent<HTMLDivElement>) => {
      const row = e.currentTarget;
      if (e.target === row) {
        // Marked when the mouse caused this focus, or when it is the window
        // giving a marked row its focus back; any other focus (a key's) is
        // the keyboard's.
        const back = windowBlurredRow === row;
        windowBlurredRow = null;
        if (focusingRow === row) markPointerFocus(row, true);
        else if (!back) markPointerFocus(row, false);
      }
      onFocus?.(e);
    },
    onBlur: (e: React.FocusEvent<HTMLDivElement>) => {
      const row = e.currentTarget;
      if (e.target === row) {
        // The window losing focus blurs the row too; remember it so the
        // window's focus coming back keeps the mark.
        if (row.ownerDocument.hasFocus()) markPointerFocus(row, false);
        else if ('pointerFocus' in row.dataset) windowBlurredRow = row;
      }
      onBlur?.(e);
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
