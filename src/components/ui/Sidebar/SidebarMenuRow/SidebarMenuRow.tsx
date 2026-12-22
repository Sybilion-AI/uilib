import cn from 'classnames';
import type { ComponentProps, ReactNode } from 'react';

import { ChevronRight } from 'lucide-react';

import S from './SidebarMenuRow.styl';

export type SidebarMenuRowProps = ComponentProps<'div'> & {
  /** The row's page is the one shown. */
  isActive?: boolean;
  /** The rows under it show (the chevron points down). */
  isExpanded?: boolean;
  /** The chevron was pressed. Without it the row has no chevron, and its
   * content keeps its place in line with the rows that have one. */
  onToggle?: () => void;
  /** `end` (default): after the content, where a SidebarMenuButton's own
   * chevron is, so every row of a tree, its top row too, folds from the right.
   * `start`: before the content. */
  toggleAt?: 'start' | 'end';
  /** What the chevron folds, for its label: "Fold {name}". */
  name?: string;
  /** A trailing control, such as a More menu's trigger: shown on hover or
   * focus and while its menu is open; always on touch. With the chevron at
   * the end, it sits just before the chevron. */
  action?: ReactNode;
};

/**
 * A sidebar row that is a page and also holds rows of its own: the row's own
 * link (`SidebarMenuButton asChild`), a chevron after it that only folds, and
 * an optional action. The rows under it go in a SidebarMenuSub next to it, whose line runs
 * down from the row's first icon.
 */
export function SidebarMenuRow({
  isActive = false,
  isExpanded = false,
  onToggle,
  toggleAt = 'end',
  name,
  action,
  className,
  children,
  ...props
}: SidebarMenuRowProps) {
  const verb = isExpanded ? 'Fold' : 'Unfold';
  const end = toggleAt === 'end';
  const toggle = onToggle ? (
    <button
      type="button"
      className={cn(S.toggle, isExpanded && S.expanded)}
      aria-expanded={isExpanded}
      aria-label={name ? `${verb} ${name}` : verb}
      title={verb}
      onClick={onToggle}
    >
      <ChevronRight size={16} strokeWidth={end ? 2 : 1.5} aria-hidden="true" />
    </button>
  ) : end ? null : (
    <span className={S.noToggle} aria-hidden="true" />
  );
  return (
    <div
      data-slot="sidebar-menu-row"
      data-active={isActive}
      className={cn(
        S.row,
        end && onToggle && S.end,
        !end && S.start,
        className,
      )}
      {...props}
    >
      {end ? null : toggle}
      {children}
      {/* At the end, the chevron stays last, in line with the chevrons of the
          rows under it; the action shows before it. */}
      {action != null ? <span className={S.action}>{action}</span> : null}
      {end ? toggle : null}
    </div>
  );
}
