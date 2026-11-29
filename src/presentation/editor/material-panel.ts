import { getDecor, type BoardDecorSKU, type TargetZone } from '../../domain/materials/decor-catalog';
import { browseMaterials, materialFilters, type MaterialFilter } from '../../domain/materials/material-browser';
import { resolveMaterials, type HandleFinish } from '../../domain/materials/configured-materials';
import { HANDLES, HANDLE_FINISH_DEFS, PUSH_TO_OPEN, resolveHandle, type HandleKind, type HandleSize } from '../../domain/wardrobe/handles';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { kitchenUnit } from '../../domain/kitchen/kitchen-units';

/** The parts of a piece a person paints first. Inside is the carcass (drawer interiors and back panels follow it unless
 * set apart under More); a kitchen adds its worktop. */
type PartId = 'fronts' | 'inside' | 'worktop' | 'handles';
const PARTS: readonly { id: PartId; title: string; zone?: TargetZone; kitchen?: boolean }[] = [
  { id: 'fronts', title: 'Fronts', zone: 'fronts' }, { id: 'inside', title: 'Inside', zone: 'carcass' },
  { id: 'worktop', title: 'Worktop', zone: 'worktop', kitchen: true }, { id: 'handles', title: 'Handles' },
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
const ROLL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h13v5H4zM17 5.5h3v6h-8.5v2.5M10.5 14h2v7h-2z"/></svg>';
/** How each handle style is drawn on its card (width × height in px, round for a knob); others draw as a bar. */
const HANDLE_ART: Partial<Record<HandleKind, readonly [number, number, boolean?]>> = {
  bar: [40, 6], knob: [12, 12, true], edge: [54, 4], recessed: [30, 10], profile: [60, 3], full: [6, 52],
};

export interface MaterialPanelPorts {
  /** A decor on one part of the selected piece (that part only). */
  decor(zone: TargetZone, id: string): void;
  handleFinish(finish: HandleFinish): void;
  handle(kind: HandleKind, size?: HandleSize): void;
  /** Paints every piece with the shown part's finish; absent or 1: no All. */
  everyPiece?(part: { zone: TargetZone; id: string } | { finish: HandleFinish; handle: HandleKind; size?: HandleSize | undefined }): void;
  pieces(): number;
}

/**
 * The Finish panel's first screen: the parts of the piece, each showing its finish, and large real samples grouped by
 * type for the part chosen. A tap applies a sample at once. Search filters every family at once.
 */
export function createMaterialPanel(document: Document, ports: MaterialPanelPorts) {
  const panel = document.createElement('div');
  panel.className = 'mp';
  panel.innerHTML = `<div class="mp-head"><div class="mp-parts" role="tablist" aria-label="Part"></div>
    <div class="mp-tools"><button type="button" class="mp-tool" data-mp-search aria-label="Search finishes" title="Search">${MAG}</button>
    <button type="button" class="mp-all" data-mp-all hidden>${ROLL}<b>All</b><small></small></button></div></div>
    <input type="search" class="mp-search" placeholder="Brand, code or colour: Egger, H1145, walnut" aria-label="Search finishes" hidden>
    <div class="mp-body"></div>`;
  const $ = <T extends Element>(s: string) => panel.querySelector<T>(s)!;
  const parts = $<HTMLElement>('.mp-parts'), body = $<HTMLElement>('.mp-body'), search = $<HTMLInputElement>('.mp-search');
  let part: PartId = 'fronts', design: EditorDesign | null = null, built = '';
  const open = new Set<string>();
  for (const p of PARTS) {
    const tile = document.createElement('button');
    tile.type = 'button'; tile.className = 'mp-part'; tile.dataset.part = p.id; tile.setAttribute('role', 'tab');
    // The leaf toolbar's handle action focuses the handle choice (front-actions.ts): it lands here and shows Handles.
    if (p.id === 'handles') tile.dataset.handle = 'kind';
    tile.innerHTML = `<i aria-hidden="true"></i><span><small>${p.title}</small><b></b></span>`;
    tile.onclick = () => choose(p.id);
    if (p.id === 'handles') tile.onfocus = () => choose('handles');
    parts.append(tile);
  }
  function choose(next: PartId) { if (next !== part) { part = next; render(true); } }
  const zoneOf = () => PARTS.find(p => p.id === part)?.zone;
  const currentDecor = (zone: TargetZone) => {
    const m = resolveMaterials(design ?? {}), field = { fronts: m.frontDecorId, carcass: m.carcassDecorId, worktop: m.worktopDecorId } as Partial<Record<TargetZone, string | undefined>>;
    return field[zone];
  };
  const image = (sku: BoardDecorSKU) => sku.pbr.swatchUrl ?? sku.pbr.textureUrl;
  function card(sku: BoardDecorSKU, zone: TargetZone) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'mp-card'; b.dataset.decorId = sku.id; b.dataset.decorZone = zone;
    b.title = `${sku.name} · ${sku.manufacturer} ${sku.code} ${sku.surfaceStructure}`;
    const pic = document.createElement('i'); pic.style.backgroundColor = sku.pbr.baseHex;
    const src = image(sku);
    if (src) { const img = document.createElement('img'); img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.src = src; pic.append(img); }
    const name = document.createElement('b'); name.textContent = sku.name; name.setAttribute('translate', 'no');
    const code = document.createElement('small'); code.textContent = `${sku.manufacturer} ${sku.code}`;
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
      more.onclick = () => { if (open.has(key)) open.delete(key); else open.add(key); render(true); };
      head.append(more);
    } else { const n = document.createElement('span'); n.textContent = String(count); head.append(n); }
    const cards = document.createElement('div'); cards.className = 'mp-cards' + (open.has(key) ? ' open' : '');
    cards.append(...items);
    r.append(head, cards);
    return r;
  }
  function decorRows(zone: TargetZone) {
    const q = search.value.trim();
    if (q) {
      const found = browseMaterials(zone, q);
      open.add('results');
      return found.length ? [row('results', 'Results', found.map(s => card(s, zone)), found.length, false)]
        : [Object.assign(document.createElement('p'), { className: 'mp-empty', textContent: 'No finishes match.' })];
    }
    // Every family the library has gets a row: those in ROW_ORDER first, any other after them, by the library's name.
    const families = [...ROW_ORDER, ...materialFilters.map(f => f.id).filter(id => id !== 'all' && !ROW_ORDER.includes(id))];
    return families.flatMap(f => {
      const items = browseMaterials(zone, '', f);
      if (!items.length) return [];
      const shown = open.has(f) ? items : items.slice(0, ROW_PREVIEW);
      return [row(f, ROW_TITLES[f] ?? materialFilters.find(x => x.id === f)!.label, shown.map(s => card(s, zone)), items.length)];
    });
  }
  function handleRows() {
    const m = resolveMaterials(design ?? {}), current = resolveHandle(m);
    const finishes = HANDLE_FINISH_DEFS.map(f => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mp-card mp-handle'; b.dataset.handleFinish = f.key;
      b.innerHTML = `<i class="mp-hpic" aria-hidden="true">${f.key === PUSH_TO_OPEN ? '<em>push</em>' : `<span style="background:${f.colour}"></span>`}</i><b></b>`;
      b.querySelector('b')!.textContent = f.key === PUSH_TO_OPEN ? 'Push to open' : f.name;
      b.onclick = () => ports.handleFinish(f.key);
      return b;
    });
    const colour = HANDLE_FINISH_DEFS.find(f => f.key === m.handleFinish)?.colour ?? '#242426';
    const styles = HANDLES.map(h => {
      const [w, ht, round] = HANDLE_ART[h.key] ?? [40, 6];
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mp-card mp-handle'; b.dataset.handleKind = h.key;
      b.innerHTML = `<i class="mp-hpic" aria-hidden="true"><span style="background:${colour};width:${w}px;height:${ht}px;border-radius:${round ? '50%' : '3px'}"></span></i><b></b>`;
      b.querySelector('b')!.textContent = h.name;
      b.disabled = current.none;
      b.onclick = () => ports.handle(h.key, current.size);
      return b;
    });
    const rows = [row('finish', 'Handle finish', finishes, finishes.length, false), row('style', 'Handle style', styles, styles.length, false)];
    const sizes = current.kind.sizes as readonly HandleSize[];
    if (sizes.length && !current.none) {
      const chips = sizes.map(size => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'mp-chip'; b.dataset.handleSize = String(size);
        b.textContent = size === 'full' ? 'Full height' : `${size} mm`;
        b.onclick = () => ports.handle(current.kind.key as HandleKind, size);
        return b;
      });
      rows.push(row('size', 'Size', chips, chips.length, false));
    }
    return rows;
  }
  /** Rebuilds the samples for the part shown (only when something changed what is listed), then marks what is in use. */
  function render(rebuild = false) {
    if (!design) return;
    // Only units under a worktop (base units, fillers, end panels) show it; a tall or wall unit has none.
    const kitchen = design.product === 'kitchen' && kitchenUnit(design.unit).worktop;
    for (const tile of parts.querySelectorAll<HTMLElement>('[data-part]')) {
      const p = PARTS.find(x => x.id === tile.dataset.part)!;
      tile.hidden = !!p.kitchen && !kitchen;
      tile.setAttribute('aria-selected', String(p.id === part));
      const pic = tile.querySelector('i')!, name = tile.querySelector('b')!;
      if (p.zone) {
        const id = currentDecor(p.zone), sku = id ? getDecor(id) : null;
        // A worktop nobody chose is drawn in plain stone (kitchen-run-renderer.ts).
        name.textContent = sku?.name ?? (p.zone === 'worktop' ? 'Plain stone' : '—');
        pic.style.backgroundColor = sku?.pbr.baseHex ?? '';
        pic.style.backgroundImage = sku && image(sku) ? `url("${image(sku)}")` : '';
      } else {
        const m = resolveMaterials(design), finish = HANDLE_FINISH_DEFS.find(f => f.key === m.handleFinish);
        const handle = resolveHandle(m);
        name.textContent = handle.none ? 'Push to open' : finish?.name ?? '';
        pic.style.backgroundImage = ''; pic.style.backgroundColor = '';
        pic.innerHTML = `<span style="background:${finish?.colour ?? '#242426'}"></span>`;
      }
    }
    if (part === 'worktop' && !kitchen) part = 'fronts';
    const zone = zoneOf(), key = [part, search.value, [...open].join(), part === 'handles' ? JSON.stringify(resolveMaterials(design)) : ''].join('|');
    if (rebuild || key !== built) {
      built = key;
      body.replaceChildren(...(zone ? decorRows(zone) : handleRows()));
    }
    const m = resolveMaterials(design), chosen = zone ? currentDecor(zone) : undefined, handle = resolveHandle(m);
    for (const b of body.querySelectorAll<HTMLElement>('.mp-card, .mp-chip')) {
      const on = b.dataset.decorId ? b.dataset.decorId === chosen : b.dataset.handleFinish ? b.dataset.handleFinish === m.handleFinish
        : b.dataset.handleKind ? b.dataset.handleKind === handle.kind.key : b.dataset.handleSize === String(handle.size);
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    }
    const all = $<HTMLButtonElement>('[data-mp-all]'), pieces = ports.pieces();
    all.hidden = !ports.everyPiece || pieces < 2;
    all.querySelector('small')!.textContent = String(pieces);
    all.setAttribute('aria-label', `Give all ${pieces} pieces this ${part === 'handles' ? 'handle' : 'finish'}`);
  }
  $<HTMLButtonElement>('[data-mp-search]').onclick = () => {
    search.hidden = !search.hidden;
    if (search.hidden) { search.value = ''; open.delete('results'); render(true); } else search.focus();
  };
  search.oninput = () => render(true);
  $<HTMLButtonElement>('[data-mp-all]').onclick = () => {
    if (!design || !ports.everyPiece) return;
    const zone = zoneOf(), m = resolveMaterials(design), handle = resolveHandle(m), id = zone && currentDecor(zone);
    if (zone && id) ports.everyPiece({ zone, id });
    else if (!zone) ports.everyPiece({ finish: m.handleFinish, handle: handle.kind.key as HandleKind, size: handle.size });
  };
  return {
    element: panel,
    /** Shows the selected piece's finishes. */
    sync(next: EditorDesign) { design = next; render(); },
  };
}
