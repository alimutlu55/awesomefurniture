import type { DoorPanelPorts } from './door-mode.ports';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { columnChoices, doorColumns, type ColumnDoors } from '../domain/door-choices';
import { hangDoorsProblem, takesNoDoors } from '../domain/door-plans';
import { doorOffers } from '../domain/door-offers';
import { cabinetDoorLeaves } from '../../furniture/domain/wardrobe/door-layout';
import { slides } from '../../furniture/domain/wardrobe/sliding-doors';
import { sayDoors } from '../../furniture/presentation/front-style-cards';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { createDoorChoiceArt } from './door-choice-art';
import { icon } from '../../kit/presentation/editor-format.js';

/** What decides a piece's doors: a change to any of it draws what shows them again. */
export const doorsState = (piece: EditorDesign | undefined): unknown[] => [piece, piece?.fronts, piece?.doors, piece?.dividers, piece?.w, piece?.h, piece?.d, piece?.n, piece?.wt?.join(), piece?.openFloors?.join(),
  piece?.construction, piece?.materials, piece?.doorHang, piece?.corners,
  // What a door closes decides too (door-contents.ts): the fittings, by kind, height and place.
  piece?.secs.map(bay => bay.map(it => [it.k, it.h, it.y ?? '', it.x ?? '', it.w ?? ''].join(':')).join()).join('|')];

/**
 * Doors in the Fronts panel: one row of pictures. For the whole piece they are its door types (the cards of
 * bindings/cabinet.js: none, hinged, glass, sliding), and why one is refused; for the column chosen on the piece
 * (door-mode.ts) the ways its doors can hang, each drawn on the piece itself (door-choices.ts, door-choice-art.ts).
 */
export function createDoorPanel(studioCtx: StudioContext, ports: DoorPanelPorts) {
  requireStudioCtx(studioCtx, 'createDoorPanel');
  const { lifetime, settings, edits, several } = ports, slot = ports.panel(), doc = slot?.ownerDocument, doorChoiceArt = createDoorChoiceArt({ studioCtx });
  if (!slot || !doc) return;
  // The column's row stands where the types' does, under the same heading: its name gives way to the way back to the whole piece.
  const cards = doc.createElement('div'), back = doc.createElement('button');
  cards.className = 'door-grid door-styles dm-column bar-cards'; cards.hidden = true; cards.setAttribute('role', 'group'); cards.setAttribute('aria-label', 'Doors');
  back.type = 'button'; back.className = 'mp-pick dm-back bar-link'; back.hidden = true; back.dataset.doorsAll = ''; back.innerHTML = icon('back') + '<span>All doors</span>';
  // Said under the doors' type while one of them is refused: why.
  const why = doc.createElement('p');
  why.className = 'hp-note small-note hp-why'; why.hidden = true;
  let seen: unknown[] = [];

  function render() {
    const piece = ports.piece(), row = slot!.querySelector<HTMLElement>('[data-door-type]');
    if (!piece || !row) return;
    if (!cards.isConnected) { row.append(cards); row.after(why); row.querySelector('.hp-handle-heading')?.prepend(back); }
    // A piece its drawers and appliances close takes no door: nothing to choose.
    const widths = ports.widths(), closed = takesNoDoors(studioCtx, piece, widths), { offers, misfits, faults } = doorOffers(studioCtx, piece, widths);
    ports.offerDoors(several() || slides(piece) || piece.doors !== 'none' || offers.length + misfits.length + faults.length > 0);
    const column = several() ? undefined : doorColumns(studioCtx, piece, widths).find(c => c.key === ports.column());
    row.dataset.of = column ? 'column' : 'piece';
    cards.hidden = back.hidden = !column;
    if (!several()) row.hidden = closed;
    why.hidden = true;
    cards.replaceChildren(...(column ? columnChoices(studioCtx, piece, widths, column.key).map(choice => {
        const card = doc!.createElement('button');
        card.type = 'button'; card.className = 'bar-card'; card.dataset.columnDoors = choice.id; card.setAttribute('aria-pressed', String(choice.current)); card.classList.toggle('on', choice.current);
        card.innerHTML = `<span class="door-art bar-pic">${doorChoiceArt(piece, widths, column, choice)}</span><span>${choice.name}</span>`;
        return card;
      }) : []));
    for (const card of row.querySelectorAll<HTMLElement>('[data-d]')) {
      const kind = card.dataset.d as string, own = !several() && kind !== 'none' && piece.doors === kind && !slides(piece);
      sayDoors(card, own ? cabinetDoorLeaves(studioCtx, piece, widths).map(({ x0, x1 }) => x1 - x0) : undefined);
    }
    if (!column && !several()) refusals(piece, widths, closed, misfits.length > 0);
  }
  /** Hinged and Glass faint where the piece takes none, and why under the row unless the space itself says it (`marked`). */
  function refusals(piece: EditorDesign, widths: readonly number[], closed: boolean, marked: boolean) {
    const said: [name: string, problem: string][] = [];
    for (const button of slot!.querySelectorAll<HTMLButtonElement>('[data-d]')) {
      const kind = button.dataset.d;
      if (kind !== 'hinged' && kind !== 'glass') continue;
      const problem = closed ? undefined : hangDoorsProblem(studioCtx, piece, widths, kind);
      button.disabled = !!problem;
      if (problem) said.push([kind === 'glass' ? 'Glass' : 'Hinged', problem]);
    }
    // Both refused for one reason: said once, without the name. Each name and reason is a text of its own, so each is translated.
    const same = said.length === 2 && said[0]![1] === said[1]![1];
    why.replaceChildren(...(same ? said.slice(0, 1) : said).flatMap(([name, problem]) => {
      const b = doc!.createElement('b'), text = doc!.createElement('span');
      b.textContent = name; text.textContent = problem;
      return same ? [text] : [b, ' ', text, ' '];
    }));
    why.hidden = marked || !said.length;
  }
  /** Keeps the row on show true to the piece and the column chosen after any change (an undo too). Drawn again only when its
   * doors are others: a card being pressed or pointed at stays the card it is. */
  function sync() {
    if (!settings.shows('handles')) return;
    const now = [...doorsState(ports.piece()), several(), ports.column()];
    if (now.some((v, i) => v !== seen[i])) { seen = now; render(); }
  }
  lifetime.listen(cards, 'click', e => {
    const card = (e.target as Element).closest<HTMLElement>('[data-column-doors]'), column = ports.column();
    // The doors the column has already are no change, and no undo step.
    if (card && column && card.getAttribute('aria-pressed') !== 'true') ports.commands.setColumnDoors(column, card.dataset.columnDoors as ColumnDoors);
  });
  lifetime.listen(back, 'click', () => { ports.chooseColumn(null); });
  // The type the piece has already, chosen again: the columns still open are closed with it, and nothing else changes.
  lifetime.listen(slot, 'click', e => {
    const type = (e.target as Element).closest<HTMLElement>('[data-d]'), piece = ports.piece();
    if (!type || several() || !piece || type.getAttribute('aria-pressed') !== 'true') return;
    e.stopPropagation();
    if (type.dataset.d !== 'none' && doorOffers(studioCtx, piece, ports.widths()).offers.length) ports.commands.putAllDoors();
  }, true);
  settings.listen(sync);
  const deaf = edits.listen(sync);
  lifetime.cleanup(() => { deaf(); for (const el of [cards, back, why]) el.remove(); });
}
