import type { TargetZone } from '../../design/domain/wardrobe/material-choices';
import { finishLibrary } from './finish-library';
import { overlaysFronts, piecefronts } from '../domain/drawings/fronts';
import { hasDrawers } from '../../catalogue/domain/make/board-values';
import { getDecor, type BoardDecorSKU } from '../../catalogue/domain/materials/decor-catalog';
import { browseMaterials, materialFilters, type MaterialFilter } from '../../catalogue/domain/materials/material-browser';
import { chosenBoard } from '../../catalogue/domain/materials/material-stocks';
import { boardFinishZones, decorAllowedOnPiece, resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { isSingleBoardUnit } from '../../design/domain/kitchen/kitchen-units';
import { keepRowInPlace } from '../../kit/presentation/panel-rows';
import { translate } from '../../kit/presentation/i18n/language';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

/** The boards of a piece a person paints first. Inside is the carcass (drawer interiors and back panels follow it unless
 * set apart under More); a unit under a worktop adds its worktop, with its backsplash. Handles have their own panel. */
type PartId = 'fronts' | 'inside' | 'worktop';
const PARTS: readonly { id: PartId; title: string; zone: TargetZone }[] = [
  { id: 'fronts', title: 'Fronts', zone: 'fronts' }, { id: 'inside', title: 'Inside', zone: 'carcass' }, { id: 'worktop', title: 'Worktop', zone: 'worktop' },
];
/** Row titles, in the order a person looks: neutrals and woods first. */
const ROW_TITLES: Partial<Record<MaterialFilter, string>> = {
  neutral: 'White & grey', oak: 'Light wood', dark: 'Dark wood', color: 'Colours', stone: 'Stone & concrete', textile: 'Textile & linen',
  veneer: 'Real wood veneer', gloss: 'High gloss', metal: 'Metal', glass: 'Glass & mirror',
};
const ROW_ORDER: readonly MaterialFilter[] = ['neutral', 'oak', 'dark', 'color', 'stone', 'textile', 'veneer', 'gloss', 'metal', 'glass'];
/** A collapsed row shows this many samples (two lines of three); its count opens the whole family. */
const ROW_PREVIEW = 6;
const MAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/></svg>';

export interface MaterialPanelPorts {
  /** A decor on one part of the selected piece (that part only). */
  decor(zone: TargetZone, id: string): boolean;
  whole(id: string): boolean;
  /** Picks the pieces that take the shown part's finish (piece-picker.ts); absent or 1 piece: no Select. */
  pick?(part: { zone: TargetZone; id: string }): void;
  pieces(): number;
  /** The materials the business offers (its catalog's `materials`). */
  materials: readonly BoardDecorSKU[];
}

/**
 * The Finish panel's first screen: the boards of the piece (fronts, inside, a worktop), each showing its finish, and
 * large real samples grouped by type for the part chosen. A tap applies a sample at once. Search filters every family.
 */
export function createMaterialPanel(studioCtx: StudioContext, document: Document, ports: MaterialPanelPorts) {
  requireStudioCtx(studioCtx, 'createMaterialPanel');
  const panel = document.createElement('div');
  panel.className = 'mp';
  // The title row first: it stays at the top of the panel while it scrolls (decor-picker.css). Search opens in it, in the
  // title's place, with Cancel.
  panel.innerHTML = `<div class="mp-tools"><b class="mp-title">Finish</b>
    <input type="search" class="mp-search" placeholder="Egger, H1145, walnut" aria-label="Search finishes" enterkeyhint="search" hidden>
    <button type="button" class="mp-tool" data-mp-search aria-label="Search finishes" title="Search">${MAG}</button>
    <button type="button" class="mp-pick" data-mp-pick hidden>Select</button><button type="button" class="mp-cancel" data-mp-cancel hidden>Cancel</button></div>
    <div class="mp-head"><div class="mp-parts" role="tablist" aria-label="Part"></div></div>
    <button type="button" data-whole class="finish-whole">Apply to whole cabinet</button>
    <div class="finish-actions">
      <button type="button" data-shelf="all">All</button>
      <button type="button" data-shelf="recent">Recent</button>
      <button type="button" data-shelf="saved">Favorites</button>
    </div>
    <button type="button" class="mp-match" data-mp-match hidden><i aria-hidden="true"></i><span><b>Same as fronts</b><small></small></span></button>
    <div class="mp-body"></div>`;
  const $ = <T extends Element>(s: string) => panel.querySelector<T>(s)!;
  const parts = $<HTMLElement>('.mp-parts'), body = $<HTMLElement>('.mp-body'), search = $<HTMLInputElement>('.mp-search');
  const match = $<HTMLButtonElement>('[data-mp-match]');
  let part: PartId = 'fronts', design: EditorDesign | null = null, built = '';
  const open = new Set<string>();
  const library = finishLibrary(document);
  let shelf: 'all' | 'recent' | 'saved' = 'all', fronts = false, preferFronts = false;
  const whole = $<HTMLButtonElement>('[data-whole]');
  const reset = () => { shelf = 'all'; search.value = ''; open.delete('results'); };
  function signal(zone: TargetZone) {
    panel.dataset.zone = zone;
    panel.dataset.pulse = String(Number(panel.dataset.pulse ?? 0)+1);
  }
  function apply(zone: TargetZone, sku: BoardDecorSKU) {
    if (ports.decor(zone,sku.id) || currentDecor(zone) === sku.id) {
      library.remember(sku.id);
      signal(zone);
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
      signal('carcass'); panel.dataset.zone = 'whole';
    }
  };
  for (const p of PARTS) {
    const tile = document.createElement('button');
    tile.type = 'button'; tile.className = 'mp-part'; tile.dataset.part = p.id; tile.setAttribute('role', 'tab');
    tile.innerHTML = `<i aria-hidden="true"></i><span><small>${p.title}</small><b></b></span>`;
    tile.onclick = () => choose(p.id);
    parts.append(tile);
  }
  function choose(next: PartId) { if (next !== part) { part = next; signal(zoneOf()); render(true); } }
  const zoneOf = () => PARTS.find(p => p.id === part)!.zone;
  const currentDecor = (zone: TargetZone) => {
    const m = resolveMaterials(design ?? {}), field = { fronts: m.frontDecorId, carcass: m.carcassDecorId, worktop: m.worktopDecorId,
      backsplash: m.backsplashDecorId } as Partial<Record<TargetZone, string | undefined>>;
    // The board its card is: a piece can be cut from another thickness of it (`chosenBoard`).
    const id = field[zone];
    return id && chosenBoard(studioCtx, id);
  };
  const image = (sku: BoardDecorSKU) => sku.pbr.swatchUrl ?? sku.pbr.textureUrl;
  const paint = (pic: HTMLElement, sku: BoardDecorSKU | null) => {
    pic.style.backgroundColor = sku?.pbr.baseHex ?? '';
    pic.style.backgroundImage = sku && image(sku) ? `url("${image(sku)}")` : '';
  };
  function card(sku: BoardDecorSKU, zone: TargetZone) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'mp-card'; b.dataset.decorId = sku.id; b.dataset.decorZone = zone;
    b.title = `${sku.name} · ${sku.manufacturer} ${sku.code} ${sku.surfaceStructure}`;
    const pic = document.createElement('i'); pic.style.backgroundColor = sku.pbr.baseHex;
    const src = image(sku);
    if (src) { const img = document.createElement('img'); img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.src = src; pic.append(img); }
    const name = document.createElement('b'); name.textContent = sku.name;
    const code = document.createElement('small'); // Code and structure tell apart one decor in two finishes (U702 ST9, U702 PM); the maker is in the title and search.
    code.textContent = `${sku.code} ${sku.surfaceStructure}`;
    // The maker's code first, the name under it: every name starts on the same line across a row.
    b.append(pic, code, name);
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
  function row(key: string, title: string, items: readonly HTMLElement[], count = items.length, expandable = true) {
    const r = document.createElement('section'); r.className = 'mp-row'; r.dataset.row = key;
    const head = document.createElement('h4'); head.textContent = title;
    if (expandable && count > ROW_PREVIEW) {
      const more = document.createElement('button'); more.type = 'button'; more.className = 'mp-more';
      more.textContent = open.has(key) ? 'Less' : `${count} ›`;
      more.onclick = () => keepRowInPlace(body, key, () => { if (open.has(key)) open.delete(key); else open.add(key); replaceRow(key); });
      head.append(more);
    } else { const n = document.createElement('span'); n.textContent = String(count); head.append(n); }
    const cards = document.createElement('div'); cards.className = 'mp-cards' + (open.has(key) ? ' open' : '');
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
  /** One row of a zone's samples, its first ROW_PREVIEW until its count is opened. */
  const zoneRow = (key: string, title: string, zone: TargetZone, items: readonly BoardDecorSKU[]) =>
    row(key, title, (open.has(key) ? items : items.slice(0, ROW_PREVIEW)).map(s => card(s, zone)), items.length);
  const materials = ports.materials;
  const available = (zone: TargetZone) => design ? materials.filter(s => decorAllowedOnPiece(design!, zone, s)) : materials;
  function decorRows(zone: TargetZone) {
    const q = search.value.trim(), pool = available(zone);
    if (shelf !== 'all') {
      const found = library.items(shelf,browseMaterials(pool, zone, q, 'all', translate));
      const title = shelf === 'saved' ? 'Favorites' : 'Recently used';
      return found.length ? [row(shelf,title,found.map(s => card(s,zone)),found.length,false)]
        : [Object.assign(document.createElement('p'),{ className:'mp-empty', textContent:q ? 'No finishes match.' :
          shelf === 'saved' ? 'Tap the heart on a finish to save it here.' : 'Finishes used on this part will appear here.' })];
    }
    if (q) {
      const found = browseMaterials(pool, zone, q, 'all', translate);
      open.add('results');
      return found.length ? [row('results', 'Results', found.map(s => card(s, zone)), found.length, false)]
        : [Object.assign(document.createElement('p'), { className: 'mp-empty', textContent: 'No finishes match.' })];
    }
    // Every family the library has gets a row: those in ROW_ORDER first, any other after them, by the library's name.
    const families = [...ROW_ORDER, ...materialFilters.map(f => f.id).filter(id => id !== 'all' && !ROW_ORDER.includes(id))];
    const rows = families.flatMap(f => {
      const items = browseMaterials(pool, zone, '', f);
      return items.length ? [zoneRow(f, ROW_TITLES[f] ?? materialFilters.find(x => x.id === f)!.label, zone, items)] : [];
    });
    // The backsplash goes with the worktop.
    if (zone === 'worktop') { const splash = browseMaterials(available('backsplash'), 'backsplash', ''); if (splash.length) rows.push(zoneRow('backsplash', 'Backsplash', 'backsplash', splash)); }
    return rows;
  }
  /** Inside: one tap gives it the fronts' decor, when the carcass can take it. */
  function renderMatch() {
    const front = currentDecor('fronts'), sku = front ? getDecor(studioCtx, front) : null;
    const single = !!design && isSingleBoardUnit(design);
    match.hidden = single || !fronts || shelf !== 'all' || part !== 'inside' || !!search.value.trim() || !sku || !(sku.allowedZones as readonly string[]).includes('carcass');
    if (match.hidden || !sku) return;
    paint(match.querySelector('i')!, sku);
    match.querySelector('small')!.textContent = sku.name;
    const on = currentDecor('carcass') === sku.id;
    match.classList.toggle('on', on); match.setAttribute('aria-pressed', String(on));
  }
  /** What decides the rows listed: the part, whether it is a standalone board, the search and which rows are open. */
  const listed = () => [part, design && isSingleBoardUnit(design) ? 'board' : 'cab', search.value, [...open].join()].join('|');
  /** Rebuilds the samples for the part shown (only when something changed what is listed), then marks what is in use. */
  function render(rebuild = false) {
    if (!design) return;
    const zones = boardFinishZones(design), single = isSingleBoardUnit(design);
    const hasFronts = single ? zones.includes('fronts') : fronts;
    const hasInside = zones.includes('carcass'), worktop = zones.includes('worktop');
    const firstPart: PartId = hasFronts && (preferFronts || !hasInside) ? 'fronts' : hasInside ? 'inside' : 'worktop';
    if ((part === 'worktop' && !worktop) || (part === 'fronts' && !hasFronts) || (part === 'inside' && !hasInside)) part = firstPart;
    for (const tile of parts.querySelectorAll<HTMLElement>('[data-part]')) {
      const p = PARTS.find(x => x.id === tile.dataset.part)!;
      tile.hidden = (p.id === 'worktop' && !worktop) || (p.id === 'fronts' && !hasFronts) || (p.id === 'inside' && !hasInside);
      tile.querySelector('small')!.textContent = single && p.id !== 'worktop' ? 'Board' : p.id === 'inside' && !preferFronts ? 'Cabinet body' : p.title;
      tile.setAttribute('aria-selected', String(p.id === part));
      const id = currentDecor(p.zone), sku = id ? getDecor(studioCtx, id) : null;
      // A worktop nobody chose is drawn in plain stone (kitchen-run-renderer.ts).
      tile.querySelector('b')!.textContent = sku?.name ?? (p.zone === 'worktop' ? 'Plain stone' : '—');
      paint(tile.querySelector('i')!, sku);
    }
    const active = materials.find(s => s.id === currentDecor(zoneOf()));
    whole.hidden = single || part === 'worktop' || !active;
    whole.disabled = !active?.allowedZones.includes('carcass') || !active.allowedZones.includes('fronts');
    whole.textContent = whole.disabled ? 'Unavailable for the whole cabinet' : 'Apply to whole cabinet';
    for (const b of panel.querySelectorAll('[data-shelf]')) b.setAttribute('aria-pressed',String(b.getAttribute('data-shelf') === shelf));
    const zone = zoneOf(), key = listed();
    if (rebuild || key !== built) {
      built = key;
      body.replaceChildren(...decorRows(zone));
    }
    renderMatch();
    for (const b of body.querySelectorAll<HTMLElement>('.mp-card')) {
      const on = b.dataset.decorId === currentDecor(b.dataset.decorZone as TargetZone);
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    }
    const pick = $<HTMLButtonElement>('[data-mp-pick]'), pieces = ports.pieces();
    pick.hidden = !ports.pick || pieces < 2;
    pick.setAttribute('aria-label', `Choose the pieces that take this ${(single && part !== 'worktop' ? 'board' : PARTS.find(p => p.id === part)!.title.toLowerCase())} finish`);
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
  $<HTMLButtonElement>('[data-mp-pick]').onclick = () => {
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
      const wanted: PartId = preferFronts || !zones.includes('carcass') ? 'fronts' : 'inside';
      if (visible !== fronts || (single && part !== wanted)) { fronts = visible; part = wanted; signal(zoneOf()); }
      render();
    },
    enter() {
      reset();
      const zones = design ? boardFinishZones(design) : [];
      part = preferFronts || (zones.length && !zones.includes('carcass')) ? 'fronts' : 'inside';
      searching(false);
      signal(zoneOf());
    },
  };
}
