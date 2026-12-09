import { FRONT_STYLES, frontStyle, resolveFronts, type FrontStyle, type LeafHandleOverride } from '../../domain/wardrobe/front-styles';
import { HANDLES, HANDLE_FINISH_DEFS, PUSH_TO_OPEN, resolveLeafHandle, type HandleKind, type HandleSize } from '../../domain/wardrobe/handles';
import { resolveMaterials, type HandleFinish } from '../../domain/materials/configured-materials';
import { getDecor } from '../../domain/materials/decor-catalog';
import { browseMaterials, type MaterialFilter } from '../../domain/materials/material-browser';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';

const FIRST_COLOUR = HANDLE_FINISH_DEFS.find(f => f.key !== PUSH_TO_OPEN)!.key;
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
  gloss: 'High gloss', metal: 'Metal', glass: 'Glass & mirror',
};
const ROW_ORDER: readonly MaterialFilter[] = ['neutral', 'oak', 'dark', 'color', 'glass', 'stone', 'textile', 'veneer', 'gloss', 'metal'];
const ROW_PREVIEW = 6;

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

const scopeBar = (own: boolean) =>
  `<div class="lp-bar"><span>${own ? 'Custom for this door' : 'Using cabinet default'}</span>`
  + `${own ? '<button type="button" class="lp-reset" data-leaf-reset>Use default</button>' : ''}</div>`;

/** Native `#left` drawer panel for one door leaf's Type (Solid / Glass / Mirror) and Style (Slab / Shaker / Profiled / Handle rail). */
export function leafStylePopover(
  doc: Pick<Document, 'createElement'>,
  design: EditorDesign,
  leafKey: string,
  setLeafStyle: (key: string, style: FrontStyle | null) => boolean,
  setLeafDecor: (key: string, decorId: string | null) => boolean,
): HTMLElement {
  const wrap = doc.createElement('div');
  wrap.className = 'leaf-panel';
  wrap.dataset.leafStyle = leafKey;

  const glassSkus = browseMaterials('fronts', '', 'glass');
  const defaultGlassId = glassSkus.find(s => !/mirror/i.test(s.name + s.id))?.id ?? glassSkus[0]?.id;
  const defaultMirrorId = glassSkus.find(s => /mirror/i.test(s.name + s.id))?.id ?? glassSkus[0]?.id;

  const render = () => {
    const entry = design.fronts?.leaves?.[leafKey];
    const ownStyle = entry?.style;
    const ownDecor = entry?.decor;
    const activeStyle = ownStyle ?? resolveFronts(design).style;
    const decorId = ownDecor ?? resolveMaterials(design).frontDecorId;
    const decor = (() => { try { return getDecor(decorId); } catch { return undefined; } })();
    const isGlassCat = decor?.category === 'glass_mirror';
    const isMirror = isGlassCat && /mirror/i.test((decor?.name ?? '') + (decor?.id ?? ''));
    const activeType = isMirror ? 'mirror' : isGlassCat ? 'glass' : 'solid';
    const styleDef = frontStyle(activeStyle)!;
    const incompatible = !isGlassCat && decor && !(styleDef.decors as readonly string[]).includes(decor.category);

    const typeCards = ([
      ['solid', 'Solid'],
      ['glass', 'Glass'],
      ['mirror', 'Mirror'],
    ] as const).map(([key, label]) => {
      const on = activeType === key;
      return `<button type="button" class="${on ? 'on' : ''}" data-leaf-type="${key}" aria-pressed="${on}">`
        + `<span class="door-art"><svg viewBox="0 0 46 44" fill="none" stroke-width="1">${TYPE_ART[key]}</svg></span><span>${label}</span></button>`;
    }).join('');

    const styleCards = FRONT_STYLES.map(s => {
      const on = !isGlassCat && activeStyle === s.key;
      return `<button type="button" class="${on ? 'on' : ''}" data-style-key="${s.key}" aria-pressed="${on}"${isGlassCat ? ' disabled' : ''}>`
        + `<span class="door-art"><svg viewBox="0 0 46 44" fill="none" stroke="#77736c" stroke-width="1">${STYLE_ART[s.key]}</svg></span><span>${esc(s.name)}</span></button>`;
    }).join('');

    const glassStrip = isGlassCat && glassSkus.length > 0
      ? `<div class="door-hang"><span>Glass &amp; mirror finish</span></div><div class="mp-cards">${glassSkus.map(sku => {
          const on = decorId === sku.id;
          const media = sku.pbr.swatchUrl ? `<img src="${esc(sku.pbr.swatchUrl)}" alt="" loading="lazy">` : '';
          return `<button type="button" class="mp-card${on ? ' on' : ''}" data-leaf-glass-id="${esc(sku.id)}" aria-pressed="${on}">`
            + `<i style="background:${sku.pbr.baseHex}">${media}</i><small>${esc(sku.manufacturer ?? '')}</small><b>${esc(sku.name)}</b></button>`;
        }).join('')}</div>`
      : '';

    wrap.innerHTML = scopeBar(!!ownStyle || isGlassCat)
      + '<div class="door-hang"><span>Door type</span></div>'
      + `<div class="door-grid" role="group" aria-label="Door type">${typeCards}</div>`
      + '<div class="door-hang"><span>Door style</span></div>'
      + `<div class="door-grid door-styles" role="group" aria-label="Door style">${styleCards}</div>`
      + `<p class="door-style-note"${incompatible ? '' : ' hidden'}>This style is not made in the current decor. Choose another in Material; until then this door renders as a slab.</p>`
      + glassStrip;

    wrap.querySelector<HTMLButtonElement>('[data-leaf-reset]')?.addEventListener('click', () => {
      setLeafStyle(leafKey, null);
      if (isGlassCat) setLeafDecor(leafKey, null);
      render();
    });
    for (const b of wrap.querySelectorAll<HTMLButtonElement>('[data-leaf-type]')) {
      b.onclick = () => {
        const t = b.dataset.leafType;
        if (t === 'solid') setLeafDecor(leafKey, null);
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
): HTMLElement {
  const wrap = doc.createElement('div');
  wrap.className = 'leaf-panel hp handles-picker';
  wrap.dataset.leafHandle = leafKey;

  const render = () => {
    const own = design.fronts?.leaves?.[leafKey]?.handle;
    const h = resolveLeafHandle(resolveMaterials(design), own);
    const colour = h.none ? '#77736c' : HANDLE_FINISH_DEFS.find(f => f.key === h.finish)?.colour ?? '#242426';
    const cards = HANDLES.map(k => {
      const [w, ht, round] = HANDLE_ART[k.key as HandleKind] ?? [40, 6];
      const on = !h.none && h.kind.key === k.key;
      return `<button type="button" class="mp-card mp-handle${on ? ' on' : ''}" data-leaf-handle-kind="${k.key}" aria-pressed="${on}">`
        + `<i class="mp-hpic" aria-hidden="true"><span style="background:${colour};width:${w}px;height:${ht}px;border-radius:${round ? '50%' : '3px'}"></span></i>`
        + `<b>${esc(k.name)}</b></button>`;
    }).join('')
      + `<button type="button" class="mp-card mp-handle${h.none ? ' on' : ''}" data-leaf-handle-none aria-pressed="${h.none}">`
      + '<i class="mp-hpic" aria-hidden="true"><em>push</em></i><b>Push to open</b></button>';

    const dots = h.none ? '' : `<section class="mp-row" data-row="colour"><h4>Colour</h4><div class="hp-dots">${
      HANDLE_FINISH_DEFS.filter(f => f.key !== PUSH_TO_OPEN).map(f => {
        const on = h.finish === f.key;
        return `<button type="button" class="hp-dot${on ? ' on' : ''}" data-leaf-handle-finish="${f.key}" aria-pressed="${on}">`
          + `<i style="background:${f.colour}" aria-hidden="true"></i><span>${esc(f.name)}</span></button>`;
      }).join('')}</div></section>`;

    const sizes = h.none || h.kind.sizes.length <= 1 ? '' : `<section class="mp-row" data-row="size"><h4>Size</h4><div class="lp-chips">${
      h.kind.sizes.map(sz => {
        const on = h.size === sz;
        return `<button type="button" class="lp-chip${on ? ' on' : ''}" data-leaf-handle-size="${sz}" aria-pressed="${on}">${sz === 'full' ? 'Full height' : `${sz} mm`}</button>`;
      }).join('')}</div></section>`;

    wrap.innerHTML = scopeBar(!!own) + `<section class="mp-row" data-row="style"><h4>Handle</h4><div class="mp-cards">${cards}</div></section>${dots}${sizes}`;

    wrap.querySelector<HTMLButtonElement>('[data-leaf-reset]')?.addEventListener('click', () => { setLeafHandle(leafKey, null); render(); });
    for (const b of wrap.querySelectorAll<HTMLButtonElement>('[data-leaf-handle-kind]')) {
      b.onclick = () => {
        const kind = b.dataset.leafHandleKind as HandleKind;
        const def = HANDLES.find(x => x.key === kind)!;
        setLeafHandle(leafKey, {
          kind,
          ...(h.none ? { finish: FIRST_COLOUR } : {}),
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
): HTMLElement {
  const wrap = doc.createElement('div');
  wrap.className = 'leaf-panel mp';
  wrap.dataset.leafMaterial = leafKey;
  const expanded = new Set<MaterialFilter>();
  let query = '';

  const render = () => {
    const own = design.fronts?.leaves?.[leafKey]?.decor;
    const currentId = own ?? resolveMaterials(design).frontDecorId;
    wrap.innerHTML = scopeBar(!!own)
      + `<input type="search" class="lp-search" placeholder="Search Egger, oak, glass, mirror…" value="${esc(query)}">`
      + '<div class="mp-body" data-leaf-body></div>';

    wrap.querySelector<HTMLButtonElement>('[data-leaf-reset]')?.addEventListener('click', () => { setLeafDecor(leafKey, null); render(); });
    const search = wrap.querySelector<HTMLInputElement>('.lp-search')!;
    const body = wrap.querySelector<HTMLElement>('[data-leaf-body]')!;

    const cardHtml = (sku: ReturnType<typeof browseMaterials>[number]) => {
      const on = currentId === sku.id;
      const media = sku.pbr.swatchUrl ? `<img src="${esc(sku.pbr.swatchUrl)}" alt="" loading="lazy">` : '';
      return `<button type="button" class="mp-card${on ? ' on' : ''}" data-leaf-decor-id="${esc(sku.id)}" aria-pressed="${on}">`
        + `<i style="background:${sku.pbr.baseHex}">${media}</i><small>${esc(sku.manufacturer ?? '')}</small><b>${esc(sku.name)}</b></button>`;
    };

    const renderBody = () => {
      if (query.trim()) {
        const hits = browseMaterials('fronts', query.trim(), 'all');
        body.innerHTML = hits.length
          ? `<div class="mp-cards">${hits.map(cardHtml).join('')}</div>`
          : '<p class="door-style-note">No finishes match your search.</p>';
      } else {
        body.innerHTML = ROW_ORDER.map(filter => {
          const all = browseMaterials('fronts', '', filter);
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

    search.oninput = () => { query = search.value; renderBody(); };
    renderBody();
  };
  render();
  return wrap;
}
