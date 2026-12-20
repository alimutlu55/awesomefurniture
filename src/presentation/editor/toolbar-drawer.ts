/**
 * The toolbar's drawer: what a selection can do beyond the tools on its bar. The bar itself grows taller, one surface, and
 * the further actions stand on it as tiles between its name line (toolbar-head.ts), which rides up with the edge, and its
 * tools. More, the last tool of the bar, opens and closes it. A new action needs nothing here: the drawer lists whatever
 * its selection's More holds (contextual-actions.js).
 */

/** The room between the name line and the tiles, and how far the tiles reach down towards the bar's tools (px). */
const DRAWER_HEAD = 8, DRAWER_FOOT = 0;

/** How many tiles stand side by side for `count` actions: as many as the bar has tools (`tools`), so each tile stands
 * above a tool. Where a label does not fit that (`fits`), as many as do, the rows kept even. */
export function drawerColumns(count: number, tools: number, fits: (columns: number) => boolean): number {
  if (tools > 1 && fits(tools)) return tools;
  let most = Math.max(1, Math.min(count, tools - 1));
  while (most > 1 && !fits(most)) most--;
  return Math.max(1, Math.ceil(count / Math.ceil(count / most)));
}

/** Stands the drawer's tiles on its bar, inside `app`, and raises the bar's edge and its name line over them. */
export function raiseDrawer(app: HTMLElement, bar: HTMLElement, drawer: HTMLElement) {
  const bounds = app.getBoundingClientRect(), frame = bar.getBoundingClientRect();
  drawer.style.left = frame.x - bounds.x + 'px';
  drawer.style.width = frame.width + 'px';
  drawer.style.bottom = bounds.bottom - frame.top - DRAWER_FOOT + 'px';
  bar.style.setProperty('--drawer-rise', drawer.offsetHeight + DRAWER_HEAD - DRAWER_FOOT + 'px');
}
/** The bar is its own height again. */
export const lowerDrawer = (bar: HTMLElement) => bar.style.setProperty('--drawer-rise', '0px');
