import { useState } from 'react';

import { Button } from '#uilib/components/ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#uilib/components/ui/DropdownMenu';
import { Input } from '#uilib/components/ui/Input';
import { PageContentSection } from '#uilib/components/ui/Page';
import {
  SidebarMenuButton,
  SidebarMenuRow,
  SidebarTree,
  type SidebarTreeNode,
} from '#uilib/components/ui/Sidebar/Sidebar';
import sidebarTreeGuidance from '#uilib/components/ui/Sidebar/SidebarTree/AGENT.md';
import {
  BarChart3,
  Database,
  FileText,
  Lightbulb,
  MoreHorizontal,
  TrendingUp,
} from 'lucide-react';

import { AppPageHeader } from '../components/AppPageHeader/AppPageHeader';
import { DocsGuidance } from '../components/DocsGuidance/DocsGuidance';
import { DocsHeaderActions } from '../docsHeaderActions';

const icon = { size: 16, strokeWidth: 1.5 } as const;

// Invented items of one chat: its reports, datasets, documents and recommendations.
const ITEMS: Record<string, string[]> = {
  reports: ['Wait 2 months'],
  datasets: ['HRC steel index EU', 'Prices paid: steel coil'],
  documents: [
    'Supplier quotes Q1.xlsx',
    'Contract terms 2026.pdf',
    'Freight rates Dec.csv',
    'Mill price list.pdf',
  ],
  recommendations: ['Wait two months before buying coil'],
};
const GROUPS = [
  { id: 'reports', label: 'Reports', icon: BarChart3, open: true },
  { id: 'datasets', label: 'Datasets', icon: Database, open: false },
  { id: 'documents', label: 'Documents', icon: FileText, open: false },
  {
    id: 'recommendations',
    label: 'Recommendations',
    icon: Lightbulb,
    open: false,
  },
];

function nodes(activeId: string, query: string): SidebarTreeNode[] {
  const q = query.trim().toLowerCase();
  return (
    // The icon says the kind once, on the branch; its rows line up with its label.
    GROUPS.map(({ icon: Icon, ...g }) => ({
      id: g.id,
      label: g.label,
      icon: <Icon {...icon} />,
      defaultExpanded: g.open,
      isSearchable: true,
      children: ITEMS[g.id]
        .filter(name => name.toLowerCase().includes(q))
        .map(name => {
          const id = `${g.id}:${name}`;
          return {
            id,
            label: name,
            href: `#${encodeURIComponent(id)}`,
            active: activeId === id,
          };
        }),
      // Documents is a page as well: its row is a link with its own chevron.
      ...(g.id === 'documents'
        ? { href: '#documents', active: activeId === 'documents' }
        : {}),
    }))
  );
}

export default function SidebarTreePage() {
  const [activeId, setActiveId] = useState('chat');
  const [query, setQuery] = useState('');
  const [unfolded, setUnfolded] = useState(true);

  return (
    <>
      <AppPageHeader
        breadcrumbs={[{ label: 'SidebarTree' }]}
        title="SidebarTree"
        subheader="A foldable tree of sidebar rows: kinds with counts, Show N more, the open item highlighted."
        actions={<DocsHeaderActions />}
      />
      <DocsGuidance source={sidebarTreeGuidance} />
      <PageContentSection>
        <div
          style={{
            maxWidth: 320,
            padding: 12,
            background: 'var(--sidebar)',
            color: 'var(--sidebar-foreground)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--p-4)',
          }}
        >
          <div style={{ marginBottom: 'var(--p-2)' }}>
            <Input
              size="sm"
              type="search"
              placeholder="Search items"
              aria-label="Search items"
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
          </div>
          {/* The chat: its own page, with a More menu, and its items under it. */}
          <SidebarMenuRow
            isActive={activeId === 'chat'}
            isExpanded={unfolded}
            onToggle={() => setUnfolded(v => !v)}
            name="Steel price"
            action={
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon
                    aria-label="More for Steel price"
                  >
                    <MoreHorizontal {...icon} />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem>Rename</DropdownMenuItem>
                  <DropdownMenuItem>Archive</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            }
          >
            <SidebarMenuButton
              asChild
              isActive={activeId === 'chat'}
              icon={<TrendingUp {...icon} />}
            >
              <a
                href="#chat"
                aria-current={activeId === 'chat' ? 'page' : undefined}
                onClick={e => {
                  e.preventDefault();
                  setActiveId('chat');
                  setUnfolded(true);
                }}
              >
                <span>Steel price</span>
              </a>
            </SidebarMenuButton>
          </SidebarMenuRow>
          {unfolded ? (
            <SidebarTree
              aria-label="Steel price: items"
              nodes={nodes(activeId, query)}
              expandAll={query.trim() !== ''}
              onNavigate={node => setActiveId(node.id)}
              renderLink={({ children, onClick, ...props }) => (
                <a
                  {...props}
                  onClick={e => {
                    e.preventDefault();
                    onClick?.();
                  }}
                >
                  {children}
                </a>
              )}
            />
          ) : null}
        </div>
      </PageContentSection>
    </>
  );
}
