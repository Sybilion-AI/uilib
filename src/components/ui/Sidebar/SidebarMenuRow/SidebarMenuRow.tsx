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
  /** `start` (default): before the content, for the top row of a tree.
   * `end`: where a SidebarMenuButton's own chevron is, so its icon stays in
   * line with the rows next to it. */
  toggleAt?: 'start' | 'end';
  /** What the chevron folds, for its label: "Fold {name}". */
  name?: string;
  /** A trailing control, such as a More menu's trigger: shown on hover or
   * focus and while its menu is open; always on touch. */
  action?: ReactNode;
};

/**
 * A sidebar row that is a page and also holds rows of its own: a chevron that
 * only folds, the row's own link (`SidebarMenuButton asChild`) and an optional
 * action. The rows under it go in a SidebarMenuSub next to it, whose line runs
 * down from the row's first icon.
 */
export function SidebarMenuRow({
  isActive = false,
  isExpanded = false,
  onToggle,
  toggleAt = 'start',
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
      {end ? toggle : null}
      {action != null ? <span className={S.action}>{action}</span> : null}
    </div>
  );
}
