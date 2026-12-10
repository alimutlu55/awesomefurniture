import { frontStyle, resolveFronts, type FrontStyle, type LeafHandleOverride } from '../../domain/wardrobe/front-styles';
import { PUSH_TO_OPEN, handleOnEdge, resolveLeafHandle, type HandleDef, type HandleKind, type HandleSize } from '../../domain/wardrobe/handles';
import { cabinetDoorLeaves } from '../../domain/wardrobe/door-layout';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import { leafKey as makeLeafKey } from '../../domain/wardrobe/front-styles';
import { resolveMaterials, type HandleFinish } from '../../domain/materials/configured-materials';
import { getDecor } from '../../domain/materials/decor-catalog';
import { browseMaterials, type MaterialFilter } from '../../domain/materials/material-browser';
import type { BoardDecorSKU } from '../../domain/materials/decor-types';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import type { CatalogPort } from '../../domain/catalog/catalog-port';

/** The materials the business offers (B68): every list below is drawn from these, never from every known one. */
const offeredDecors = (catalog: CatalogPort): readonly BoardDecorSKU[] => catalog.offered('materials').map(entry => entry.item);
/** The decor saved on the piece, offered or not (D3), for showing it as the current choice. */
const decorOf = (id: string): BoardDecorSKU | undefined => { try { return getDecor(id); } catch { return undefined; } };
/** `skus` with the current decor first when the business no longer offers it, so a saved choice still shows as chosen. */
const withCurrent = (skus: readonly BoardDecorSKU[], currentId: string, fits: (sku: BoardDecorSKU) => boolean): readonly BoardDecorSKU[] => {
  if (skus.some(sku => sku.id === currentId)) return skus;
  const current = decorOf(currentId);
  return current && fits(current) ? [current, ...skus] : skus;
};
const HANDLE_ART: Partial<Record<HandleKind, readonly [number, number, boolean?]>> = {
  bar: [40, 6], knob: [12, 12, true], edge: [54, 4], recessed: [30, 10], profile: [60, 3], full: [6, 52],
};

/** Same illustrated door-style SVGs as `door-style-picker.ts`. */
const STYLE_ART: Record<FrontStyle, string> = {
  slab: '<path d="M11 3h24v38H11z"/><path d="M30 19v6"/>',
  shaker: '<path d="M11 3h24v38H11z"/><path d="M15.5 7.5h15v29h-15z"/><path d="M30 19v6" stroke-width="1.4"/>',
  profiled: '<path d="M11 3h24v38H11z"/><rect x="13.5" y="5.5" width="19" height="33" rx="2.5"/><rect x="15.5" y="7.5" width="15" height="29" rx="1.5"/>',
  rail: '<path d="M11 3h24v38H11z"/><path d="M11 7.5h24" stroke-width="2.2"/>',
};

const TYPE_ART = {
  solid: '<rect x="11" y="3" width="24" height="38" fill="#c7b9a4" stroke="#77736c"/><path d="M30 19v6" stroke="#5d5850" stroke-width="1.4"/>',
  glass: '<rect x="11" y="3" width="24" height="38" fill="#d7e7f2" stroke="#77736c"/><path d="M16 11l10 10M19 26l9 9" stroke="#ffffff" stroke-width="1.3"/>',
  mirror: '<rect x="11" y="3" width="24" height="38" fill="#dfe4e8" stroke="#77736c"/><path d="M15 9l14 14M17 22l12 12" stroke="#ffffff" stroke-width="1.5"/>',
} as const;

const ROW_TITLES: Partial<Record<MaterialFilter, string>> = {
  neutral: 'White & grey', oak: 'Light wood', dark: 'Dark wood', color: 'Colours',
  stone: 'Stone & concrete', textile: 'Textile & linen', veneer: 'Real wood veneer',
  gloss: 'High gloss', metal: 'Metal',
};
const SOLID_ROW_ORDER: readonly MaterialFilter[] = ['neutral', 'oak', 'dark', 'color', 'stone', 'textile', 'veneer', 'gloss', 'metal'];
const ROW_PREVIEW = 6;

type LeafDoorType = 'solid' | 'glass' | 'mirror';

const isMirrorSku = (sku: { readonly construction?: string | undefined; readonly glassStyle?: string | undefined; readonly name: string; readonly id: string }) =>
  sku.construction === 'mirror' || !!sku.glassStyle?.endsWith('mirror') || /mirror/i.test(sku.name + sku.id);

function leafDoorType(design: EditorDesign, leafKey: string): LeafDoorType {
  const decorId = design.fronts?.leaves?.[leafKey]?.decor ?? resolveMaterials(design).frontDecorId;
  const decor = (() => { try { return getDecor(decorId); } catch { return undefined; } })();
  if (decor?.category !== 'glass_mirror') return design.doors === 'glass' ? 'glass' : 'solid';
  return isMirrorSku(decor) ? 'mirror' : 'glass';
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

const scopeBar = (own: boolean, noun = 'this door') =>
  `<div class="lp-bar"><span>${own ? `Custom for ${noun}` : 'Using cabinet default'}</span>`
  + `${own ? '<button type="button" class="lp-reset" data-leaf-reset>Use default</button>' : ''}</div>`;

const decorCardHtml = (sku: BoardDecorSKU, currentId: string, dataAttr: string) => {
  const on = currentId === sku.id;
  const media = sku.pbr.swatchUrl ? `<img src="${esc(sku.pbr.swatchUrl)}" alt="" loading="lazy">` : '';
  return `<button type="button" class="mp-card${on ? ' on' : ''}" ${dataAttr}="${esc(sku.id)}" aria-pressed="${on}">`
    + `<i style="background:${sku.pbr.baseHex}">${media}</i><small>${esc(sku.manufacturer ?? '')}</small><b>${esc(sku.name)}</b></button>`;
};

/** A row holding the current decor alone when the business does not offer it for `zone` (D3: a saved choice still shows,
 * chosen), else nothing. */
const currentRow = (decors: readonly BoardDecorSKU[], zone: 'fronts' | 'drawers', currentId: string, cardHtml: (sku: BoardDecorSKU) => string) => {
  if (browseMaterials(decors, zone).some(sku => sku.id === currentId)) return '';
  const current = decorOf(currentId);
  return current ? `<section class="mp-row" data-row="current"><div class="mp-rowhead"><h4>Current</h4></div><div class="mp-cards">${cardHtml(current)}</div></section>` : '';
};

/** Native `#left` drawer panel for one door leaf's Type (Solid / Glass / Mirror) and Style (Slab / Shaker / Profiled / Handle rail). */
export function leafStylePopover(
  doc: Pick<Document, 'createElement'>,
  design: EditorDesign,
  leafKey: string,
  setLeafStyle: (key: string, style: FrontStyle | null) => boolean,
  setLeafDecor: (key: string, decorId: string | null) => boolean,
  catalog: CatalogPort,
): HTMLElement {
  const wrap = doc.createElement('div');
  wrap.className = 'leaf-panel';
  wrap.dataset.leafStyle = leafKey;

  const allGlazing = browseMaterials(offeredDecors(catalog), 'fronts', '', 'glass');
  const offeredStyles = catalog.offered('front-styles').map(entry => entry.item);
  const glassSkus = allGlazing.filter(s => !isMirrorSku(s));
  const mirrorSkus = allGlazing.filter(s => isMirrorSku(s));
  const defaultGlassId = glassSkus[0]?.id;
  const defaultMirrorId = mirrorSkus[0]?.id;

  const render = () => {
    const entry = design.fronts?.leaves?.[leafKey];
    const ownStyle = entry?.style;
    const ownDecor = entry?.decor;
    const activeStyle = ownStyle ?? resolveFronts(design).style;
    const decorId = ownDecor ?? resolveMaterials(design).frontDecorId;
    const decor = (() => { try { return getDecor(decorId); } catch { return undefined; } })();
    const activeType = leafDoorType(design, leafKey);
    const isSolid = activeType === 'solid';
    const styleDef = frontStyle(activeStyle)!;
    const incompatible = isSolid && decor && !(styleDef.decors as readonly string[]).includes(decor.category);

    const typeCards = ([
      ['solid', 'Solid'],
      ['glass', 'Glass'],
      ['mirror', 'Mirror'],
    ] as const).map(([key, label]) => {
      const on = activeType === key;
      return `<button type="button" class="${on ? 'on' : ''}" data-leaf-type="${key}" aria-pressed="${on}">`
        + `<span class="door-art"><svg viewBox="0 0 46 44" fill="none" stroke-width="1">${TYPE_ART[key]}</svg></span><span>${label}</span></button>`;
    }).join('');

    const styleSection = isSolid
      ? '<div class="door-hang"><span>Door style</span></div>'
        + `<div class="door-grid door-styles" role="group" aria-label="Door style">${(offeredStyles.some(s => s.key === activeStyle) ? offeredStyles : [styleDef, ...offeredStyles]).map(s => {
          const on = activeStyle === s.key;
          return `<button type="button" class="${on ? 'on' : ''}" data-style-key="${s.key}" aria-pressed="${on}">`
            + `<span class="door-art"><svg viewBox="0 0 46 44" fill="none" stroke="#77736c" stroke-width="1">${(STYLE_ART as Readonly<Record<string, string>>)[s.key] ?? STYLE_ART.slab}</svg></span><span>${esc(s.name)}</span></button>`;
        }).join('')}</div>`
        + `<p class="door-style-note"${incompatible ? '' : ' hidden'}>This style is not made in the current decor. Choose another in Material; until then this door renders as a slab.</p>`
      : '';

    const typeSkus = activeType === 'glass' ? withCurrent(glassSkus, decorId, s => s.category === 'glass_mirror' && !isMirrorSku(s))
      : activeType === 'mirror' ? withCurrent(mirrorSkus, decorId, isMirrorSku) : [];
    const finishTitle = activeType === 'mirror' ? 'Mirror finish' : 'Glass finish';
    const finishStrip = typeSkus.length > 0
      ? `<div class="door-hang"><span>${finishTitle}</span></div><div class="mp-cards">${typeSkus.map(sku => {
          const on = decorId === sku.id;
          const media = sku.pbr.swatchUrl ? `<img src="${esc(sku.pbr.swatchUrl)}" alt="" loading="lazy">` : '';
          return `<button type="button" class="mp-card${on ? ' on' : ''}" data-leaf-glass-id="${esc(sku.id)}" aria-pressed="${on}">`
            + `<i style="background:${sku.pbr.baseHex}">${media}</i><small>${esc(sku.manufacturer ?? '')}</small><b>${esc(sku.name)}</b></button>`;
        }).join('')}</div>`
      : '';

    wrap.innerHTML = scopeBar(!!ownStyle || !isSolid)
      + '<div class="door-hang"><span>Door type</span></div>'
      + `<div class="door-grid" role="group" aria-label="Door type">${typeCards}</div>`
      + styleSection
      + finishStrip;

    wrap.querySelector<HTMLButtonElement>('[data-leaf-reset]')?.addEventListener('click', () => {
      setLeafStyle(leafKey, null);
      if (!isSolid) setLeafDecor(leafKey, null);
      render();
    });
    for (const b of wrap.querySelectorAll<HTMLButtonElement>('[data-leaf-type]')) {
      b.onclick = () => {
        const t = b.dataset.leafType as LeafDoorType;
        if (t === activeType) return;
        const mats = resolveMaterials(design);
        const defaultIsGlazing = (() => { try { return getDecor(mats.frontDecorId).category === 'glass_mirror'; } catch { return false; } })();
        if (t === 'solid') setLeafDecor(leafKey, defaultIsGlazing ? mats.carcassDecorId : null);
        else if (t === 'glass' && defaultGlassId) setLeafDecor(leafKey, defaultGlassId);
        else if (t === 'mirror' && defaultMirrorId) setLeafDecor(leafKey, defaultMirrorId);
        render();
      };
    }
    for (const b of wrap.querySelectorAll<HTMLButtonElement>('[data-style-key]')) {
      b.onclick = () => { setLeafStyle(leafKey, b.dataset.styleKey as FrontStyle); render(); };
    }
    for (const b of wrap.querySelectorAll<HTMLButtonElement>('[data-leaf-glass-id]')) {
      b.onclick = () => { setLeafDecor(leafKey, b.dataset.leafGlassId!); render(); };
    }
  };
  render();
  return wrap;
}

/** Native `#left` drawer panel for one door leaf's handle (kind, colour, size, push-to-open). */
export function leafHandlePopover(
  doc: Pick<Document, 'createElement'>,
  design: EditorDesign,
  leafKey: string,
  setLeafHandle: (key: string, handle: LeafHandleOverride | null) => boolean,
  catalog: CatalogPort,
): HTMLElement {
  const wrap = doc.createElement('div');
  wrap.className = 'leaf-panel hp handles-picker';
  wrap.dataset.leafHandle = leafKey;
  const offeredHandles: readonly HandleDef[] = catalog.offered('handles').map(entry => entry.item);
  const finishes = catalog.offered('handle-finishes').map(entry => entry.item);
  const colours = finishes.filter(f => f.key !== PUSH_TO_OPEN);
  const pushOffered = finishes.some(f => f.key === PUSH_TO_OPEN);
  /** A finish by its key, offered or not (a saved door keeps its own, D3). */
  const knownFinish = (key: string) => catalog.known('handle-finishes').find(entry => entry.id === key)?.item
    ?? { key, name: key, colour: '#242426' };
  const colourOf = (key: string) => knownFinish(key).colour;

  const render = () => {
    const own = design.fronts?.leaves?.[leafKey]?.handle;
    const h = resolveLeafHandle(resolveMaterials(design), own);
    const doorType = leafDoorType(design, leafKey);
    // The handle on this door stays shown and chosen when the business no longer offers it (D3).
    const shown = !h.none && !offeredHandles.some(k => k.key === h.kind.key) ? [h.kind, ...offeredHandles] : offeredHandles;
    const allowedHandles = doorType === 'solid' ? shown : shown.filter(k => k.role !== 'recessed');
    const colour = h.none ? '#77736c' : colourOf(h.finish);
    const cards = allowedHandles.map(k => {
      const [w, ht, round] = HANDLE_ART[k.role] ?? [40, 6];
      const on = !h.none && h.kind.key === k.key;
      const pic = k.picture
        ? `<i class="mp-hpic" aria-hidden="true"><img src="${esc(k.picture)}" alt="" style="max-width:100%;max-height:100%;object-fit:contain"></i>`
        : `<i class="mp-hpic" aria-hidden="true"><span style="background:${colour};width:${w}px;height:${ht}px;border-radius:${round ? '50%' : '3px'}"></span></i>`;
      return `<button type="button" class="mp-card mp-handle${on ? ' on' : ''}" data-leaf-handle-kind="${esc(k.key)}" aria-pressed="${on}">`
        + `${pic}<b>${esc(k.name)}</b></button>`;
    }).join('')
      + (pushOffered || h.none ? `<button type="button" class="mp-card mp-handle${h.none ? ' on' : ''}" data-leaf-handle-none aria-pressed="${h.none}">`
      + '<i class="mp-hpic" aria-hidden="true"><em>push</em></i><b>Push to open</b></button>' : '');

    const dotFinishes = !h.none && !colours.some(f => f.key === h.finish) ? [knownFinish(h.finish), ...colours] : colours;
    const dots = h.none ? '' : `<section class="mp-row" data-row="colour"><h4>Colour</h4><div class="hp-dots">${
      dotFinishes.map(f => {
        const on = h.finish === f.key;
        return `<button type="button" class="hp-dot${on ? ' on' : ''}" data-leaf-handle-finish="${esc(f.key)}" aria-pressed="${on}">`
          + `<i style="background:${f.colour}" aria-hidden="true"></i><span>${esc(f.name)}</span></button>`;
      }).join('')}</div></section>`;

    const sizes = h.none || h.kind.sizes.length <= 1 ? '' : `<section class="mp-row" data-row="size"><h4>Size</h4><div class="lp-chips">${
      h.kind.sizes.map(sz => {
        const on = h.size === sz;
        return `<button type="button" class="lp-chip${on ? ' on' : ''}" data-leaf-handle-size="${sz}" aria-pressed="${on}">${sz === 'full' ? 'Full height' : `${sz} mm`}</button>`;
      }).join('')}</div></section>`;

    const edgeClashNote = !h.none && handleOnEdge(h.kind) && (() => {
      const leaves = cabinetDoorLeaves(design, createWardrobeGeometry(() => ({ ...design, sel: 0, item: -1, divider: -1, space: null })).widths());
      const cur = leaves.find(l => makeLeafKey(l.bay, l.row, l.leaf) === leafKey);
      if (!cur) return false;
      const handleX = cur.hinge === 'left' ? cur.x1 : cur.x0;
      return leaves.some(o => o !== cur && o.y0 < cur.y1 && o.y1 > cur.y0
        && Math.abs((o.hinge === 'left' ? o.x0 : o.x1) - handleX) < 1.5);
    })() ? '<p class="door-style-note">This edge pull sits beside the neighbouring door\'s hinge and will limit its opening angle. Flip the neighbouring door\'s hinge side or use an inset handle.</p>' : '';

    wrap.innerHTML = scopeBar(!!own) + `<section class="mp-row" data-row="style"><h4>Handle</h4><div class="mp-cards">${cards}</div></section>${edgeClashNote}${dots}${sizes}`;

    wrap.querySelector<HTMLButtonElement>('[data-leaf-reset]')?.addEventListener('click', () => { setLeafHandle(leafKey, null); render(); });
    for (const b of wrap.querySelectorAll<HTMLButtonElement>('[data-leaf-handle-kind]')) {
      b.onclick = () => {
        const kind = b.dataset.leafHandleKind as HandleKind;
        const def = shown.find(x => x.key === kind)!;
        setLeafHandle(leafKey, {
          kind,
          ...(h.none && colours[0] ? { finish: colours[0].key } : {}),
          ...(def.sizes.length ? { size: def.sizes[0] as HandleSize } : { size: undefined }),
        });
        render();
      };
    }
    wrap.querySelector<HTMLButtonElement>('[data-leaf-handle-none]')?.addEventListener('click', () => {
      setLeafHandle(leafKey, { finish: PUSH_TO_OPEN });
      render();
    });
    for (const b of wrap.querySelectorAll<HTMLButtonElement>('[data-leaf-handle-finish]')) {
      b.onclick = () => { setLeafHandle(leafKey, { finish: b.dataset.leafHandleFinish as HandleFinish }); render(); };
    }
    for (const b of wrap.querySelectorAll<HTMLButtonElement>('[data-leaf-handle-size]')) {
      b.onclick = () => {
        const raw = b.dataset.leafHandleSize!;
        setLeafHandle(leafKey, { size: (raw === 'full' ? 'full' : Number(raw)) as HandleSize });
        render();
      };
    }
  };
  render();
  return wrap;
}

/** Native `#left` drawer panel for one door leaf's material — full 10-family Finish library including Glass & mirror. */
export function leafMaterialPopover(
  doc: Pick<Document, 'createElement'>,
  design: EditorDesign,
  leafKey: string,
  setLeafDecor: (key: string, decorId: string | null) => boolean,
  catalog: CatalogPort,
): HTMLElement {
  const wrap = doc.createElement('div');
  wrap.className = 'leaf-panel mp';
  wrap.dataset.leafMaterial = leafKey;
  const decors = offeredDecors(catalog);
  const expanded = new Set<MaterialFilter>();
  let query = '';

  const render = () => {
    const own = design.fronts?.leaves?.[leafKey]?.decor;
    const currentId = own ?? resolveMaterials(design).frontDecorId;
    const doorType = leafDoorType(design, leafKey);
    const isSolid = doorType === 'solid';
    wrap.innerHTML = scopeBar(!!own)
      + (isSolid ? `<input type="search" class="lp-search" placeholder="Search wood, matte, stone, colour…" value="${esc(query)}">` : '')
      + '<div class="mp-body" data-leaf-body></div>';

    wrap.querySelector<HTMLButtonElement>('[data-leaf-reset]')?.addEventListener('click', () => { setLeafDecor(leafKey, null); render(); });
    const search = wrap.querySelector<HTMLInputElement>('.lp-search');
    const body = wrap.querySelector<HTMLElement>('[data-leaf-body]')!;
    const cardHtml = (sku: BoardDecorSKU) => decorCardHtml(sku, currentId, 'data-leaf-decor-id');

    const renderBody = () => {
      if (!isSolid) {
        const ofType = (s: BoardDecorSKU) => s.category === 'glass_mirror' && (doorType === 'mirror' ? isMirrorSku(s) : !isMirrorSku(s));
        const skus = withCurrent(browseMaterials(decors, 'fronts', '', 'glass').filter(ofType), currentId, ofType);
        const heading = doorType === 'mirror' ? 'Mirror finishes' : 'Glass finishes';
        const other = doorType === 'mirror' ? 'solid or glass' : 'solid or mirror';
        body.innerHTML = `<section class="mp-row"><div class="mp-rowhead"><h4>${heading}</h4></div>`
          + `<div class="mp-cards">${skus.map(cardHtml).join('')}</div></section>`
          + `<p class="door-style-note">Showing ${doorType} finishes for this door. Change door type in Style for ${other}.</p>`;
      } else if (query.trim()) {
        const hits = browseMaterials(decors, 'fronts', query.trim(), 'all').filter(s => s.category !== 'glass_mirror');
        body.innerHTML = hits.length
          ? `<div class="mp-cards">${hits.map(cardHtml).join('')}</div>`
          : '<p class="door-style-note">No solid finishes match your search.</p>';
      } else {
        body.innerHTML = currentRow(decors, 'fronts', currentId, cardHtml) + SOLID_ROW_ORDER.map(filter => {
          const all = browseMaterials(decors, 'fronts', '', filter);
          if (!all.length) return '';
          const open = expanded.has(filter);
          const shown = open ? all : all.slice(0, ROW_PREVIEW);
          const more = all.length > ROW_PREVIEW
            ? `<button type="button" class="mp-more" data-leaf-expand="${filter}">${open ? 'Show less' : `All ${all.length}`}</button>`
            : '';
          return `<section class="mp-row"><div class="mp-rowhead"><h4>${esc(ROW_TITLES[filter] ?? filter)}</h4>${more}</div>`
            + `<div class="mp-cards">${shown.map(cardHtml).join('')}</div></section>`;
        }).join('');
      }
      for (const b of body.querySelectorAll<HTMLButtonElement>('[data-leaf-decor-id]')) {
        b.onclick = () => { setLeafDecor(leafKey, b.dataset.leafDecorId!); render(); };
      }
      for (const b of body.querySelectorAll<HTMLButtonElement>('[data-leaf-expand]')) {
        b.onclick = () => {
          const f = b.dataset.leafExpand as MaterialFilter;
          if (expanded.has(f)) expanded.delete(f); else expanded.add(f);
          renderBody();
        };
      }
    };

    if (search) search.oninput = () => { query = search.value; renderBody(); };
    renderBody();
  };
  render();
  return wrap;
}

/** Native `#left` drawer panel for one selected drawer's finish (`browseMaterials('drawers')`). */
export function drawerMaterialPopover(
  doc: Pick<Document, 'createElement'>,
  design: EditorDesign,
  bay: number,
  index: number,
  setItemDecor: (bay: number, index: number, decorId: string | null) => boolean,
  catalog: CatalogPort,
): HTMLElement {
  const decors = offeredDecors(catalog);
  const wrap = doc.createElement('div');
  wrap.className = 'leaf-panel mp';
  wrap.dataset.drawerMaterial = `${bay}.${index}`;
  const expanded = new Set<MaterialFilter>();
  let query = '';

  const render = () => {
    const it = design.secs[bay]?.[index];
    const own = it?.decor;
    const mats = resolveMaterials(design);
    const currentId = own ?? mats.drawerDecorId ?? mats.carcassDecorId;
    wrap.innerHTML = scopeBar(!!own, 'this drawer')
      + `<input type="search" class="lp-search" placeholder="Search wood, linen, leather, colour…" value="${esc(query)}">`
      + '<div class="mp-body" data-drawer-body></div>';

    wrap.querySelector<HTMLButtonElement>('[data-leaf-reset]')?.addEventListener('click', () => { setItemDecor(bay, index, null); render(); });
    const search = wrap.querySelector<HTMLInputElement>('.lp-search')!;
    const body = wrap.querySelector<HTMLElement>('[data-drawer-body]')!;
    const cardHtml = (sku: BoardDecorSKU) => decorCardHtml(sku, currentId, 'data-drawer-decor-id');

    const renderBody = () => {
      if (query.trim()) {
        const hits = browseMaterials(decors, 'drawers', query.trim(), 'all');
        body.innerHTML = hits.length
          ? `<div class="mp-cards">${hits.map(cardHtml).join('')}</div>`
          : '<p class="door-style-note">No drawer finishes match your search.</p>';
      } else {
        body.innerHTML = currentRow(decors, 'drawers', currentId, cardHtml) + SOLID_ROW_ORDER.map(filter => {
          const all = browseMaterials(decors, 'drawers', '', filter);
          if (!all.length) return '';
          const open = expanded.has(filter);
          const shown = open ? all : all.slice(0, ROW_PREVIEW);
          const more = all.length > ROW_PREVIEW
            ? `<button type="button" class="mp-more" data-drawer-expand="${filter}">${open ? 'Show less' : `All ${all.length}`}</button>`
            : '';
          return `<section class="mp-row"><div class="mp-rowhead"><h4>${esc(ROW_TITLES[filter] ?? filter)}</h4>${more}</div>`
            + `<div class="mp-cards">${shown.map(cardHtml).join('')}</div></section>`;
        }).join('');
      }
      for (const b of body.querySelectorAll<HTMLButtonElement>('[data-drawer-decor-id]')) {
        b.onclick = () => { setItemDecor(bay, index, b.dataset.drawerDecorId!); render(); };
      }
      for (const b of body.querySelectorAll<HTMLButtonElement>('[data-drawer-expand]')) {
        b.onclick = () => {
          const f = b.dataset.drawerExpand as MaterialFilter;
          if (expanded.has(f)) expanded.delete(f); else expanded.add(f);
          renderBody();
        };
      }
    };

    search.oninput = () => { query = search.value; renderBody(); };
    renderBody();
  };
  render();
  return wrap;
}
