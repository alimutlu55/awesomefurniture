import type { TargetZone } from '../../design/domain/wardrobe/material-choices';
import { finishLibrary } from './finish-library';
import { overlaysFronts, piecefronts } from '../domain/drawings/fronts';
import { hasDrawers } from '../../catalogue/domain/make/board-values';
import { finishWord, getDecor, swatchPicture, type BoardDecorSKU } from '../../catalogue/domain/materials/decor-catalog';
import { browseMaterials, materialFilters, type MaterialFilter } from '../../catalogue/domain/materials/material-browser';
import { chosenBoard } from '../../catalogue/domain/materials/material-stocks';
import { boardFinishZones, decorAllowedOnPiece, materialZoneFields, resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import type { DesignerPalette } from '../../catalogue/domain/materials/designer-palettes';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { isSingleBoardUnit } from '../../design/domain/kitchen/kitchen-units';
import { createFilteredFindBar } from '../../kit/presentation/find-bar';
import { icon } from '../../kit/presentation/editor-format.js';
import { createListPage } from '../../kit/presentation/list-page';
import { ROW_PREVIEW, keepRowInPlace, rowHead, samplesClass } from '../../kit/presentation/panel-rows';
import { about, lowCard, tabLine } from '../../kit/presentation/section-parts';
import { bindTabLine } from '../../kit/presentation/tab-line';
import { translate } from '../../kit/presentation/i18n/language';
import { drawerBoards } from '../domain/make/drawer-stock';
import { createPaletteRail } from './palette-rail';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

type PartId = 'whole' | 'fronts' | 'inside' | 'worktop' | 'drawers' | 'backing';
interface Part {
  readonly id: PartId;
  readonly title: string;
  /** The boards that take the finish, together; the first says which finishes are listed. */
  readonly zones: readonly [TargetZone, ...TargetZone[]];
  /** A sheet offers it: the boards a person paints first. Inside is the carcass (drawer interiors and back panels follow it
   * unless set apart under More); a unit under a worktop adds its worktop, with its backsplash. Handles have their own panel. */
  readonly inSheet: boolean;
}
/** What of a piece can be painted. Beside the room each has a tab, and there is no More. */
const PARTS: readonly Part[] = [
  { id: 'whole', title: 'All', zones: ['carcass', 'fronts'], inSheet: false },
  { id: 'fronts', title: 'Fronts', zones: ['fronts'], inSheet: true },
  { id: 'inside', title: 'Inside', zones: ['carcass'], inSheet: true },
  { id: 'worktop', title: 'Worktop', zones: ['worktop'], inSheet: true },
  { id: 'drawers', title: 'Drawers', zones: ['drawers'], inSheet: false },
  { id: 'backing', title: 'Back panels', zones: ['backing'], inSheet: false },
];
const partOf = (id: PartId) => PARTS.find(part => part.id === id)!;
const TILES = PARTS.filter(part => part.inSheet);
/** Row titles, in the order a person looks: neutrals and woods first. */
const ROW_TITLES: Partial<Record<MaterialFilter, string>> = {
  neutral: 'White & grey', oak: 'Light wood', dark: 'Dark wood', color: 'Colours', stone: 'Stone & concrete', textile: 'Textile & linen',
  veneer: 'Real wood veneer', gloss: 'High gloss', metal: 'Metal', glass: 'Glass & mirror',
};
const ROW_ORDER: readonly MaterialFilter[] = ['neutral', 'oak', 'dark', 'color', 'stone', 'textile', 'veneer', 'gloss', 'metal', 'glass'];
const MAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/></svg>';

export interface MaterialPanelPorts {
  /** A decor on one part of the selected piece (that part only). */
  decor(zone: TargetZone, id: string): boolean;
  whole(id: string): boolean;
  /** A designer's palette on the selected piece. */
  palette(id: string): boolean;
  /** The palettes the business can make. */
  palettes: readonly DesignerPalette[];
  /** Picks the pieces that take the shown part's finish (piece-picker.ts); absent or 1 piece: no Select. */
  pick?(part: { zone: TargetZone; id: string }): void;
  pieces(): number;
  /** The pieces a finish goes to when it is not the shown one's alone: only what they share is marked. Null: the shown one. */
  several(): readonly EditorDesign[] | null;
  /** The materials the business offers (its catalog's `materials`). */
  materials: readonly BoardDecorSKU[];
}

/**
 * The Finish panel's first screen: the boards of the piece (fronts, inside, a worktop), each showing its finish, and
 * large real samples grouped by type for the part chosen. A tap applies a sample at once. Search filters every family.
 * Beside the room it is a panel of the left bar (section-parts.ts): the search with its filter, a tab for each part with
 * the whole piece first, the palettes, and the same samples, each type of them with a page of its own (list-page.ts).
 */
export function createMaterialPanel(studioCtx: StudioContext, document: Document, ports: MaterialPanelPorts) {
  requireStudioCtx(studioCtx, 'createMaterialPanel');
  const panel = document.createElement('div');
  panel.className = 'mp';
  // The title row first: it stays at the top of the panel while it scrolls (decor-picker.css). Search opens in it, in the
  // title's place, with Cancel.
  panel.innerHTML = `<div class="mp-tools sheet-only"><b class="mp-title">Finish</b>
    <input type="search" class="mp-search" placeholder="Egger, H1145, walnut" aria-label="Search finishes" enterkeyhint="search" hidden>
    <button type="button" class="mp-tool" data-mp-search aria-label="Search finishes" title="Search">${MAG}</button>
    <button type="button" class="mp-pick" data-mp-pick hidden>Select</button><button type="button" class="mp-cancel" data-mp-cancel hidden>Cancel</button></div>
    <div class="bar-top bar-only"></div>
    <div class="mp-head sheet-only"><div class="mp-parts" role="tablist" aria-label="Part"></div></div>
    <button type="button" data-whole class="finish-whole sheet-only">Apply to whole cabinet</button>
    <div class="finish-actions sheet-only">
      <button type="button" data-shelf="all">All</button>
      <button type="button" data-shelf="recent">Recent</button>
      <button type="button" data-shelf="saved">Favorites</button>
    </div>
    <button type="button" class="mp-match bar-low" data-mp-match hidden><i aria-hidden="true"></i><span><b>Same as fronts</b><small></small></span></button>
    ${about('Same as the inside')}
    <p class="mp-only" hidden><span></span><button type="button" class="mp-chip">All finishes</button></p>
    <div class="mp-body"></div>
    <div data-mp-others hidden>${lowCard({ attributes: 'data-mp-give', art: icon('several'), title: 'Use it on other pieces', text: 'Choose them in the room' })}</div>`;
  const $ = <T extends Element>(s: string) => panel.querySelector<T>(s)!;
  /** It is a section of the left bar, not a sheet. */
  const beside = () => !!panel.closest('[data-left-bar]');
  const parts = $<HTMLElement>('.mp-parts'), body = $<HTMLElement>('.mp-body'), search = $<HTMLInputElement>('.mp-search');
  const match = $<HTMLButtonElement>('[data-mp-match]'), follows = $<HTMLElement>('.bar-about');
  /** Only the finishes something can be made in, asked for from there (`only`); `fresh` until the panel has opened on them. */
  let wanted: { readonly name: string; readonly takes: (sku: BoardDecorSKU) => boolean; fresh: boolean } | null = null;
  const only = $<HTMLElement>('.mp-only');
  let part = partOf('fronts'), design: EditorDesign | null = null, built = '';
  const open = new Set<string>();
  const library = finishLibrary(document);
  let shelf: 'all' | 'recent' | 'saved' = 'all', fronts = false, preferFronts = false;
  const whole = $<HTMLButtonElement>('[data-whole]');
  const find = createFilteredFindBar({ document, typed: () => render(true) }, { id: 'finish-filter', cleared: () => { shelf = 'all'; render(true); },
    fields: '<label class="bar-filter-one"><span>Show</span><select><option value="all">Everything</option><option value="recent">Recently used</option><option value="saved">Favorites</option></select></label>' });
  const kept = find.fields.querySelector('select')!;
  kept.onchange = () => { shelf = kept.value as typeof shelf; render(true); };
  const palettes = createPaletteRail({ studioCtx, document, palettes: ports.palettes, use: id => { if (ports.palette(id)) signal('whole'); } });
  const top = $<HTMLElement>('.bar-top');
  top.append(find.host);
  top.insertAdjacentHTML('beforeend', tabLine('Part', PARTS.map(({ id, title }) => ({ attributes: `data-finish-part="${id}"`, label: id === 'inside' ? 'Cabinet body' : title, on: false }))));
  body.before(palettes.host);
  bindTabLine(top.querySelector<HTMLElement>('.bar-tabs')!);
  const page = createListPage({ document, classes: 'mp-cards bar-cards three open', search: 'Search by name or code…', none: 'No finishes match.', page: 60, drawn: () => mark() });
  body.after(page.host);
  const tabs = panel.querySelectorAll<HTMLElement>('[data-finish-part]');
  for (const tab of tabs) tab.onclick = () => choose(partOf(tab.dataset.finishPart as PartId));
  const question = () => (beside() ? find.question() : search.value.trim());
  only.querySelector('button')!.onclick = () => { wanted = null; render(true); };
  const reset = () => { wanted = null; shelf = 'all'; search.value = ''; find.empty(); open.delete('results'); };
  /** Shows in the room which boards are meant (finish-focus.ts). */
  function signal(zone: TargetZone | 'whole') {
    panel.dataset.zone = zone;
    panel.dataset.pulse = String(Number(panel.dataset.pulse ?? 0)+1);
  }
  const means = ({ id, zones }: Part) => (id === 'whole' ? id : zones[0]);
  /** A sample of the rows goes on what is chosen; one of the backsplash, listed under the worktop, on that. */
  function apply(zone: TargetZone, sku: BoardDecorSKU) {
    const all = part.id === 'whole';
    if ((all ? ports.whole(sku.id) : ports.decor(zone, sku.id)) || worn(zone) === sku.id) {
      library.remember(sku.id);
      signal(all ? 'whole' : zone);
      if (shelf === 'recent') render(true);
    }
  }
  for (const button of panel.querySelectorAll<HTMLButtonElement>('[data-shelf]')) {
    button.onclick = () => { shelf = button.dataset.shelf as typeof shelf; render(true); };
  }
  whole.onclick = () => {
    const id = currentDecor(zoneOf());
    if (id && ports.whole(id)) {
      whole.textContent = '✓ Applied to whole cabinet';
      signal('whole');
    }
  };
  for (const p of TILES) {
    const tile = document.createElement('button');
    tile.type = 'button'; tile.className = 'mp-part'; tile.dataset.part = p.id; tile.setAttribute('role', 'tab');
    tile.innerHTML = `<i aria-hidden="true"></i><span><small>${p.title}</small><b></b></span>`;
    tile.onclick = () => choose(p);
    parts.append(tile);
  }
  function choose(next: Part) { if (next !== part) { part = next; signal(means(next)); render(true); } }
  const zoneOf = () => part.zones[0];
  const decorOf = (piece: Partial<EditorDesign>, zone: TargetZone) => {
    // The board its card is: a piece can be cut from another thickness of it (`chosenBoard`).
    const id = resolveMaterials(piece)[materialZoneFields[zone]];
    return id && chosenBoard(studioCtx, id);
  };
  const currentDecor = (zone: TargetZone) => decorOf(design ?? {}, zone);
  /** The pieces a finish goes to. */
  const pieces = (): readonly EditorDesign[] => ports.several() ?? (design ? [design] : []);
  /** What the boards of a sample's row are cut from: all of them, where the whole piece is chosen, and in every piece that has
   * them. Undefined where they differ. */
  function worn(zone: TargetZone): string | undefined {
    const zones = part.zones.includes(zone) ? part.zones : [zone];
    const boards = new Set(pieces().flatMap(piece => { const has = boardFinishZones(piece); return zones.filter(one => has.includes(one)).map(one => decorOf(piece, one)); }));
    return boards.size === 1 ? [...boards][0] : undefined;
  }
  const paint = (pic: HTMLElement, sku: BoardDecorSKU | null) => {
    pic.style.backgroundColor = sku?.pbr.baseHex ?? '';
    pic.style.backgroundImage = sku && swatchPicture(sku) ? `url("${swatchPicture(sku)}")` : '';
  };
  function card(sku: BoardDecorSKU, zone: TargetZone) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'mp-card bar-card'; b.dataset.decorId = sku.id; b.dataset.decorZone = zone;
    b.title = `${sku.name} · ${sku.manufacturer} ${sku.code} ${sku.surfaceStructure}`;
    const pic = document.createElement('i'); pic.className = 'bar-pic'; pic.style.backgroundColor = sku.pbr.baseHex;
    const src = swatchPicture(sku);
    if (src) { const img = document.createElement('img'); img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.src = src; pic.append(img); }
    const name = document.createElement('b'); name.textContent = sku.name;
    const code = document.createElement('small'); // Code and structure tell apart one decor in two finishes (U702 ST9, U702 PM); the maker is in the title and search.
    code.textContent = `${sku.code} ${sku.surfaceStructure}`;
    // The maker's code first, the name under it: every name starts on the same line across a row.
    b.append(pic, code, name);
    const word = twins.has(sku.name) && finishWord(sku);
    if (word) b.append(Object.assign(document.createElement('small'), { className: 'mp-finish', textContent: word }));
    b.onclick = () => apply(zone,sku);
    const wrap = document.createElement('div'), star = document.createElement('button');
    wrap.className = 'finish-sample'; star.type = 'button'; star.dataset.saveFinish = sku.id;
    star.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 21 3.8 13C-3 5.7 6.7-1 12 6 17.3-1 27 5.7 20.2 13Z"/></svg>';
    const mark = () => {
      const saved = library.has(sku.id);
      star.setAttribute('aria-pressed',String(saved));
      star.setAttribute('aria-label',(saved ? 'Remove from favorites: ' : 'Add to favorites: ')+sku.name+' · '+sku.surfaceStructure);
    };
    mark();
    star.onclick = () => { library.toggle(sku.id); if (shelf === 'saved') render(true); else mark(); };
    wrap.append(b,star);
    return wrap;
  }
  /** A row of samples. `opens`: its See all, for a row that has more of them. */
  function row(key: string, title: string, items: readonly HTMLElement[], count = items.length, opens?: () => void) {
    const r = document.createElement('section'); r.className = 'mp-row'; r.dataset.row = key;
    const head = rowHead(document, title, count, open.has(key), opens ? 'data-row-opens' : ''), more = head.querySelector<HTMLElement>('[data-row-opens]');
    if (more) more.onclick = () => { if (beside()) opens!(); else keepRowInPlace(body, key, () => { if (open.has(key)) open.delete(key); else open.add(key); replaceRow(key); }); };
    const cards = document.createElement('div'); cards.className = samplesClass(open.has(key) || !opens);
    cards.append(...items);
    r.append(head, cards);
    return r;
  }
  /** Opening or closing a row replaces that row only: the others keep their cards, and with them the sizes the browser
   * remembers for cards drawn off screen (content-visibility in decor-picker.css). Rebuilding them all let the rows above
   * fall back to their placeholder height, and the panel jumped (Safari keeps no scroll anchor to hide it). */
  function replaceRow(key: string) {
    const old = body.querySelector<HTMLElement>(`:scope > [data-row="${key}"]`), fresh = decorRows(zoneOf()).find(r => r.dataset.row === key);
    if (!old || !fresh) { render(true); return; }
    old.replaceWith(fresh); built = listed(); render();
  }
  /** One row of a zone's samples, the `family` of them: its first ones, until it is opened. */
  const zoneRow = (key: string, title: string, zone: TargetZone, family: MaterialFilter) => {
    const items = browseMaterials(available(zone), zone, '', family);
    return items.length ? [row(key, title, (open.has(key) ? items : items.slice(0, ROW_PREVIEW)).map(s => card(s, zone)), items.length, () => {
      page.open(title, question => browseMaterials(available(zone), zone, question, family, translate).map(sku => () => card(sku, zone)),
        () => body.querySelector<HTMLElement>(`[data-row="${key}"] [data-row-opens]`));
    })] : [];
  };
  const materials = ports.materials;
  /** The names that stand for one colour in two finishes: those say which is which. */
  const surfaces = new Map<string, Set<string>>();
  for (const sku of materials) surfaces.set(sku.name, (surfaces.get(sku.name) ?? new Set()).add(sku.surfaceStructure));
  const twins = new Set([...surfaces].filter(([, kinds]) => kinds.size > 1).map(([name]) => name));
  /** What a board of the piece can be cut from. A drawer's box: what the piece's own runners take. */
  const stock = (zone: TargetZone) => cuttable(zone).filter(sku => !wanted || wanted.takes(sku));
  const cuttable = (zone: TargetZone) => !design ? materials : zone === 'drawers' ? drawerBoards(studioCtx, design, materials) : materials.filter(s => decorAllowedOnPiece(design!, zone, s));
  /** What is listed for a zone. Of the whole piece, only what each of its boards can be cut from. */
  const available = (zone: TargetZone) => (part.zones.includes(zone) ? part.zones.slice(1) : []).reduce<readonly BoardDecorSKU[]>(
    (boards, other) => boards.filter(sku => (sku.allowedZones as readonly TargetZone[]).includes(other)), stock(zone));
  function decorRows(zone: TargetZone) {
    const q = question(), pool = available(zone);
    if (shelf !== 'all') {
      const found = library.items(shelf,browseMaterials(pool, zone, q, 'all', translate));
      const title = shelf === 'saved' ? 'Favorites' : 'Recently used';
      return found.length ? [row(shelf,title,found.map(s => card(s,zone)))]
        : [Object.assign(document.createElement('p'),{ className:'mp-empty', textContent:q ? 'No finishes match.' :
          shelf === 'saved' ? 'Tap the heart on a finish to save it here.' : 'Finishes used on this part will appear here.' })];
    }
    if (q) {
      const found = browseMaterials(pool, zone, q, 'all', translate);
      open.add('results');
      return found.length ? [row('results', 'Results', found.map(s => card(s, zone)))]
        : [Object.assign(document.createElement('p'), { className: 'mp-empty', textContent: 'No finishes match.' })];
    }
    // Every family the library has gets a row: those in ROW_ORDER first, any other after them, by the library's name.
    const families = [...ROW_ORDER, ...materialFilters.map(f => f.id).filter(id => id !== 'all' && !ROW_ORDER.includes(id))];
    const rows = families.flatMap(f => zoneRow(f, ROW_TITLES[f] ?? materialFilters.find(x => x.id === f)!.label, zone, f));
    // The backsplash goes with the worktop.
    if (zone === 'worktop') rows.push(...zoneRow('backsplash', 'Backsplash', 'backsplash', 'all'));
    return rows;
  }
  /** Inside: one tap gives it the fronts' decor, when the carcass can take it. */
  function renderMatch() {
    const front = currentDecor('fronts'), sku = front ? getDecor(studioCtx, front) : null;
    const single = !!design && isSingleBoardUnit(design);
    match.hidden = single || !fronts || shelf !== 'all' || part.id !== 'inside' || !!question() || !sku || !(sku.allowedZones as readonly string[]).includes('carcass');
    if (match.hidden || !sku) return;
    paint(match.querySelector('i')!, sku);
    match.querySelector('small')!.textContent = sku.name;
    const on = currentDecor('carcass') === sku.id;
    match.classList.toggle('on', on); match.setAttribute('aria-pressed', String(on));
  }
  /** The piece has these boards, and they are painted here. */
  function offers({ id, zones, inSheet }: Part) {
    if (!design || !(inSheet || beside())) return false;
    const there = boardFinishZones(design), single = isSingleBoardUnit(design);
    return zones.every(zone => there.includes(zone)) && (single ? inSheet : id !== 'fronts' || fronts);
  }
  /** What is painted first: the whole piece beside the room; in a sheet its fronts, where it has doors. */
  const first = () => ([partOf('whole'), ...(preferFronts ? [partOf('fronts')] : []), partOf('inside'), partOf('fronts')].find(offers) ?? partOf('worktop'));
  /** What decides the rows listed: the part, whether it is a standalone board, the search and which rows are open. */
  const listed = () => [part.id, design && isSingleBoardUnit(design) ? 'board' : 'cab', question(), [...open].join()].join('|');
  /** Marks what is in use among the samples. */
  function mark() {
    const now = new Map<string | undefined, string | undefined>();
    for (const b of panel.querySelectorAll<HTMLElement>('.mp-card')) {
      const { decorZone, decorId } = b.dataset;
      if (!now.has(decorZone)) now.set(decorZone, worn(decorZone as TargetZone));
      const on = now.get(decorZone) === decorId;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    }
  }
  /** Rebuilds the samples for the part shown (only when something changed what is listed), then marks what is in use. */
  function render(rebuild = false) {
    if (!design) return;
    const single = isSingleBoardUnit(design);
    if (!offers(part)) part = first();
    for (const tile of parts.querySelectorAll<HTMLElement>('[data-part]')) {
      const p = partOf(tile.dataset.part as PartId), zone = p.zones[0];
      tile.hidden = !offers(p);
      tile.querySelector('small')!.textContent = single && p.id !== 'worktop' ? 'Board' : p.id === 'inside' && !preferFronts ? 'Cabinet body' : p.title;
      tile.setAttribute('aria-selected', String(p === part));
      const id = currentDecor(zone), sku = id ? getDecor(studioCtx, id) : null;
      // A worktop nobody chose is drawn in plain stone (kitchen-run-renderer.ts).
      tile.querySelector('b')!.textContent = sku?.name ?? (zone === 'worktop' ? 'Plain stone' : '—');
      paint(tile.querySelector('i')!, sku);
    }
    for (const tab of tabs) {
      const p = partOf(tab.dataset.finishPart as PartId);
      tab.hidden = !offers(p);
      tab.setAttribute('aria-pressed', String(p === part));
    }
    only.hidden = !wanted;
    if (wanted) only.querySelector('span')!.textContent = `Finishes for ${wanted.name}`;
    kept.value = shelf;
    find.show('Search by name or code…', shelf !== 'all');
    palettes.render(design, pieces(), part.id === 'whole' && shelf === 'all' && !question());
    const active = materials.find(s => s.id === currentDecor(zoneOf()));
    whole.hidden = single || part.id === 'worktop' || !active;
    whole.disabled = !active?.allowedZones.includes('carcass') || !active.allowedZones.includes('fronts');
    whole.textContent = whole.disabled ? 'Unavailable for the whole cabinet' : 'Apply to whole cabinet';
    for (const b of panel.querySelectorAll('[data-shelf]')) b.setAttribute('aria-pressed',String(b.getAttribute('data-shelf') === shelf));
    const zone = zoneOf(), key = listed();
    if (rebuild || key !== built) {
      built = key;
      body.replaceChildren(...decorRows(zone));
      page.refresh();
    }
    renderMatch();
    follows.hidden = !!currentDecor(zone) || zone === 'worktop';
    mark();
    const pick = $<HTMLButtonElement>('[data-mp-pick]');
    pick.hidden = !ports.pick || ports.pieces() < 2;
    pick.setAttribute('aria-label', `Choose the pieces that take this ${(single && part.id !== 'worktop' ? 'board' : part.title.toLowerCase())} finish`);
    $<HTMLElement>('[data-mp-others]').hidden = pick.hidden || part.id === 'whole' || !currentDecor(zone);
  }
  // The magnifier only opens search (a second tap, or a repeated click on a phone, never closes it); Cancel closes it.
  const tools = $<HTMLElement>('.mp-tools');
  const searching = (on: boolean) => {
    tools.classList.toggle('searching', on);
    search.hidden = !on; $<HTMLElement>('[data-mp-cancel]').hidden = !on;
    if (!on) { search.value = ''; open.delete('results'); render(true); }
  };
  $<HTMLButtonElement>('[data-mp-search]').onclick = () => { searching(true); search.focus({ preventScroll: true }); };
  $<HTMLButtonElement>('[data-mp-cancel]').onclick = () => searching(false);
  search.oninput = () => render(true);
  match.onclick = () => { const sku = materials.find(s => s.id === currentDecor('fronts')); if (sku) apply('carcass',sku); };
  for (const button of panel.querySelectorAll<HTMLElement>('[data-mp-pick], [data-mp-give]')) button.onclick = () => {
    const zone = zoneOf(), id = design && currentDecor(zone);
    if (id && ports.pick) ports.pick({ zone, id });
  };
  return {
    element: panel,
    /** Shows the selected piece's finishes. */
    sync(next: EditorDesign) {
      design = next;
      const zones = boardFinishZones(next), single = isSingleBoardUnit(next);
      const doors = (next.doors !== 'none' || overlaysFronts(next)) &&
        piecefronts(studioCtx, next).fronts.some(f => f.type && !f.own && !f.decorId);
      const visible = single ? zones.includes('fronts') : doors || hasDrawers(next);
      preferFronts = single ? zones.includes('fronts') : doors;
      const wanted = first();
      if (visible !== fronts || (single && part !== wanted)) { fronts = visible; part = wanted; signal(means(part)); }
      render();
    },
    /** Opens on the fronts, with only the finishes `takes` allows: what the style called `name` is made in. */
    only(name: string, takes: (sku: BoardDecorSKU) => boolean) {
      reset();
      wanted = { name, takes, fresh: true };
      part = partOf('fronts');
      render(true);
    },
    enter() {
      if (wanted?.fresh) { wanted.fresh = false; signal(means(part)); return; }
      reset();
      part = first();
      searching(false);
      signal(means(part));
    },
  };
}
