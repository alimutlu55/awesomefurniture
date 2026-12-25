import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { getDecor } from '../../catalogue/domain/materials/decor-catalog';
import { resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import { frontsBehindDoors } from '../../furniture/domain/wardrobe/door-contents';
import { DRAWER_FRONT_LABELS, drawerFrontChoices, drawerFrontForm, type DrawerFrontForm } from '../../furniture/domain/wardrobe/drawer-fronts';
import { DRAWER_SIZINGS, shownSizing, shownStacks, type DrawerSizing } from '../../furniture/domain/wardrobe/drawer-stacks';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { sectionWidths } from '../../furniture/domain/wardrobe/shape/wardrobe-shape';
import type { PieceDesignCommands } from '../../furniture/application/commands/piece-design-commands';
import { boardFill } from './door-choice-art';

type Commands = Pick<PieceDesignCommands, 'setDrawerSizing' | 'setDrawerFronts'>;

const SIZINGS = Object.keys(DRAWER_SIZINGS) as DrawerSizing[], FORMS = Object.keys(DRAWER_FRONT_LABELS) as DrawerFrontForm[];
const TITLES: Readonly<Record<DrawerSizing, string>> = { equal: 'Every front the same height', growing: 'Each front a little taller than the one above it' };
/** The heights of a card's three fronts, the highest first: what each way looks like, in the card's own units. */
const SHOWN: Readonly<Record<DrawerSizing, readonly number[]>> = { equal: [19, 19, 19], growing: [11, 18, 28] };

/** A card's picture: a stack of three fronts in the fronts' own board, each with its pull. */
function stackArt(way: DrawerSizing, board: Parameters<typeof boardFill>[0]): string {
  const id = 'dst-' + way, x = 34, w = 52, edge = 'stroke="#2b1e10" stroke-opacity=".5" stroke-width=".8"', pull = 'stroke="#3a2c1c" stroke-opacity=".75" stroke-width="1.5" stroke-linecap="round"';
  let y = 8;
  const fronts = SHOWN[way].map(h => {
    const front = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${id})" ${edge}/><path d="M${x + w / 2 - 6} ${y + h / 2}h12" ${pull}/>`;
    y += h + 1.2;
    return front;
  });
  return `<svg viewBox="0 0 120 76" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs>${boardFill(board, id, .9)}</defs>${fronts.join('')}</svg>`;
}

/** The Drawers tab of Fronts: how the fronts of drawers standing one over another share their height, a picture each, then
 * whether the fronts sit inside the frame or over it. Each choice is one undo step. */
export function appendDrawers(root: HTMLElement, commands: Commands) {
  root.innerHTML = `<section class="mp-row" data-front-row="drawer-sizing"><h4 class="bar-head">Front heights</h4><div class="door-grid door-styles drawer-heights bar-cards" role="group" aria-label="Front heights">`
    + SIZINGS.map(way => `<button type="button" class="bar-card" data-drawer-sizing="${way}" title="${TITLES[way]}"><span class="door-art bar-pic"></span><span>${DRAWER_SIZINGS[way]}</span></button>`).join('') + '</div></section>'
    + '<section class="mp-row" data-front-row="drawer-fronts"><h4 class="bar-head">Fronts sit</h4><div class="door-hang-seg drawer-seat" role="group" aria-label="Fronts sit">'
    + FORMS.map(form => `<button type="button" data-drawer-fronts="${form}">${DRAWER_FRONT_LABELS[form]}</button>`).join('') + '</div></section>';
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-drawer-sizing]')) b.onclick = () => commands.setDrawerSizing(b.dataset.drawerSizing as DrawerSizing);
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-drawer-fronts]')) b.onclick = () => commands.setDrawerFronts(b.dataset.drawerFronts as DrawerFrontForm);
}

/** How a piece's drawer fronts are read for the tab, under the studio's items. */
export function createDrawersTab({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createDrawersTab');
  /** The way the piece's stacks stand; null where a drawer has a height of its own, undefined where no drawers stand one
   * over another with their fronts on show. */
  function sizingShown(design: EditorDesign): DrawerSizing | null | undefined {
    const stacks = shownStacks(studioCtx, design);
    return stacks.length ? shownSizing(design, stacks) : undefined;
  }
  /** How the piece's drawer fronts sit; undefined where it has no drawer, its drawers sit one way only, or doors cover them all. */
  function seatShown(design: EditorDesign): DrawerFrontForm | undefined {
    if (drawerFrontChoices(design).length < 2) return undefined;
    const drawers = design.secs.flatMap((items, bay) => items.flatMap((_, index) => drawerFrontForm(design, bay, index, new Set()) ? [bay + '.' + index] : []));
    if (!drawers.length) return undefined;
    const behind = frontsBehindDoors(studioCtx, design, sectionWidths(studioCtx, design));
    return drawers.every(key => behind.has(key)) ? undefined : design.drawerFronts ?? 'inner';
  }
  /** Draws the ways to share the height in the piece's own board. */
  function drawSizings(root: HTMLElement, design: EditorDesign) {
    const row = root.querySelector<HTMLElement>('[data-front-row="drawer-sizing"]')!, decor = resolveMaterials(design).frontDecorId;
    if (row.dataset.board === decor) return;
    row.dataset.board = decor;
    for (const b of row.querySelectorAll<HTMLElement>('[data-drawer-sizing]')) b.querySelector('.door-art')!.innerHTML = stackArt(b.dataset.drawerSizing as DrawerSizing, getDecor(studioCtx, decor));
  }
  /** Shows the piece's drawers in the tab; false when there is nothing to set about them. */
  function syncDrawers(root: HTMLElement, design: EditorDesign): boolean {
    const way = sizingShown(design), seat = seatShown(design);
    const show = (row: string, attribute: string, chosen: string | null | undefined) => {
      root.querySelector<HTMLElement>(`[data-front-row="${row}"]`)!.hidden = chosen === undefined;
      for (const b of root.querySelectorAll<HTMLElement>(`[data-${row}]`)) {
        const on = b.getAttribute(attribute) === chosen;
        b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
      }
    };
    show('drawer-sizing', 'data-drawer-sizing', way); show('drawer-fronts', 'data-drawer-fronts', seat);
    if (way !== undefined) drawSizings(root, design);
    return way !== undefined || seat !== undefined;
  }
  return { sizingShown, seatShown, drawSizings, syncDrawers };
}
