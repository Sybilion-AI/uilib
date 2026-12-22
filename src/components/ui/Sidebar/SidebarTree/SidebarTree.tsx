import cn from 'classnames';
import {
  type ReactElement,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';

import { Search } from 'lucide-react';

import { SidebarMenuButton } from '../SidebarMenuButton/SidebarMenuButton';
import { SidebarMenuRow } from '../SidebarMenuRow/SidebarMenuRow';
import {
  SidebarMenuSub,
  SidebarMenuSubItem,
} from '../SidebarMenuSub/SidebarMenuSub';
import S from './SidebarTree.styl';

export type SidebarTreeNode = {
  /** Unique among its siblings. */
  id: string;
  label: string;
  icon?: ReactNode;
  /** The address it opens. A branch with one is a link too: following it
   * also unfolds the branch, and a chevron of its own only folds. */
  href?: string;
  /** A branch: its rows. A branch with none is left out, or, with `href`,
   * has no chevron. */
  children?: SidebarTreeNode[];
  /** A branch: the number shown beside its label (defaults to its rows). */
  count?: number;
  /** A branch: unfolded until the person folds it. */
  defaultExpanded?: boolean;
  /** A leaf, or a branch with `href`: the open item. It is highlighted, never hidden behind
   * "Show N more", and every branch above it stays unfolded. */
  active?: boolean;
  /** A branch: a search button shows on hover; it swaps the label for an
   * input that filters this branch's rows. Esc clears it and brings the
   * label back. */
  isSearchable?: boolean;
  /** A searchable branch: the app runs its search instead of the label
   * match. Called with each query, and with '' when the search ends; the app
   * answers by passing the results as this branch's `children`. Wins over
   * the tree's `onSearch`. */
  onSearch?: (query: string) => void;
};

export type SidebarTreeLinkProps = {
  href: string;
  className?: string;
  title?: string;
  'aria-current'?: 'page';
  onClick?: () => void;
  children: ReactNode;
};

export type SidebarTreeProps = {
  nodes: SidebarTreeNode[];
  /** Rows a branch shows before "Show N more"; 0 shows all. Default 3. */
  limit?: number;
  /** The link a leaf renders (a router's Link); a plain `<a>` by default. */
  renderLink?: (props: SidebarTreeLinkProps) => ReactElement;
  /** A leaf, or a branch with `href`, was followed. */
  onNavigate?: (node: SidebarTreeNode) => void;
  /** Unfold every branch and show every row (a search is on). */
  expandAll?: boolean;
  /** Runs the search of every searchable branch that has no `onSearch` of
   * its own, in place of the label match; see `SidebarTreeNode.onSearch`. */
  onSearch?: (node: SidebarTreeNode, query: string) => void;
  'aria-label'?: string;
  className?: string;
};

const defaultLink = ({ children, ...props }: SidebarTreeLinkProps) => (
  <a {...props}>{children}</a>
);

function holdsActive(node: SidebarTreeNode): boolean {
  return node.active === true || (node.children ?? []).some(holdsActive);
}

/** The rows that are drawn: a branch with no drawable rows is left out,
 * unless it is a page itself. */
function drawn(nodes: SidebarTreeNode[]): SidebarTreeNode[] {
  return nodes.filter(
    n => !n.children || n.href !== undefined || drawn(n.children).length > 0,
  );
}

/** The rows whose label, or a row under them, holds `query` (any case).
 * A branch whose own label matches keeps all its rows. */
export function sidebarTreeFiltered(
  nodes: SidebarTreeNode[],
  query: string,
): SidebarTreeNode[] {
  const q = query.trim().toLowerCase();
  if (!q) return nodes;
  return nodes.flatMap(n => {
    if (n.label.toLowerCase().includes(q)) return [n];
    if (!n.children) return [];
    const children = sidebarTreeFiltered(n.children, q);
    return drawn(children).length > 0 ? [{ ...n, children }] : [];
  });
}

/** The rows a branch shows: the first `limit`, plus any that hold the open item. */
export function sidebarTreeShown(
  allNodes: SidebarTreeNode[],
  limit: number,
  all: boolean,
): { shown: SidebarTreeNode[]; more: number } {
  const nodes = drawn(allNodes);
  if (all || limit <= 0 || nodes.length <= limit) {
    return { shown: nodes, more: 0 };
  }
  const shown = nodes.filter((n, i) => i < limit || holdsActive(n));
  return { shown, more: nodes.length - shown.length };
}

/**
 * A foldable tree for the sidebar, built from SidebarMenuSub rows: a leaf is a
 * link, a branch a fold button with its count (or, with `href`, a link with a
 * chevron of its own). A long branch shows `limit`
 * rows and "Show N more". The open leaf is highlighted and keeps its branches
 * unfolded.
 */
export function SidebarTree({
  nodes,
  limit = 3,
  renderLink = defaultLink,
  onNavigate,
  expandAll = false,
  onSearch,
  className,
  ...rest
}: SidebarTreeProps) {
  return (
    <SidebarMenuSub
      className={cn(S.tree, className)}
      aria-label={rest['aria-label']}
    >
      <Rows
        nodes={nodes}
        limit={limit}
        renderLink={renderLink}
        onNavigate={onNavigate}
        onSearch={onSearch}
        expandAll={expandAll}
      />
    </SidebarMenuSub>
  );
}

type Shared = Required<
  Pick<SidebarTreeProps, 'limit' | 'renderLink' | 'expandAll'>
> &
  Pick<SidebarTreeProps, 'onNavigate' | 'onSearch'>;

function Rows({ nodes, ...props }: Shared & { nodes: SidebarTreeNode[] }) {
  // A branch being searched stays drawn when the app's search leaves it no
  // rows, so its input and "Nothing found" stay on screen.
  const [searchingIds, setSearchingIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const setSearchingId = (id: string, on: boolean) =>
    setSearchingIds(prev => {
      if (prev.has(id) === on) return prev;
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  return (
    <>
      {nodes
        .filter(n => drawn([n]).length > 0 || searchingIds.has(n.id))
        .map(node =>
          node.children ? (
            <Branch
              key={node.id}
              node={node}
              {...props}
              onSearchingChange={on => setSearchingId(node.id, on)}
            />
          ) : (
            <Leaf key={node.id} node={node} {...props} />
          ),
        )}
    </>
  );
}

/** The link of a leaf, or of a branch with `href`. */
function RowLink({
  node,
  addon,
  renderLink,
  onFollow,
}: Pick<Shared, 'renderLink'> & {
  node: SidebarTreeNode;
  addon?: ReactNode;
  onFollow: () => void;
}) {
  const active = node.active === true;
  return (
    <SidebarMenuButton
      asChild
      isActive={active}
      icon={node.icon}
      addon={addon}
      className={S.row}
    >
      {renderLink({
        href: node.href ?? '#',
        title: node.label,
        'aria-current': active ? 'page' : undefined,
        onClick: onFollow,
        children: (
          <span className={cn(S.label, S.branchLabel)}>{node.label}</span>
        ),
      })}
    </SidebarMenuButton>
  );
}

function Leaf({
  node,
  renderLink,
  onNavigate,
}: Shared & { node: SidebarTreeNode }) {
  return (
    <SidebarMenuSubItem>
      <RowLink
        node={node}
        renderLink={renderLink}
        onFollow={() => onNavigate?.(node)}
      />
    </SidebarMenuSubItem>
  );
}

function Branch({
  node,
  onSearchingChange,
  ...props
}: Shared & {
  node: SidebarTreeNode;
  onSearchingChange: (on: boolean) => void;
}) {
  const [folded, setFolded] = useState<boolean | null>(null);
  const [all, setAll] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const head = useRef<HTMLDivElement>(null);
  // "Show N more" unmounts itself: move focus to the first row it revealed.
  const revealed = useRef<{ list: Element; index: number } | null>(null);
  useEffect(() => {
    const r = revealed.current;
    revealed.current = null;
    const row = r?.list.children[r.index];
    row?.querySelector<HTMLElement>('a, button')?.focus();
  }, [all]);
  const allRows = drawn(node.children ?? []);
  const filtering = searching && query.trim() !== '';
  const treeSearch = props.onSearch;
  const search: ((q: string) => void) | undefined =
    node.onSearch ?? (treeSearch ? q => treeSearch(node, q) : undefined);
  // The app's search answers with `children`; otherwise match the labels.
  const rows =
    filtering && !search ? drawn(sidebarTreeFiltered(allRows, query)) : allRows;
  const linked = node.href !== undefined;
  const hasRows = allRows.length > 0 || searching;
  // Open itself, a linked branch still folds; an open row under it does not.
  const locked = (node.children ?? []).some(holdsActive);
  const open =
    props.expandAll ||
    locked ||
    searching ||
    (folded === null ? !!node.defaultExpanded : !folded);
  const count = node.count ?? allRows.length;
  // A search shows every match, unfolded.
  const expandAll = props.expandAll || filtering;
  const { shown, more } = sidebarTreeShown(rows, props.limit, all || expandAll);
  const searchable = node.isSearchable === true && hasRows;
  const stopSearch = (refocus: boolean) => {
    setSearching(false);
    onSearchingChange(false);
    if (query !== '') search?.('');
    setQuery('');
    // A linked branch's link: its chevron goes while it has no rows.
    if (refocus) head.current?.querySelector<HTMLElement>('a, button')?.focus();
  };
  const toggle = () => {
    // Forced open (holds the open row, expandAll, or a search): a click would
    // only store a fold the person never sees, so ignore it.
    if (!locked && !props.expandAll && !searching) setFolded(open);
  };
  const countLabel = <span className={S.count}>{count}</span>;
  return (
    <SidebarMenuSubItem>
      <div
        ref={head}
        className={cn(
          S.head,
          searchable && S.searchable,
          searching && S.searching,
          node.icon != null && S.withIcon,
        )}
      >
        {linked ? (
          <SidebarMenuRow
            isActive={node.active === true}
            isExpanded={open}
            onToggle={hasRows ? toggle : undefined}
            toggleAt="end"
            name={node.label}
          >
            <RowLink
              node={node}
              addon={hasRows ? countLabel : undefined}
              renderLink={props.renderLink}
              onFollow={() => {
                setFolded(false);
                props.onNavigate?.(node);
              }}
            />
          </SidebarMenuRow>
        ) : (
          <SidebarMenuButton
            type="button"
            hasSubItems
            isExpanded={open}
            icon={node.icon}
            className={S.row}
            aria-label={`${node.label}, ${count}`}
            onClick={toggle}
            addon={countLabel}
          >
            <span className={S.branchLabel}>{node.label}</span>
          </SidebarMenuButton>
        )}
        {searchable && searching ? (
          <input
            className={S.search}
            type="text"
            autoFocus
            placeholder={`Search in: ${node.label}`}
            aria-label={`Search in: ${node.label}`}
            value={query}
            onChange={e => {
              setQuery(e.target.value);
              search?.(e.target.value);
            }}
            onKeyDown={e => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                stopSearch(true);
              }
            }}
            onBlur={() => {
              // Left with nothing typed: the label comes back.
              if (query.trim() === '') stopSearch(false);
            }}
          />
        ) : null}
        {searchable && !searching ? (
          <button
            type="button"
            className={S.searchButton}
            aria-label={`Search in: ${node.label}`}
            title={`Search in: ${node.label}`}
            onClick={() => {
              // Stays unfolded once the search ends.
              setFolded(false);
              setSearching(true);
              onSearchingChange(true);
            }}
          >
            <Search size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {open && hasRows ? (
        <SidebarMenuSub>
          <Rows nodes={shown} {...props} expandAll={expandAll} />
          {filtering && rows.length === 0 ? (
            <SidebarMenuSubItem>
              <div className={cn(S.row, S.empty)} role="status">
                Nothing found
              </div>
            </SidebarMenuSubItem>
          ) : null}
          {more > 0 ? (
            <SidebarMenuSubItem>
              <SidebarMenuButton
                type="button"
                className={cn(S.row, S.more)}
                onClick={e => {
                  const list = e.currentTarget.closest('ul');
                  const index = rows.findIndex(r => !shown.includes(r));
                  if (list) revealed.current = { list, index };
                  setAll(true);
                }}
              >
                Show {more} more
              </SidebarMenuButton>
            </SidebarMenuSubItem>
          ) : null}
        </SidebarMenuSub>
      ) : null}
    </SidebarMenuSubItem>
  );
}
