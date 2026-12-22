import type { EditorScene, EditorState } from '../../application/projects/editor-scene';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import { fittingBehindDoor } from '../../domain/furniture/part-capabilities';
import { insertChoices, type DrawerAt, type InsertChoice } from '../../domain/make/insert-fit';
import { insertIn } from '../../domain/wardrobe/drawer-inserts';
import type { FrontMotionState } from '../viewport/front-motion-state';

/** The row Insert in a chosen drawer's Size: None, those that suit the drawer with the best first, and More for the rest. */
export const INSERT_ROW = 'Insert';
export const NO_INSERT_CHOICE = 'none';
export const insertRowMarkup = `<div class="pr door-hang fitting-option insert-row" id="iinsert" role="group" aria-label="${INSERT_ROW}" hidden><span>${INSERT_ROW}</span><div class="door-hang-seg"></div><small></small></div>`;

export interface InsertRowButton {
  readonly value: string; readonly text: string; readonly title: string;
  readonly on: boolean;
  /** It does not go in this drawer: a tap says why, as the title does. */
  readonly refused: boolean;
}
/** What the row shows of a drawer's choices; `all`: More was tapped. No row where there is nothing to choose. */
export function insertRowOf(choices: readonly InsertChoice[], chosen: string | undefined, all: boolean): { readonly buttons: readonly InsertRowButton[]; readonly more: boolean; readonly note: string } | null {
  if (!choices.length) return null;
  const shown = choices.filter(c => all || c.suits || c.key === chosen), held = choices.find(c => c.key === chosen);
  return {
    buttons: [{ value: NO_INSERT_CHOICE, text: 'None', title: 'An open drawer', on: !held, refused: false },
      ...shown.map(c => ({ value: c.key, text: c.name, title: c.refused ?? c.holds, on: c === held, refused: !!c.refused }))],
    more: shown.length < choices.length, note: held?.holds ?? '',
  };
}

/** The row shows every insert there is until another drawer is chosen: `button`, More, was tapped. */
export function showEveryInsert(button: HTMLElement): void {
  const row = button.closest<HTMLElement>('.insert-row');
  if (row) row.dataset.every = 'true';
}

/** The row in the item settings popover, and the drawer coming out while one is chosen. */
export function createInsertRow({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createInsertRow');
  let shownFor: { readonly design: EditorState; readonly bay: number; readonly item: number } | undefined;

  function updateInsertRow(popover: HTMLElement, design: EditorState, at: DrawerAt): void {
    const row = popover.querySelector<HTMLElement>('[data-editor-id="iinsert"], #iinsert'), item = design.secs[at.bay]?.[at.item];
    if (!row || !item) return;
    if (shownFor?.design !== design || shownFor.bay !== at.bay || shownFor.item !== at.item) { shownFor = { design, ...at }; delete row.dataset.every; }
    const model = insertRowOf(insertChoices(studioCtx, design, at), insertIn(item), !!row.dataset.every);
    row.hidden = !model;
    if (!model) return;
    const html = model.buttons.map(b => `<button type="button" data-insert="${b.value}" title="${b.title}" aria-pressed="${b.on}"${b.on ? ' class="on"' : ''}${b.refused ? ' aria-disabled="true"' : ''}>${b.text}</button>`).join('')
      + (model.more ? '<button type="button" data-insert-more title="Every insert there is">More</button>' : '');
    const seg = row.querySelector<HTMLElement>('.door-hang-seg')!, note = row.querySelector<HTMLElement>('small')!;
    if (seg.dataset.shown !== html) {
      // Drawn again under a finger or the keyboard: the focus stays on what was tapped; More gives it to the first it brought.
      const at = [...seg.querySelectorAll<HTMLElement>('button')].findIndex(b => b.matches(':focus'));
      seg.innerHTML = html; seg.dataset.shown = html;
      if (at >= 0) seg.querySelectorAll<HTMLElement>('button')[at]?.focus({ preventScroll: true });
    }
    if (note.dataset.shown !== model.note) note.textContent = note.dataset.shown = model.note;
    note.hidden = !model.note;
  }

  /** The chosen drawer comes out, from behind its doors where it has them, and goes back once it is no longer the one
   * chosen (front-motion-state.ts lookInto): the view can be turned to look into it meanwhile. */
  function lookIntoDrawer(model: { readonly scene: Pick<EditorScene, 'wardrobes' | 'activeWardrobe'> }, fronts: Pick<FrontMotionState, 'lookInto'>): void {
    const cabinet = model.scene.activeWardrobe, now = () => model.scene.wardrobes.find(w => w.id === cabinet)?.state, design = now();
    if (!design) return;
    // By its place: an edit may put a new object there.
    const { sel, item } = design, chosen = () => { const it = now(); return it?.sel === sel && it.item === item ? it.secs[sel]?.[item] : undefined; };
    fronts.lookInto(cabinet, chosen, fittingBehindDoor(studioCtx, design, sel, item));
  }
  return { updateInsertRow, lookIntoDrawer };
}
