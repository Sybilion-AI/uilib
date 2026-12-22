SidebarTree is a foldable tree of sidebar rows: a leaf is a link, a branch is a fold button with its label, an icon and a count. A long branch shows a few rows and "Show N more". The open leaf (`active`) is highlighted, never hidden behind "Show N more", and keeps every branch above it unfolded.

## When to use

- Under a sidebar item that holds its own items, such as a chat with its reports, datasets, documents and recommendations.
- When the items fall into a few kinds that are worth folding apart, each with a count.

## When not to use

- For a flat list with no kinds; render `SidebarMenuItem` rows instead.
- For grouped datasets with their own grouping keys; use `SidebarDatasetsItemsGrouped`.
- Inside page content; it is drawn for the sidebar's surface.

## Do

- Pass the router's link through `renderLink` so leaves navigate without a reload.
- Mark the open item with `active`, so it shows and its branches stay unfolded.
- Give the branch the icon and leave its leaves without one, so their labels line up under the branch's label.
- Set `expandAll` while a search is on, so every match shows.
- Set `isSearchable` on a branch with many rows: a search button shows on hover in place of its count; it swaps the label for an input ("Search in: {label}") that filters that branch's rows (no match shows one muted "Nothing found" row). Esc clears it and brings the label back.
- To run the search yourself (a server, a wider match), pass `onSearch(node, query)` on the tree, or `onSearch(query)` on one branch (it wins), and answer with that branch's `children`. Each keystroke calls it; the end of a search calls it with `''`. Debounce in the app if it fetches.
- Give a branch `href` when it is a page as well as a parent (a chat with its files): following it opens the page and unfolds it, and its chevron only folds. With no rows it stays, without a chevron.
- For a parent row that needs more than a label (a More menu, a rename box, a status line), use `SidebarMenuRow` and put a `SidebarTree` of its rows under it.
- Leave a branch with no rows out, or pass it with `children: []` (it is not drawn).

## Host provides

- `nodes`: `{ id, label, icon?, href?, children?, count?, defaultExpanded?, active?, isSearchable?, onSearch? }[]`
- Optional `limit` (default 3; 0 shows all), `renderLink`, `onNavigate`, `expandAll`, `onSearch`, `aria-label`

## Empty/loading

- No nodes draws an empty list; the host shows its own loading line.
