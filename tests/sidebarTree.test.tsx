import { useState } from 'react';

import {
  SidebarTree,
  type SidebarTreeNode,
  sidebarTreeFiltered,
  sidebarTreeShown,
} from '#uilib/components/ui/Sidebar/Sidebar';
import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';

// SidebarMenuButton cuts its label with a ResizeObserver; jsdom has none.
class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  Object.assign(globalThis, { ResizeObserver: ResizeObserverMock });
});

const leaf = (id: string, active = false): SidebarTreeNode => ({
  id,
  label: id,
  href: `/x/${id}`,
  active,
});

function tree(activeId: string | null = null): SidebarTreeNode[] {
  return [
    leaf('Chat', activeId === 'Chat'),
    {
      id: 'reports',
      label: 'Reports',
      defaultExpanded: true,
      children: [leaf('Report A', activeId === 'Report A')],
    },
    {
      id: 'documents',
      label: 'Documents',
      children: ['Doc 1', 'Doc 2', 'Doc 3', 'Doc 4', 'Doc 5'].map(id =>
        leaf(id, activeId === id),
      ),
    },
    { id: 'datasets', label: 'Datasets', children: [] },
  ];
}

const branch = (label: string) =>
  screen.getByRole('button', { name: new RegExp(`^${label},`) });

describe('SidebarTree', () => {
  it('draws leaves as links and branches with their counts', () => {
    render(<SidebarTree nodes={tree()} aria-label="Chat and items" />);
    expect(screen.getByRole('link', { name: 'Chat' })).toHaveAttribute(
      'href',
      '/x/Chat',
    );
    expect(branch('Reports')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Report A' })).toBeInTheDocument();
    expect(branch('Documents')).toHaveAccessibleName('Documents, 5');
    expect(branch('Documents')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Datasets')).not.toBeInTheDocument();
  });

  it('folds and unfolds a branch, then shows more', () => {
    render(<SidebarTree nodes={tree()} />);
    fireEvent.click(branch('Documents'));
    expect(screen.getAllByRole('link', { name: /^Doc/ })).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Show 2 more' }));
    expect(screen.getAllByRole('link', { name: /^Doc/ })).toHaveLength(5);
    expect(screen.getByRole('link', { name: 'Doc 4' })).toHaveFocus();
    fireEvent.click(branch('Reports'));
    expect(
      screen.queryByRole('link', { name: 'Report A' }),
    ).not.toBeInTheDocument();
  });

  it('highlights the open leaf and keeps its branch unfolded', () => {
    const { rerender } = render(<SidebarTree nodes={tree('Doc 5')} />);
    const open = screen.getByRole('link', { name: 'Doc 5' });
    expect(open).toHaveAttribute('aria-current', 'page');
    expect(open).toHaveAttribute('data-active', 'true');
    expect(branch('Documents')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('link', { name: /^Doc/ })).toHaveLength(4);
    fireEvent.click(branch('Documents'));
    expect(branch('Documents')).toHaveAttribute('aria-expanded', 'true');
    // Reports unfolds by default: a click while it holds the open row must
    // not store a hidden fold that shows once the open row moves away.
    rerender(<SidebarTree nodes={tree('Report A')} />);
    fireEvent.click(branch('Reports'));
    rerender(<SidebarTree nodes={tree()} />);
    expect(branch('Reports')).toHaveAttribute('aria-expanded', 'true');
  });

  it('focuses the first revealed row when the open row is past the limit', () => {
    render(<SidebarTree nodes={tree('Doc 5')} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show 1 more' }));
    expect(screen.getByRole('link', { name: 'Doc 4' })).toHaveFocus();
  });

  it('leaves empty sub-branches out of counts and Show more', () => {
    const empty = (id: string) => ({ id, label: id, children: [] });
    render(
      <SidebarTree
        nodes={[
          {
            id: 'g',
            label: 'Group',
            defaultExpanded: true,
            children: [empty('e1'), leaf('A'), empty('e2'), leaf('B')],
          },
          { id: 'h', label: 'Hollow', children: [empty('e3')] },
        ]}
      />,
    );
    expect(branch('Group')).toHaveAccessibleName('Group, 2');
    expect(screen.queryByRole('button', { name: /Show/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Hollow/ })).toBeNull();
  });

  it('expandAll unfolds every branch with every row', () => {
    render(<SidebarTree nodes={tree()} expandAll />);
    expect(screen.getAllByRole('link', { name: /^Doc/ })).toHaveLength(5);
  });

  it('renders links through renderLink and reports a followed leaf', () => {
    const followed: string[] = [];
    render(
      <SidebarTree
        nodes={tree()}
        onNavigate={n => followed.push(n.id)}
        renderLink={({ children, ...props }) => (
          <a data-router="" {...props}>
            {children}
          </a>
        )}
      />,
    );
    const chat = screen.getByRole('link', { name: 'Chat' });
    expect(chat).toHaveAttribute('data-router', '');
    fireEvent.click(chat);
    expect(followed).toEqual(['Chat']);
  });

  it('searches a searchable branch in place of its label, Esc ends it', () => {
    const nodes = tree();
    nodes[2] = { ...nodes[2], isSearchable: true };
    render(<SidebarTree nodes={nodes} />);
    expect(
      screen.queryByRole('button', { name: 'Search in: Reports' }),
    ).toBeNull();
    fireEvent.click(
      screen.getByRole('button', { name: 'Search in: Documents' }),
    );
    const input = screen.getByPlaceholderText('Search in: Documents');
    expect(input).toHaveFocus();
    expect(branch('Documents')).toHaveAttribute('aria-expanded', 'true');
    fireEvent.change(input, { target: { value: 'doc 4' } });
    expect(
      screen.getAllByRole('link', { name: /^Doc/ }).map(a => a.textContent),
    ).toEqual(['Doc 4']);
    fireEvent.change(input, { target: { value: 'zzz' } });
    expect(screen.queryAllByRole('link', { name: /^Doc/ })).toHaveLength(0);
    expect(screen.getByRole('status')).toHaveTextContent('Nothing found');
    fireEvent.change(input, { target: { value: 'doc' } });
    expect(screen.queryByText('Nothing found')).toBeNull();
    // Every match shows, with no "Show N more".
    expect(screen.getAllByRole('link', { name: /^Doc/ })).toHaveLength(5);
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByPlaceholderText('Search in: Documents')).toBeNull();
    expect(branch('Documents')).toHaveFocus();
    expect(screen.getAllByRole('link', { name: /^Doc/ })).toHaveLength(3);
  });

  it("runs the app's search: the item's own handler, else the tree's", () => {
    const calls: string[] = [];
    function App() {
      const [docs, setDocs] = useState(tree()[2].children ?? []);
      const nodes = tree();
      nodes[1] = {
        ...nodes[1],
        isSearchable: true,
        onSearch: q => calls.push(`own:${q}`),
      };
      nodes[2] = { ...nodes[2], isSearchable: true, children: docs };
      return (
        <SidebarTree
          nodes={nodes}
          onSearch={(node, q) => {
            calls.push(`${node.id}:${q}`);
            setDocs(q === '' ? (tree()[2].children ?? []) : []);
          }}
        />
      );
    }
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Search in: Reports' }));
    fireEvent.change(screen.getByPlaceholderText('Search in: Reports'), {
      target: { value: 'a' },
    });
    // The app's handler runs instead of the label match.
    expect(screen.getByRole('link', { name: 'Report A' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByPlaceholderText('Search in: Reports'), {
      key: 'Escape',
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Search in: Documents' }),
    );
    const input = screen.getByPlaceholderText('Search in: Documents');
    fireEvent.change(input, { target: { value: 'x' } });
    // No results: the branch stays, with one muted row.
    expect(screen.getByRole('status')).toHaveTextContent('Nothing found');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(calls).toEqual(['own:a', 'own:', 'documents:x', 'documents:']);
    expect(screen.getAllByRole('link', { name: /^Doc/ })).toHaveLength(3);
  });

  it('sidebarTreeFiltered keeps branches that hold a match', () => {
    const rows: SidebarTreeNode[] = [
      leaf('Alpha'),
      { id: 'g', label: 'Group', children: [leaf('Beta'), leaf('Gamma')] },
    ];
    expect(sidebarTreeFiltered(rows, 'BET')).toEqual([
      { id: 'g', label: 'Group', children: [leaf('Beta')] },
    ]);
    expect(sidebarTreeFiltered(rows, 'group')).toEqual([rows[1]]);
    expect(sidebarTreeFiltered(rows, '  ')).toBe(rows);
  });

  it('sidebarTreeShown keeps rows that hold the open item', () => {
    const rows = ['a', 'b', 'c', 'd', 'e'].map(id => leaf(id, id === 'e'));
    const { shown, more } = sidebarTreeShown(rows, 3, false);
    expect(shown.map(r => r.id)).toEqual(['a', 'b', 'c', 'e']);
    expect(more).toBe(1);
    expect(sidebarTreeShown(rows, 0, false).more).toBe(0);
  });

  describe('a branch with href', () => {
    const linked = (
      children: SidebarTreeNode[],
      active = false,
    ): SidebarTreeNode => ({
      id: 'plan',
      label: 'Resin plan',
      href: '/x/plan',
      active,
      children,
    });

    it('opens its page and unfolds; its chevron only folds', () => {
      const onNavigate = jest.fn();
      render(
        <SidebarTree
          nodes={[linked([leaf('Report A')])]}
          onNavigate={onNavigate}
        />,
      );
      const link = screen.getByRole('link', { name: /^Resin plan/ });
      expect(link).toHaveAttribute('href', '/x/plan');
      expect(screen.queryByText('Report A')).not.toBeInTheDocument();
      fireEvent.click(link);
      expect(onNavigate).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'plan' }),
      );
      expect(screen.getByText('Report A')).toBeInTheDocument();
      fireEvent.click(link);
      expect(screen.getByText('Report A')).toBeInTheDocument();
      onNavigate.mockClear();
      fireEvent.click(screen.getByRole('button', { name: 'Fold Resin plan' }));
      expect(screen.queryByText('Report A')).not.toBeInTheDocument();
      expect(onNavigate).not.toHaveBeenCalled();
    });

    it('folds while it is the open item, not while a row under it is', () => {
      const { rerender } = render(
        <SidebarTree nodes={[linked([leaf('Report A')], true)]} />,
      );
      expect(screen.getByRole('link', { name: /^Resin plan/ })).toHaveAttribute(
        'aria-current',
        'page',
      );
      fireEvent.click(
        screen.getByRole('button', { name: 'Unfold Resin plan' }),
      );
      fireEvent.click(screen.getByRole('button', { name: 'Fold Resin plan' }));
      expect(screen.queryByText('Report A')).not.toBeInTheDocument();
      rerender(<SidebarTree nodes={[linked([leaf('Report A', true)])]} />);
      fireEvent.click(screen.getByRole('button', { name: 'Fold Resin plan' }));
      expect(screen.getByText('Report A')).toBeInTheDocument();
    });

    it('stays, with no chevron, when it has no rows', () => {
      render(<SidebarTree nodes={[linked([])]} />);
      expect(
        screen.getByRole('link', { name: 'Resin plan' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });
  });
});
