export interface DrawerParts {
  /** The selection the bar is for (`leaf`, `all`, a furniture kind...). */
  readonly context: string;
  /** The name of what is selected ("Wardrobe 1"): a piece's heading is made from it. */
  readonly name: string | undefined;
  /** The keys of the tools (Measure...): they stand under their own heading. */
  readonly tools: readonly string[];
}

/** Whose the first group of More is, where the selection is not a piece of furniture. */
const WHOSE: Record<string, string> = { leaf: 'For this door', item: 'For this fitting', divider: 'For this divider', shelf: 'For this shelf', all: 'For all furniture',
  run: 'For this kitchen', several: 'For these pieces', wall: 'For this wall', opening: 'For this opening', studio: 'For this room', none: 'For this room' };

/**
 * More in two groups: what the selection has beyond its bar ("For this wardrobe"), then the tools that work on anything
 * (Measure, Copy finish, Select several), which are picked first and then used on the furniture. The tiles are the
 * drawer's own (contextual-toolbar.js); this only sets them under their headings.
 */
export function arrangeDrawer(document: Document, menu: HTMLElement, items: HTMLElement, { context, name, tools }: DrawerParts): void {
  const heading = (text: string) => {
    const h = document.createElement('div');
    h.className = 'drawer-heading'; h.setAttribute('role', 'presentation'); h.textContent = text;
    return h;
  };
  const tiles = [...items.querySelectorAll<HTMLButtonElement>('button[data-action]')], toolTiles = tiles.filter(b => tools.includes(b.dataset.action!));
  // A piece is named by its kind: "Wardrobe 1" is "this wardrobe".
  const own = heading(WHOSE[context] ?? (name ? 'For this ' + name.replace(/\s+\d+$/, '').toLowerCase() : 'For this selection'));
  const toolsHead = heading('Tools: pick one, then tap the furniture');
  const toolGrid = document.createElement('div');
  toolGrid.className = 'contextual-menu-items drawer-tools';
  toolGrid.append(...toolTiles);
  own.hidden = items.hidden = tiles.length === toolTiles.length;
  toolsHead.hidden = toolGrid.hidden = !toolTiles.length;
  menu.replaceChildren(own, items, toolsHead, toolGrid);
}
