import { takesUser } from '../../application/commands/piece-user-commands';
import { HOME_USER as HOME, PIECE_USERS, pieceUser, pieceUserDef, type PieceUser, type PieceUserKey, userHeight, userText } from '../../domain/ergonomics/piece-users';
import { choiceRow, syncChoiceRow } from './choice-row';
import type { PieceUserFieldPorts } from './piece-user-field.ports';

const CHOICES: readonly string[] = [HOME, ...PIECE_USERS.map(user => user.key)];
const LABELS: Readonly<Record<string, string>> = { [HOME]: 'An adult', ...Object.fromEntries(PIECE_USERS.map(user => [user.key, user.label])) };
const mounted = new WeakMap<PieceUserFieldPorts['dom'], () => void>();

/** Shows the row for what is chosen now (resize-fields.js calls it with the Size panel's other fields). */
export const syncPieceUserField = (dom: PieceUserFieldPorts['dom']): void => mounted.get(dom)?.();

/**
 * Who uses the chosen piece, in its Size panel (ergonomics/piece-users.ts): the person the home is for, a child, whose
 * height is asked under it, or someone seated. Where another height suits that person better, it is offered there with one
 * button, as it is over the toolbar once the panel is closed (height-offer.ts); nothing changes size by itself. With
 * several pieces picked the row stands alone in the panel (the toolbar's `all-user`) and is for all of them. Not there for
 * a kitchen, which is the whole home's.
 */
export function bindPieceUserField({ dom, model, sceneCommands, heights, several, rendering, inspector, lifetime }: PieceUserFieldPorts) {
  const root = dom.document.createElement('div'), left = dom.$('#left');
  root.className = 'piece-user'; root.id = 'piece-user'; root.hidden = true;
  root.innerHTML = choiceRow('piece-user', 'Used by')
    + '<label class="size-row piece-user-height" hidden><span>Their height</span><span class="size-field"><input type="number" inputmode="decimal" step="1" id="piece-user-height" aria-label="Their height"><small>cm</small></span></label>'
    + '<p class="piece-user-note" aria-live="polite" hidden></p><button type="button" class="fill-gap run-fit" data-piece-user-fit hidden></button>';
  dom.$('#sliders').after(root);
  const row = root.querySelector<HTMLElement>('[data-piece-user-row]')!, field = root.querySelector<HTMLElement>('.piece-user-height')!, input = root.querySelector<HTMLInputElement>('input')!;
  const note = root.querySelector<HTMLElement>('.piece-user-note')!, button = root.querySelector<HTMLButtonElement>('[data-piece-user-fit]')!;
  let typing = false;
  /** The pieces the row is for: those picked, else the chosen one. */
  const pieces = () => { const ids = several() ?? [model.scene.activeWardrobe]; return model.scene.wardrobes.filter(piece => ids.includes(piece.id) && takesUser(piece)); };
  /** Their one user; nothing where they differ. */
  function shared(): PieceUser | null | undefined {
    const users = pieces().map(piece => pieceUser(piece.state) ?? null), said = (user: PieceUser | null) => user && userText(user);
    return users.every(user => said(user) === said(users[0]!)) ? users[0] : undefined;
  }
  function set(user: PieceUser | null) {
    const ids = pieces().map(piece => piece.id);
    if (sceneCommands.setPieceUser(user, ids)) { heights.userSet(ids); rendering.build(); }
    inspector.update(true); inspector.histUI();
  }
  function render() {
    // Several pieces' own panel is theirs while they are picked.
    if (left.dataset.usedBy !== undefined && (!several() || left.dataset.contextSection !== 'resize')) delete left.dataset.usedBy;
    const ids = pieces().map(piece => piece.id), user = shared(), height = user ? userHeight(user) : undefined, asked = user ? pieceUserDef(user.key).height : undefined;
    root.hidden = !ids.length;
    if (!ids.length) return;
    syncChoiceRow(row, 'piece-user', CHOICES, LABELS, user === undefined ? '' : user?.key ?? HOME);
    field.hidden = !asked;
    if (asked) { input.min = String(asked.least); input.max = String(asked.most); if (!typing) input.value = String(height); }
    const offer = heights.offers(ids)[0];
    note.hidden = button.hidden = !offer;
    if (offer) { note.textContent = offer.text; button.textContent = offer.action; }
  }
  lifetime.listen(row, 'click', (event: Event) => {
    const key = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-piece-user]')?.dataset.pieceUser;
    if (key) set(key === HOME ? null : { key: key as PieceUserKey });
  });
  lifetime.listen(input, 'input', () => { typing = true; });
  // What they may not be is put at the nearest they may, and an empty field back to what it was.
  lifetime.listen(input, 'change', () => { typing = false; const user = shared(); if (user && Number.isFinite(input.valueAsNumber)) set({ key: user.key, height: input.valueAsNumber }); else render(); });
  lifetime.listen(input, 'keydown', (event: Event) => { if ((event as KeyboardEvent).key === 'Enter') input.blur(); });
  lifetime.listen(button, 'click', () => heights.offers(pieces().map(piece => piece.id))[0]?.run?.());
  mounted.set(dom, render);
}
