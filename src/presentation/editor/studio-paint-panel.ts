import { PAINT_BRANDS, popularPaints, loadPaints, paintLabel, searchPaints, type PaintBrandId, type PaintColour } from '../../domain/studio/paints/paint-catalogue';
import { PAINT_FAMILIES } from '../../domain/studio/paints/paint-family';
import { WALL_FINISHES, WALL_PAINTS, paintWalls, wallAppearance, type WallPaint } from '../../domain/studio/studio-paint';
import type { Studio, StudioWall, WallFinish } from '../../domain/studio/studio';
import type { RoomSelection } from '../viewport/studio-renderer';
import { keepRowInPlace } from './panel-rows';

interface PaintPanelPorts {
    document: Pick<Document, 'createElement'>;
    getStudio(): Studio | undefined;
    getSelection(): RoomSelection;
    editStudio(edit: (studio: Studio) => Studio | null): boolean;
    refresh(): void;
    listen(target: EventTarget, event: string, handler: (e: Event) => void): void;
}
type Scope = 'wall' | 'all';
/** A closed row shows two lines of three; an open one grows a page at a time, so a family of hundreds stays quick. */
const ROW_PREVIEW = 6, PAGE = 60;
const MAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/></svg>';

/**
 * Wall paint, laid out as the furniture's Finish panel: the title row with search, the walls the paint goes on (this wall
 * or all walls, each showing its colour), the makers and the sheen, then large samples grouped by colour family with
 * Popular first. A tap paints at once, one undo step. The makers' colours load the first time the panel opens.
 */
export function createStudioPaintPanel({ document, getStudio, getSelection, editStudio, refresh, listen }: PaintPanelPorts) {
    const root = document.createElement('div');
    root.className = 'wall-paint-panel paint-picker';
    let scope: Scope = 'wall', brand: PaintBrandId | 'all' = 'all', paints: readonly PaintColour[] | null = null, built = '';
    const open = new Set<string>(), shown = new Map<string, number>();
    const button = (cls: string, text: string, data: Record<string, string>) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text;
        Object.assign(b.dataset, data); return b;
    };
    const $ = <T extends Element>(s: string) => root.querySelector<T>(s)!;
    let parts: HTMLElement, body: HTMLElement, search: HTMLInputElement;
    /** The panel's controls, made the first time it opens (wiring them is wire(), below). */
    function build() {
        root.innerHTML = `<div class="mp"><div class="mp-tools"><b class="mp-title">Paint</b>
            <input type="search" class="mp-search" placeholder="Flügger, S1002-Y50R, sage" aria-label="Search paints" enterkeyhint="search" hidden>
            <button type="button" class="mp-tool" data-mp-search aria-label="Search paints" title="Search">${MAG}</button>
            <button type="button" class="mp-cancel" data-mp-cancel hidden>Cancel</button></div>
          <div class="mp-head"><div class="mp-parts" role="tablist" aria-label="Walls"></div>
            <div class="pp-chips" role="group" aria-label="Brand" data-paint-brands></div>
            <div class="pp-sheen"><span>Sheen</span><div class="pp-chips" role="group" aria-label="Sheen" data-paint-sheens></div></div></div>
          <div class="mp-body" aria-live="polite"></div></div>`;
        parts = $<HTMLElement>('.mp-parts'); body = $<HTMLElement>('.mp-body'); search = $<HTMLInputElement>('.mp-search');
        for (const [id, title] of [['wall', 'This wall'], ['all', 'All walls']] as const) {
            const tile = button('mp-part', '', { paintScope: id }); tile.setAttribute('role', 'tab');
            tile.innerHTML = `<i aria-hidden="true"></i><span><small>${title}</small><b></b></span>`;
            parts.append(tile);
        }
        $<HTMLElement>('[data-paint-brands]').append(button('mp-chip', 'All', { paintBrand: 'all' }),
            ...PAINT_BRANDS.map(b => button('mp-chip', b.name, { paintBrand: b.id })));
        $<HTMLElement>('[data-paint-sheens]').append(...WALL_FINISHES.map(f => button('mp-chip', f.name, { wallFinish: f.id })));
        wire();
    }

    const selected = () => { const s = getSelection(); return s?.kind === 'wall' ? getStudio()?.walls.find(w => w.id === s.id) : undefined; };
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
    /** The rows listed: Popular and every colour family for the brand chosen, or the search's results. */
    function sections(): { key: string; title: string; items: readonly PaintColour[] }[] {
        if (!paints) return [];
        const mine = brand === 'all' ? paints : paints.filter(p => p.brand === brand), q = search.value.trim();
        if (q) return [{ key: 'results', title: 'Results', items: searchPaints(mine, q) }];
        return [{ key: 'popular', title: 'Popular', items: popularPaints(mine) },
            ...PAINT_FAMILIES.map(f => ({ key: f.id, title: f.title, items: mine.filter(p => p.family === f.id) }))].filter(r => r.items.length);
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
        if (root.dataset.wall !== wall.id) { scope = 'wall'; root.dataset.wall = wall.id; }
        const look = wallAppearance(wall), walls = studio.walls.map(wallAppearance);
        const same = walls.every(w => w.color === look.color && w.paint === look.paint && w.finish === look.finish);
        for (const tile of parts.querySelectorAll<HTMLElement>('[data-paint-scope]')) {
            const all = tile.dataset.paintScope === 'all';
            tile.setAttribute('aria-selected', String(tile.dataset.paintScope === scope));
            tile.querySelector('b')!.textContent = all && !same ? `${new Set(walls.map(w => w.paint ?? w.color)).size} colours` : nameOf(wall);
            const pic = tile.querySelector('i')!;
            pic.style.background = all && !same ? `linear-gradient(90deg,${walls.slice(0, 4).map(w => w.color).join(',')})` : look.color;
        }
        for (const chip of root.querySelectorAll<HTMLElement>('[data-paint-brand]')) chip.classList.toggle('on', chip.dataset.paintBrand === brand);
        for (const chip of root.querySelectorAll<HTMLElement>('[data-wall-finish]')) {
            const on = chip.dataset.wallFinish === look.finish; chip.classList.toggle('on', on); chip.setAttribute('aria-pressed', String(on));
        }
        // Opening rows replaces them in place (replaceRow); only the brand, the search or the colours arriving list anew.
        const key = [brand, search.value, paints ? paints.length : 0].join('|');
        if (rebuild || key !== built) { built = key; body.replaceChildren(...rows()); }
        for (const b of body.querySelectorAll<HTMLElement>('.mp-card')) {
            const on = look.paint ? b.dataset.paintId === look.paint : b.dataset.paintColor === look.color;
            b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
        }
    }
    const paint = (change: WallPaint) => {
        const wall = selected();
        if (wall && editStudio(studio => paintWalls(studio, wall.id, change, scope === 'all'))) refresh();
        render();
    };
    function wire() {
        listen(root, 'click', e => {
            const target = (e.target as Element).closest<HTMLElement>('button');
            if (!target || !root.contains(target)) return;
            const d = target.dataset;
            if (d.paintId && d.paintColor) paint({ color: d.paintColor, paint: d.paintId });
            else if (d.wallFinish) paint({ finish: d.wallFinish as WallFinish });
            else if (d.paintScope) { scope = d.paintScope as Scope; render(); }
            else if (d.paintBrand) { brand = d.paintBrand as PaintBrandId | 'all'; open.clear(); shown.clear(); render(); }
            else if (d.paintRow) { const k = d.paintRow; keepRowInPlace(body, k, () => { if (open.delete(k)) shown.delete(k); else open.add(k); replaceRow(k); }); }
            else if (d.paintMore) { const k = d.paintMore; keepRowInPlace(body, k, () => { shown.set(k, (shown.get(k) ?? PAGE) + PAGE); replaceRow(k); }); }
        });
        // The magnifier only opens search; Cancel closes it (as in Finish).
        const tools = $<HTMLElement>('.mp-tools');
        const searching = (on: boolean) => {
            tools.classList.toggle('searching', on); search.hidden = !on; $<HTMLElement>('[data-mp-cancel]').hidden = !on;
            if (!on) { search.value = ''; shown.delete('results'); render(); }
        };
        $<HTMLButtonElement>('[data-mp-search]').onclick = () => { searching(true); search.focus({ preventScroll: true }); };
        $<HTMLButtonElement>('[data-mp-cancel]').onclick = () => searching(false);
        listen(search, 'input', () => { shown.delete('results'); render(); });
    }
    let requested = false;
    return {
        root,
        /** Called on every selection change: until Paint is opened (its panel attached), there is nothing to draw or load. */
        render() {
            if (!body) { if (!root.isConnected) return; build(); }
            if (!requested) {
                requested = true;
                loadPaints().then(all => { paints = all; render(); }, () => {
                    requested = false; built = '';
                    body.replaceChildren(Object.assign(document.createElement('p'), { className: 'mp-empty', textContent: 'The colours could not load. Open Paint again to retry.' }));
                });
            }
            render();
        },
    };
}
