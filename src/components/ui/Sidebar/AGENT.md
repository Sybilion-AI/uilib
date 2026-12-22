Sidebar provides the primitives for building application navigation rails: SidebarGroup, SidebarMenu, SidebarMenuItem, and SidebarMenuButton. Compose them to create grouped menus with active-state styling.

## When to use

- To build the primary navigation of an application shell.
- When menu items need consistent hover, focus, and active styling on a sidebar surface.

## When not to use

- For in-page navigation such as tabs or table of contents; use PageTabs or links.
- For contextual action menus; use DropdownMenu.

## Do

- Leave row heights and indents alone: every row is at least 32px, 1px apart, and each SidebarMenuSub level moves in by one 24px step (a 16px icon and its gap). For taller rows (a phone), set `--sidebar-row-height` on the list; the line's corner follows it.
- Mark the current route's item with isActive so users can orient themselves.
