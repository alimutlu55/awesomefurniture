import { decorCatalog, getDecor, type BoardDecorSKU, type TargetZone } from '../../domain/materials/decor-catalog';
import { browseMaterials, materialFilters, type MaterialFilter } from '../../domain/materials/material-browser';
import { resolveMaterials } from '../../domain/materials/configured-materials';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { kitchenUnit } from '../../domain/kitchen/kitchen-units';
import { keepRowInPlace } from './panel-rows';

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
  decor(zone: TargetZone, id: string): void;
  /** Picks the pieces that take the shown part's finish (piece-picker.ts); absent or 1 piece: no Select. */
  pick?(part: { zone: TargetZone; id: string }): void;
  pieces(): number;
  /** Offered materials from the active catalog; defaults to the platform catalog. */
  materials?: readonly BoardDecorSKU[];
}

/**
 * The Finish panel's first screen: the boards of the piece (fronts, inside, a worktop), each showing its finish, and
 * large real samples grouped by type for the part chosen. A tap applies a sample at once. Search filters every family.
 */
export function createMaterialPanel(document: Document, ports: MaterialPanelPorts) {
  const panel = document.createElement('div');
  panel.className = 'mp';
  // The title row first: it stays at the top of the panel while it scrolls (decor-picker.css). Search opens in it, in the
  // title's place, with Cancel.
  panel.innerHTML = `<div class="mp-tools"><b class="mp-title">Finish</b>
    <input type="search" class="mp-search" placeholder="Egger, H1145, walnut" aria-label="Search finishes" enterkeyhint="search" hidden>
    <button type="button" class="mp-tool" data-mp-search aria-label="Search finishes" title="Search">${MAG}</button>
    <button type="button" class="mp-pick" data-mp-pick hidden>Select</button><button type="button" class="mp-cancel" data-mp-cancel hidden>Cancel</button></div>
    <div class="mp-head"><div class="mp-parts" role="tablist" aria-label="Part"></div></div>
    <button type="button" class="mp-match" data-mp-match hidden><i aria-hidden="true"></i><span><b>Same as fronts</b><small></small></span></button>
    <div class="mp-body"></div>`;
  const $ = <T extends Element>(s: string) => panel.querySelector<T>(s)!;
  const parts = $<HTMLElement>('.mp-parts'), body = $<HTMLElement>('.mp-body'), search = $<HTMLInputElement>('.mp-search');
  const match = $<HTMLButtonElement>('[data-mp-match]');
  let part: PartId = 'fronts', design: EditorDesign | null = null, built = '';
  const open = new Set<string>();
  for (const p of PARTS) {
    const tile = document.createElement('button');
    tile.type = 'button'; tile.className = 'mp-part'; tile.dataset.part = p.id; tile.setAttribute('role', 'tab');
    tile.innerHTML = `<i aria-hidden="true"></i><span><small>${p.title}</small><b></b></span>`;
    tile.onclick = () => choose(p.id);
    parts.append(tile);
  }
  function choose(next: PartId) { if (next !== part) { part = next; render(true); } }
  const zoneOf = () => PARTS.find(p => p.id === part)!.zone;
  const currentDecor = (zone: TargetZone) => {
    const m = resolveMaterials(design ?? {}), field = { fronts: m.frontDecorId, carcass: m.carcassDecorId, worktop: m.worktopDecorId,
      backsplash: m.backsplashDecorId } as Partial<Record<TargetZone, string | undefined>>;
    return field[zone];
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
    const name = document.createElement('b'); name.textContent = sku.name; name.setAttribute('translate', 'no');
    const code = document.createElement('small'); // Code and structure tell apart one decor in two finishes (U702 ST9, U702 PM); the maker is in the title and search.
    code.textContent = `${sku.code} ${sku.surfaceStructure}`;
    // The maker's code first, the name under it: every name starts on the same line across a row.
    b.append(pic, code, name);
    b.onclick = () => ports.decor(zone, sku.id);
    return b;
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
  const materials = ports.materials ?? decorCatalog;
  function decorRows(zone: TargetZone) {
    const q = search.value.trim();
    if (q) {
      const found = browseMaterials(materials, zone, q);
      open.add('results');
      return found.length ? [row('results', 'Results', found.map(s => card(s, zone)), found.length, false)]
        : [Object.assign(document.createElement('p'), { className: 'mp-empty', textContent: 'No finishes match.' })];
    }
    // Every family the library has gets a row: those in ROW_ORDER first, any other after them, by the library's name.
    const families = [...ROW_ORDER, ...materialFilters.map(f => f.id).filter(id => id !== 'all' && !ROW_ORDER.includes(id))];
    const rows = families.flatMap(f => {
      const items = browseMaterials(materials, zone, '', f);
      return items.length ? [zoneRow(f, ROW_TITLES[f] ?? materialFilters.find(x => x.id === f)!.label, zone, items)] : [];
    });
    // The backsplash goes with the worktop.
    if (zone === 'worktop') { const splash = browseMaterials(materials, 'backsplash', ''); if (splash.length) rows.push(zoneRow('backsplash', 'Backsplash', 'backsplash', splash)); }
    return rows;
  }
  /** Inside: one tap gives it the fronts' decor, when the carcass can take it. */
  function renderMatch() {
    const front = currentDecor('fronts'), sku = front ? getDecor(front) : null;
    match.hidden = part !== 'inside' || !!search.value.trim() || !sku || !(sku.allowedZones as readonly string[]).includes('carcass');
    if (match.hidden || !sku) return;
    paint(match.querySelector('i')!, sku);
    match.querySelector('small')!.textContent = sku.name;
    const on = currentDecor('carcass') === sku.id;
    match.classList.toggle('on', on); match.setAttribute('aria-pressed', String(on));
  }
  /** What decides the rows listed: the part, the search and which rows are open. */
  const listed = () => [part, search.value, [...open].join()].join('|');
  /** Rebuilds the samples for the part shown (only when something changed what is listed), then marks what is in use. */
  function render(rebuild = false) {
    if (!design) return;
    // Only units under a worktop (base units, fillers, end panels) show it; a tall or wall unit has none.
    const worktop = design.product === 'kitchen' && kitchenUnit(design.unit).worktop;
    for (const tile of parts.querySelectorAll<HTMLElement>('[data-part]')) {
      const p = PARTS.find(x => x.id === tile.dataset.part)!;
      tile.hidden = p.id === 'worktop' && !worktop;
      tile.setAttribute('aria-selected', String(p.id === part));
      const id = currentDecor(p.zone), sku = id ? getDecor(id) : null;
      // A worktop nobody chose is drawn in plain stone (kitchen-run-renderer.ts).
      tile.querySelector('b')!.textContent = sku?.name ?? (p.zone === 'worktop' ? 'Plain stone' : '—');
      paint(tile.querySelector('i')!, sku);
    }
    if (part === 'worktop' && !worktop) part = 'fronts';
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
    pick.setAttribute('aria-label', `Choose the pieces that take this ${PARTS.find(p => p.id === part)!.title.toLowerCase()} finish`);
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
  match.onclick = () => { const id = currentDecor('fronts'); if (id) ports.decor('carcass', id); };
  $<HTMLButtonElement>('[data-mp-pick]').onclick = () => {
    const zone = zoneOf(), id = design && currentDecor(zone);
    if (id && ports.pick) ports.pick({ zone, id });
  };
  return {
    element: panel,
    /** Shows the selected piece's finishes. */
    sync(next: EditorDesign) { design = next; render(); },
  };
}
