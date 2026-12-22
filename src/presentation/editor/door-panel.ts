import type { DoorPanelPorts } from './door-mode.ports';
import type { EditorState } from '../../application/projects/editor-scene';
import { doorSpaces, type DoorArea } from '../../domain/wardrobe/door-layout';
import { doorLayouts, hangDoorsProblem, takesNoDoors, type DoorLayoutId, type DoorLayoutOption } from '../../domain/wardrobe/door-plans';
import { doorOffers } from '../../domain/wardrobe/door-offers';
import { slides } from '../../domain/wardrobe/sliding-doors';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

/** A layout's picture: the piece, its spaces, and the doors the layout hangs. */
function thumbnail(piece: EditorState, spaces: readonly DoorArea[], option: DoorLayoutOption): string {
  const h = piece.h, top = (y: number) => Number.isFinite(y) ? y : h;
  const rect = (a: DoorArea, cls: string) => `<rect class="${cls}" x="${a.x0}" y="${h - top(a.y1)}" width="${a.x1 - a.x0}" height="${top(a.y1) - a.y0}"/>`;
  return `<svg viewBox="-2 -2 ${piece.w + 4} ${h + 4}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><rect class="dm-piece" x="0" y="0" width="${piece.w}" height="${h}"/>`
    + spaces.map(s => rect(s, 'dm-space')).join('') + option.doors.map(d => rect(d, 'dm-door')).join('') + '</svg>';
}

/** What decides a piece's doors: a change to any of it draws what shows them again. */
export const doorsState = (piece: EditorState | undefined): unknown[] => [piece, piece?.fronts, piece?.doors, piece?.dividers, piece?.w, piece?.h, piece?.d, piece?.n, piece?.wt?.join(), piece?.openFloors?.join(),
  piece?.construction, piece?.materials, piece?.doorHang, piece?.corners,
  // What a door closes decides too (door-contents.ts): the fittings, by kind, height and place.
  piece?.secs.map(bay => bay.map(it => [it.k, it.h, it.y ?? '', it.x ?? '', it.w ?? ''].join(':')).join()).join('|')];

/** The door layouts of the whole piece in the Fronts panel (no doors, one per bay, top and bottom, lower only, one per
 * space; door-plans.ts), and why a type of door is refused there. */
export function createDoorPanel(studioCtx: StudioContext, ports: DoorPanelPorts) {
  requireStudioCtx(studioCtx, 'createDoorPanel');
  const { lifetime } = ports, slot = ports.panel(), doc = slot?.ownerDocument, win = doc?.defaultView;
  if (!slot || !doc) return;
  const shelf = doc.createElement('div');
  shelf.className = 'dm-panel';
  shelf.innerHTML = '<div class="dm-layouts"></div>';
  slot.prepend(shelf);
  // Said under the doors' type while one of them is refused: why.
  const why = doc.createElement('p');
  why.className = 'hp-note hp-why'; why.hidden = true;
  const cards = shelf.querySelector<HTMLElement>('.dm-layouts')!;
  /** Whether the panel speaks for several pieces now (doors-scope.ts), which then keeps the doors' type itself. */
  const several = () => !!slot.closest<HTMLElement>('.hp')?.dataset.scope;
  let frame = 0, seen: unknown[] = [];

  function render() {
    const piece = ports.piece();
    // Sliding doors run across the whole front: no door is laid out space by space.
    const widths = piece ? ports.widths() : [], closed = !!piece && takesNoDoors(studioCtx, piece, widths), type = slot!.querySelector<HTMLElement>('[data-door-type]');
    // A piece its drawers and appliances close takes no door: nothing to lay out or choose a type of.
    shelf.hidden = !piece || slides(piece) || closed;
    if (!piece) return;
    // Nothing to hang, nothing hung and no space a board would make fit: its drawers close it all.
    const { offers, misfits, faults } = doorOffers(studioCtx, piece, widths);
    ports.offerDoors(several() || slides(piece) || piece.doors !== 'none' || offers.length + misfits.length + faults.length > 0);
    if (!several()) {
      const said: [name: string, problem: string][] = [];
      for (const button of slot!.querySelectorAll<HTMLButtonElement>('[data-d]')) {
        const kind = button.dataset.d;
        if (kind !== 'hinged' && kind !== 'glass') continue;
        const problem = closed ? undefined : hangDoorsProblem(studioCtx, piece, widths, kind);
        button.disabled = !!problem;
        if (problem) said.push([kind === 'glass' ? 'Glass' : 'Hinged', problem]);
      }
      if (type) { type.hidden = closed; if (why.parentElement !== type.parentElement) type.after(why); }
      // Both refused for one reason: said once, without the name. Each name and reason is a text of its own, so each is translated.
      const same = said.length === 2 && said[0]![1] === said[1]![1];
      why.replaceChildren(...(same ? said.slice(0, 1) : said).flatMap(([name, problem]) => {
        const b = doc!.createElement('b'), text = doc!.createElement('span');
        b.textContent = name; text.textContent = problem;
        return same ? [text] : [b, ' ', text, ' '];
      }));
      why.hidden = !said.length;
    } else why.hidden = true;
    if (shelf.hidden) return;
    const spaces = doorSpaces(studioCtx, piece, widths);
    cards.replaceChildren(...doorLayouts(studioCtx, piece, widths).map(option => {
      const card = doc!.createElement('button');
      card.type = 'button'; card.className = 'dm-layout'; card.dataset.doorLayout = option.id;
      card.setAttribute('aria-pressed', String(option.current));
      card.innerHTML = thumbnail(piece, spaces, option) + `<span>${option.name}</span>`;
      return card;
    }));
  }
  /** Keeps the cards on show true to the piece after any change (an undo too). */
  function watch() {
    if (slot!.closest<HTMLElement>('.hp')?.offsetParent) {
      const now = [...doorsState(ports.piece()), several()];
      if (now.some((v, i) => v !== seen[i])) { seen = now; render(); }
    }
    frame = win?.requestAnimationFrame(watch) ?? 0;
  }
  lifetime.listen(cards, 'click', e => {
    const card = (e.target as Element).closest<HTMLElement>('[data-door-layout]'), id = card?.dataset.doorLayout;
    // The layout the piece has already is no change, and no undo step.
    if (id && card.getAttribute('aria-pressed') !== 'true') { ports.commands.layOutDoors(id as DoorLayoutId); ports.redraw(); }
  });
  frame = win?.requestAnimationFrame(watch) ?? 0;
  lifetime.cleanup(() => { if (frame) win?.cancelAnimationFrame(frame); frame = 0; shelf.remove(); why.remove(); });
}
