import { popularByFamily, popularPaints, loadPaints, paintLabel, searchPaints, type PaintColour } from '../domain/paints/paint-catalogue';
import { PAINT_FAMILIES } from '../domain/paints/paint-family';
import { WALL_FINISHES, WALL_PAINTS, paintWalls, wallAppearance, type WallPaint } from '../domain/studio-paint';
import type { Studio, StudioWall, WallFinish } from '../../design/domain/studio/studio';
import type { RoomSelection } from '../../editing/application/room-selection';
import { keepRowInPlace } from '../../kit/presentation/panel-rows';

interface PaintPanelPorts {
    document: Pick<Document, 'createElement'>;
    getStudio(): Studio | undefined;
    getSelection(): RoomSelection;
    editStudio(edit: (studio: Studio) => Studio | null): boolean;
    listen(target: EventTarget, event: string, handler: (e: Event) => void): void;
    /** Nothing is chosen and the room is painted: every wall takes the colour, shown from the first wall. */
    whole?(): boolean;
}
/** One colour as a card shows it; `on`: the walls have it. A maker's paint has an `id`. */
export interface PaintSample { readonly id?: string | undefined; readonly color: string; readonly name: string; readonly on: boolean }

/** A closed row shows two lines of three; an open one grows a page at a time, so a family of hundreds stays quick. */
const ROW_PREVIEW = 6, PAGE = 60;
const MAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/></svg>';

/**
 * Wall paint, laid out as the furniture's Finish panel: the title row with search (a maker, a code or a name), the wall's
 * paint as it is (its colour and sheen; it gives way to the results while searching), then large samples grouped by colour
 * family with Popular first, and More last (the sheen, and this colour on every wall). A tap paints the selected wall at
 * once, one undo step. The makers' colours load the first time the panel opens.
 */
export function createStudioPaintPanel({ document, getStudio, getSelection, editStudio, listen, whole = () => false }: PaintPanelPorts) {
    const root = document.createElement('div');
    root.className = 'wall-paint-panel paint-picker';
    let paints: readonly PaintColour[] | null = null, built = '';
    const open = new Set<string>(), shown = new Map<string, number>();
    const button = (cls: string, text: string, data: Record<string, string>) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text;
        Object.assign(b.dataset, data); return b;
    };
    const $ = <T extends Element>(s: string) => root.querySelector<T>(s)!;
    let current: HTMLElement, body: HTMLElement, search: HTMLInputElement;
    /** The panel's controls, made the first time it opens (wiring them is wire(), below). */
    function build() {
        root.innerHTML = `<div class="mp"><div class="mp-tools"><b class="mp-title">Paint</b>
            <input type="search" class="mp-search" placeholder="Flügger, Jotun, S1002-Y50R" aria-label="Search paints" enterkeyhint="search" hidden>
            <button type="button" class="mp-tool" data-mp-search aria-label="Search paints" title="Search">${MAG}</button>
            <button type="button" class="mp-cancel" data-mp-cancel hidden>Cancel</button></div>
          <div class="mp-head"><div class="mp-parts"><div class="mp-part pp-current" data-paint-current aria-live="polite">
            <i aria-hidden="true"></i><span><small></small><b></b></span></div></div></div>
          <div class="mp-body" aria-live="polite"></div></div>
        <details class="mp-more-section"><summary>More</summary>
          <div class="pp-sheen"><span>Sheen</span><div class="pp-chips" role="group" aria-label="Sheen" data-paint-sheens></div></div>
          <div class="pp-sheen"><span>All walls</span><button type="button" class="mp-chip" data-paint-all>Use on every wall</button></div></details>`;
        current = $<HTMLElement>('[data-paint-current]'); body = $<HTMLElement>('.mp-body'); search = $<HTMLInputElement>('.mp-search');
        $<HTMLElement>('[data-paint-sheens]').append(...WALL_FINISHES.map(f => button('mp-chip', f.name, { wallFinish: f.id })));
        wire();
    }

    const selected = () => { const s = getSelection(); return s?.kind === 'wall' ? getStudio()?.walls.find(w => w.id === s.id) : !s && whole() ? getStudio()?.walls[0] : undefined; };
    const byId = (id: string | undefined) => (id ? paints?.find(p => p.id === id) : undefined);
    /** A wall's colour by name: the maker's paint, else one of the plain colours rooms had before, else its value. */
    function nameOf(wall: StudioWall) {
        const look = wallAppearance(wall), paint = byId(look.paint);
        return paint ? paintLabel(paint).name : WALL_PAINTS.find(p => p.color === look.color)?.name ?? look.color;
    }
    function card(p: PaintColour) {
        const b = button('mp-card', '', { paintId: p.id, paintColor: p.hex });
        const label = paintLabel(p), pic = document.createElement('i'), line = document.createElement('small'), name = document.createElement('b');
        pic.style.backgroundColor = p.hex; line.textContent = label.line; name.setAttribute('translate', 'no');
        // A code shown as the name ("S1002-Y50R") stays on one line: its hyphen does not break.
        name.textContent = /\s/.test(label.name) ? label.name : label.name.replace(/-/g, '\u2011');
        b.title = `${label.name} · ${label.line}`; b.append(pic, line, name);
        return b;
    }
    /** A row of samples: its first ROW_PREVIEW, or once its count is opened a page at a time with "Show more". */
    function row(key: string, title: string, items: readonly PaintColour[]) {
        const r = document.createElement('section'); r.className = 'mp-row'; r.dataset.row = key;
        const head = document.createElement('h4'); head.textContent = title;
        const isOpen = open.has(key) || key === 'results', count = isOpen ? Math.min(items.length, shown.get(key) ?? PAGE) : ROW_PREVIEW;
        if (key !== 'results' && items.length > ROW_PREVIEW) {
            head.append(button('mp-more', isOpen ? 'Less' : `${items.length} ›`, { paintRow: key }));
        } else { const n = document.createElement('span'); n.textContent = String(items.length); head.append(n); }
        const cards = document.createElement('div'); cards.className = 'mp-cards' + (isOpen ? ' open' : '');
        cards.append(...items.slice(0, count).map(card));
        r.append(head, cards);
        if (isOpen && count < items.length) r.append(button('pp-show-more', `Show ${Math.min(PAGE, items.length - count)} more`, { paintMore: key }));
        return r;
    }
    /** The rows listed: Popular and every colour family, or the search's results (a maker's name finds its colours). */
    function sections(): { key: string; title: string; items: readonly PaintColour[] }[] {
        if (!paints) return [];
        const q = search.value.trim();
        if (q) return [{ key: 'results', title: 'Results', items: searchPaints(paints, q) }];
        return [{ key: 'popular', title: 'Popular', items: popularPaints(paints) },
            ...PAINT_FAMILIES.map(f => ({ key: f.id, title: f.title, items: paints!.filter(p => p.family === f.id) }))].filter(r => r.items.length);
    }
    const note = (text: string) => Object.assign(document.createElement('p'), { className: 'mp-empty', textContent: text });
    function rows(): HTMLElement[] {
        if (!paints) return [note('Loading colours…')];
        const all = sections();
        return all.length && all[0]!.items.length ? all.map(r => row(r.key, r.title, r.items)) : [note('No colours match.')];
    }
    /** Opening a row, or showing more of it, replaces that row only: the rows above keep their cards and the heights the
     * browser remembers for cards off screen (content-visibility), so nothing above moves (as in Finish). */
    function replaceRow(key: string) {
        const old = body.querySelector<HTMLElement>(`:scope > [data-row="${key}"]`), fresh = sections().find(r => r.key === key);
        if (old && fresh) old.replaceWith(row(fresh.key, fresh.title, fresh.items));
        render();
    }
    function render(rebuild = false) {
        const wall = selected(), studio = getStudio();
        if (!wall || !studio) return;
        const look = wallAppearance(wall);
        // The wall's paint as it is, with its sheen (chosen under More): "Selected · Satin".
        current.querySelector('small')!.textContent = `Selected · ${WALL_FINISHES.find(f => f.id === look.finish)!.name}`;
        current.querySelector('b')!.textContent = nameOf(wall);
        current.querySelector('i')!.style.background = look.color;
        const everyWall = $<HTMLButtonElement>('[data-paint-all]');
        everyWall.closest<HTMLElement>('.pp-sheen')!.hidden = whole();
        everyWall.disabled = studio.walls.map(wallAppearance).every(w => w.color === look.color && w.paint === look.paint && w.finish === look.finish);
        for (const chip of root.querySelectorAll<HTMLElement>('[data-wall-finish]')) {
            const on = chip.dataset.wallFinish === look.finish; chip.classList.toggle('on', on); chip.setAttribute('aria-pressed', String(on));
        }
        // Opening rows replaces them in place (replaceRow); only the search or the colours arriving list anew.
        const key = [search.value, paints ? paints.length : 0].join('|');
        if (rebuild || key !== built) { built = key; body.replaceChildren(...rows()); }
        for (const b of body.querySelectorAll<HTMLElement>('.mp-card')) {
            const on = look.paint ? b.dataset.paintId === look.paint : b.dataset.paintColor === look.color;
            b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
        }
    }
    /** A change to the selected wall, or with `all` to every wall. */
    const paint = (change: WallPaint, all = false) => {
        const wall = selected();
        if (wall) editStudio(studio => paintWalls(studio, wall.id, change, all || whole()));
    };
    /** More › All walls: every wall takes this wall's colour, paint and sheen, in one undo step. */
    const everyWall = () => {
        const wall = selected();
        if (!wall) return;
        const look = wallAppearance(wall);
        paint({ color: look.color, finish: look.finish, ...(look.paint ? { paint: look.paint } : {}) }, true);
    };
    function wire() {
        listen(root, 'click', e => {
            const target = (e.target as Element).closest<HTMLElement>('button');
            if (!target || !root.contains(target)) return;
            const d = target.dataset;
            if (d.paintId && d.paintColor) paint({ color: d.paintColor, paint: d.paintId });
            else if (d.wallFinish) paint({ finish: d.wallFinish as WallFinish });
            else if (d.paintAll !== undefined) everyWall();
            else if (d.paintRow) { const k = d.paintRow; keepRowInPlace(body, k, () => { if (open.delete(k)) shown.delete(k); else open.add(k); replaceRow(k); }); }
            else if (d.paintMore) { const k = d.paintMore; keepRowInPlace(body, k, () => { shown.set(k, (shown.get(k) ?? PAGE) + PAGE); replaceRow(k); }); }
        });
        // The magnifier only opens search; Cancel closes it (as in Finish).
        const tools = $<HTMLElement>('.mp-tools');
        const searching = (on: boolean) => {
            // While searching, the wall's own tile gives its place to the results.
            tools.classList.toggle('searching', on); root.classList.toggle('searching', on);
            search.hidden = !on; $<HTMLElement>('[data-mp-cancel]').hidden = !on;
            if (!on) { search.value = ''; shown.delete('results'); render(); }
        };
        $<HTMLButtonElement>('[data-mp-search]').onclick = () => { searching(true); search.focus({ preventScroll: true }); };
        $<HTMLButtonElement>('[data-mp-cancel]').onclick = () => searching(false);
        listen(search, 'input', () => { shown.delete('results'); render(); });
    }
    /** Who waits for the makers' colours: what they do once those are there, and what if they do not come. */
    const waiting = new Map<() => void, () => void>();
    /** The makers' colours load once, for everyone who asks meanwhile; what could not load is asked for again the next time. */
    function load(then: () => void, failed: () => void = () => {}) {
        if (paints) return;
        const first = !waiting.size;
        waiting.set(then, failed);
        if (first) void loadPaints().then(all => { paints = all; }, () => {}).then(() => {
            const told = [...waiting];
            waiting.clear();
            for (const [there, missing] of told) (paints ? there : missing)();
        });
    }
    return {
        root,
        /** The colour of the walls and, with it, popular ones that do not look alike: `count` in all, for who shows a few. Until
         * the makers' colours are there it is the walls' own alone; `loaded` is called once they are. */
        samples(count: number, loaded: () => void): PaintSample[] {
            const wall = getStudio()?.walls[0];
            if (!wall) return [];
            load(loaded);
            const look = wallAppearance(wall);
            const others = popularByFamily(paints ?? []).filter(paint => paint.id !== look.paint && paint.hex !== look.color);
            return [{ id: look.paint, color: look.color, name: nameOf(wall), on: true },
                ...others.slice(0, count - 1).map(paint => ({ id: paint.id, color: paint.hex, name: paintLabel(paint).name, on: false }))];
        },
        /** Gives every wall a paint, as one undo step. */
        paintRoom(id: string) {
            const wall = getStudio()?.walls[0], paint = byId(id);
            if (wall && paint) editStudio(studio => paintWalls(studio, wall.id, { color: paint.hex, paint: id }, true));
        },
        /** Called on every selection change: until Paint is opened (its panel attached), there is nothing to draw or load. */
        render() {
            if (!body) { if (!root.isConnected) return; build(); }
            load(render, () => {
                built = '';
                body.replaceChildren(Object.assign(document.createElement('p'), { className: 'mp-empty', textContent: 'The colours could not load. Open Paint again to retry.' }));
            });
            render();
        },
    };
}
