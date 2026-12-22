import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import { DRAWER_SIZINGS, frontStacks, sizingOf, type DrawerSizing } from '../../domain/wardrobe/drawer-stacks';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';

/** The row's name in both its panels: Fronts (the whole piece, door-style-picker.ts) and a chosen drawer's Size (its stack). */
export const DRAWER_SIZING_ROW = 'Drawer fronts';
const TITLES: Readonly<Record<DrawerSizing, string>> = { equal: 'Every front the same height', growing: 'Each front a little taller than the one above it' };
/** The row's choices, as a segmented control's buttons. */
export const drawerSizingChoices = (Object.keys(DRAWER_SIZINGS) as DrawerSizing[]).map(way => ({ value: way, text: DRAWER_SIZINGS[way], title: TITLES[way] }));

/** Shows a row with the way its fronts stand pressed; neither with null (a drawer has a height of its own), and no row at
 * all with undefined (no drawers stand one over another with their fronts on show). */
export function showDrawerSizing(row: HTMLElement | null | undefined, way: DrawerSizing | null | undefined) {
  if (!row) return;
  row.hidden = way === undefined;
  for (const b of row.querySelectorAll<HTMLElement>('[data-drawer-sizing]')) {
    const on = b.dataset.drawerSizing === way;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
  }
}

/** How a piece's drawer fronts are read for the row, under the studio's items. */
export function createDrawerSizingReader({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createDrawerSizingReader');
  /** The way the piece's stacks stand, or with `chosen` the stack its chosen drawer is in; as showDrawerSizing takes it. */
  function sizingShown(design: EditorDesign, chosen?: { readonly bay: number; readonly item: number }): DrawerSizing | null | undefined {
    const stacks = frontStacks(studioCtx, design).filter(s => !chosen || s.bay === chosen.bay && s.items.includes(chosen.item));
    return stacks.length ? sizingOf(design, stacks) : undefined;
  }
  return { sizingShown };
}
