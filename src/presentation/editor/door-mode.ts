import type { DoorModePorts } from './door-mode.ports';
import type { EditorState } from '../../application/projects/editor-scene';
import { doorSpaces, cabinetDoors, type DoorArea } from '../../domain/wardrobe/door-layout';
import { doorLayouts, hangDoorsProblem, takesNoDoors, type DoorLayoutOption } from '../../domain/wardrobe/door-plans';
import { openDoorSpaces, ownedFrontProblem } from '../../domain/wardrobe/door-shaping';
import { leafKey } from '../../domain/wardrobe/front-styles';
import { slides } from '../../domain/wardrobe/sliding-doors';

const UNDO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/></svg>';
/** How far beside a space (on a board between two) a pointer still counts as in it. Centimetres. */
const NEAR = 4;

/** A layout's picture: the piece, its spaces, and the doors the layout hangs. */
function thumbnail(piece: EditorState, spaces: readonly DoorArea[], option: DoorLayoutOption): string {
    const h = piece.h, top = (y: number) => Number.isFinite(y) ? y : h;
    const rect = (a: DoorArea, cls: string) => `<rect class="${cls}" x="${a.x0}" y="${h - top(a.y1)}" width="${a.x1 - a.x0}" height="${top(a.y1) - a.y0}"/>`;
    return `<svg viewBox="-2 -2 ${piece.w + 4} ${h + 4}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><rect class="dm-piece" x="0" y="0" width="${piece.w}" height="${h}"/>`
        + spaces.map(s => rect(s, 'dm-space')).join('') + option.doors.map(d => rect(d, 'dm-door')).join('') + '</svg>';
}

/**
 * Doors for the chosen piece, in Doors & handles: one-tap layouts for the whole piece (no doors, one per bay, top and
 * bottom, lower only, one per space; door-plans.ts), and Draw doors on the piece. Drawing, the panel steps aside and a
 * bar takes the toolbar's place with the same layouts, Undo and Done. On the piece,
 * each open space is outlined; a drag over spaces makes them one door (a pair when too wide for one leaf), a tap puts a
 * door on an open space or takes a door off. Each change is one undo step. Done, Escape or a tap off the piece ends it.
 */
export function createDoorMode(ports: DoorModePorts) {
    const { view, lifetime, selectionState } = ports, doc = view.ownerDocument, win = doc.defaultView;
    const bar = doc.createElement('div');
    bar.className = 'door-bar'; bar.hidden = true; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Doors');
    bar.innerHTML = '<div class="dm-layouts"></div><div class="dm-foot"><span class="dm-hint">Drag over spaces for one door. Tap to add or remove.</span>'
        + `<button type="button" class="dm-undo" data-door-undo aria-label="Undo">${UNDO}</button><button type="button" class="dm-done" data-door-done>Done</button></div>`;
    view.append(bar);
    // The same layouts in Doors & handles, over the doors' kind and style, with the way into drawing them on the piece.
    const shelf = doc.createElement('div');
    shelf.className = 'dm-panel';
    shelf.innerHTML = '<div class="dm-layouts"></div><button type="button" class="dm-draw" data-door-draw>Draw doors on the piece</button>';
    const slot = ports.panel();
    slot?.querySelector('[data-doors-title]')?.after(shelf);
    // Said in place of the layouts on a piece no door goes on, and under the doors' type while one of them is refused.
    const none = doc.createElement('p'), why = doc.createElement('p');
    none.className = 'hp-note'; none.hidden = true; none.textContent = 'Drawers and appliances close this piece with their own fronts. Their style and handle are below.';
    why.className = 'hp-note hp-why'; why.hidden = true;
    shelf.after(none);
    /** Whether the panel speaks for several pieces now (doors-scope.ts), which then keeps the doors' type itself. */
    const several = () => !!slot?.closest<HTMLElement>('.hp')?.dataset.scope;
    const cards = bar.querySelector<HTMLElement>('.dm-layouts')!, shelfCards = shelf.querySelector<HTMLElement>('.dm-layouts')!;
    let drag: { from: string; to: string; id: number } | null = null, frame = 0, seen: unknown[] = [];

    const active = () => !bar.hidden;
    /** The open space or door opening (bay.row) under the pointer on the chosen piece's front. */
    function spaceAt(event: PointerEvent): string | undefined {
        const piece = ports.piece(), p = piece && ports.frontPoint(event);
        if (!piece || !p) return undefined;
        const x = p.x + piece.w / 2, y = p.y, top = (v: number) => Number.isFinite(v) ? v : piece.h;
        const off = (a: DoorArea) => Math.hypot(Math.max(a.x0 - x, 0, x - a.x1), Math.max(a.y0 - y, 0, y - top(a.y1)));
        const best = doorSpaces(piece, ports.widths()).map(a => ({ a, off: off(a) })).sort((m, n) => m.off - n.off)[0];
        return best && best.off <= NEAR ? leafKey(best.a.bay, best.a.row) : undefined;
    }
    /** The layout cards (the bar's and the panel's), drawn anew for the piece as it is. */
    function render() {
        const piece = ports.piece();
        // Sliding doors run across the whole front: no door is laid out or drawn space by space.
        const widths = piece ? ports.widths() : [], closed = !!piece && takesNoDoors(piece, widths), type = slot?.querySelector<HTMLElement>('[data-door-type]');
        // A piece its drawers and appliances close takes no door: nothing to lay out, draw or choose a type of.
        shelf.hidden = !piece || slides(piece) || closed;
        none.hidden = !closed || several();
        if (!piece) return;
        if (!several()) {
            const said: [name: string, problem: string][] = [];
            for (const button of slot?.querySelectorAll<HTMLButtonElement>('[data-d]') ?? []) {
                const kind = button.dataset.d;
                if (kind !== 'hinged' && kind !== 'glass') continue;
                const problem = closed ? undefined : hangDoorsProblem(piece, widths, kind);
                button.disabled = !!problem;
                if (problem) said.push([kind === 'glass' ? 'Glass' : 'Hinged', problem]);
            }
            if (type) { type.hidden = closed; if (why.parentElement !== type.parentElement) type.after(why); }
            // Both refused for one reason: said once, without the name. Each name and reason is a text of its own, so each is translated.
            const same = said.length === 2 && said[0]![1] === said[1]![1];
            why.replaceChildren(...(same ? said.slice(0, 1) : said).flatMap(([name, problem]) => {
                const b = doc.createElement('b'), text = doc.createElement('span');
                b.textContent = name; text.textContent = problem;
                return same ? [text] : [b, ' ', text, ' '];
            }));
            why.hidden = !said.length;
        } else why.hidden = true;
        if (shelf.hidden) return;
        const spaces = doorSpaces(piece, widths), options = doorLayouts(piece, widths);
        for (const box of [cards, shelfCards]) box.replaceChildren(...options.map(option => {
            const card = doc.createElement('button');
            card.type = 'button'; card.className = 'dm-layout'; card.dataset.doorLayout = option.id;
            card.setAttribute('aria-pressed', String(option.current));
            card.innerHTML = thumbnail(piece, spaces, option) + `<span>${option.name}</span>`;
            return card;
        }));
        if (active()) view.dataset.doorSpaces = String(openDoorSpaces(piece, widths).length);
    }
    /** Keeps the cards on show true to the piece after any change (an undo too), and ends drawing when the piece is let go. */
    function watch() {
        const piece = ports.piece();
        if (active() && (!selectionState.placingDoors || !selectionState.focusOn || !piece)) stop();
        if (active() || shelf.offsetParent) {
            // What a door closes decides the layouts too (door-contents.ts): the fittings, by kind, height and place.
            const held = piece?.secs.map(bay => bay.map(it => [it.k, it.h, it.y ?? '', it.x ?? '', it.w ?? ''].join(':')).join()).join('|');
            const now = [piece, piece?.fronts, piece?.doors, piece?.dividers, piece?.w, piece?.h, piece?.d, piece?.n, piece?.wt?.join(), piece?.construction, piece?.materials, piece?.doorHang, piece?.corners, held, active(), several()];
            if (now.some((v, i) => v !== seen[i])) { seen = now; render(); }
        }
        frame = win?.requestAnimationFrame(watch) ?? 0;
    }
    function start(): boolean {
        const piece = ports.piece();
        if (!piece || slides(piece)) return false;
        ports.closeFronts();
        Object.assign(selectionState, { placingDoors: true, doorDraft: null, leaf: null });
        bar.hidden = false; view.classList.add('placing-doors');
        seen = []; render(); ports.redraw();
        return true;
    }
    function stop() {
        const was = active() || selectionState.placingDoors;
        drag = null; bar.hidden = true; view.classList.remove('placing-doors'); delete view.dataset.doorSpaces;
        if (!was) return;
        Object.assign(selectionState, { placingDoors: false, doorDraft: null });
        ports.redraw();
    }
    const toggle = () => active() ? (stop(), true) : start();

    /** A press on the piece's front while placing: it starts a drag from the space under it. */
    function grab(event: PointerEvent): boolean {
        if (!active()) return false;
        const from = spaceAt(event);
        if (!from) {
            // A kitchen fitting's own front (a drawer, an appliance) is no space: say why, as a refused tap on a space does.
            const piece = ports.piece(), p = piece && ports.frontPoint(event), why = piece && p ? ownedFrontProblem(piece, p.x + piece.w / 2, p.y) : undefined;
            if (why) { ports.report(why); return true; }
            return false;
        }
        drag = { from, to: from, id: event.pointerId };
        return true;
    }
    const dragging = () => !!drag;
    function move(event: PointerEvent) {
        if (!drag || event.pointerId !== drag.id) return;
        const to = spaceAt(event) ?? drag.to;
        if (to === drag.to) return;
        drag.to = to;
        selectionState.doorDraft = to === drag.from ? null : { from: drag.from, to };
        ports.redraw();
    }
    /** The drag let go: one door over the spaces it covered, or on a single space a door put on or taken off. */
    function end() {
        if (!drag) return;
        const { from, to } = drag, piece = ports.piece();
        drag = null; selectionState.doorDraft = null;
        if (!piece) return;
        if (from !== to) ports.commands.doorAcross(from, to);
        else {
            const [bay, row] = from.split('.').map(Number), hung = piece.doors !== 'none'
                && cabinetDoors(piece, ports.widths()).find(d => d.of > 0 && d.openings.some(o => o.bay === bay && o.row === row));
            if (hung) ports.commands.takeDoorOff(leafKey(hung.bay, hung.row));
            else ports.commands.putDoorOn(from);
        }
        selectionState.leaf = null;
        ports.redraw();
    }
    function cancel() {
        if (!drag) return;
        drag = null; selectionState.doorDraft = null; ports.redraw();
    }
    /** A tap off the piece while placing ends it; true when it was placing. */
    const tapOff = () => active() ? (stop(), true) : false;

    for (const box of [cards, shelfCards]) lifetime.listen(box, 'click', e => {
        const card = (e.target as Element).closest<HTMLElement>('[data-door-layout]'), id = card?.dataset.doorLayout;
        // The layout the piece has already is no change, and no undo step.
        if (id && card.getAttribute('aria-pressed') !== 'true') { ports.commands.layOutDoors(id as Parameters<DoorModePorts['commands']['layOutDoors']>[0]); ports.redraw(); }
    });
    // From Doors & handles: the panel steps aside so the piece can be drawn on.
    lifetime.listen(shelf.querySelector('[data-door-draw]')!, 'click', () => { ports.closePanel(); start(); });
    frame = win?.requestAnimationFrame(watch) ?? 0;
    lifetime.listen(bar.querySelector('[data-door-undo]')!, 'click', () => ports.undo());
    lifetime.listen(bar.querySelector('[data-door-done]')!, 'click', stop);
    lifetime.listen(ports.keys, 'keydown', e => { if ((e as KeyboardEvent).key === 'Escape' && active()) stop(); });
    const dispose = () => { stop(); if (frame) win?.cancelAnimationFrame(frame); frame = 0; bar.remove(); shelf.remove(); none.remove(); why.remove(); };
    lifetime.cleanup(dispose);
    return { start, stop, toggle, active, grab, dragging, move, end, cancel, tapOff, dispose };
}
