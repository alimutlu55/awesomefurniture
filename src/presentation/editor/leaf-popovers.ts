import { FRONT_STYLES, resolveFronts, type FrontStyle, type LeafHandleOverride } from '../../domain/wardrobe/front-styles';
import { HANDLES, HANDLE_FINISH_DEFS, PUSH_TO_OPEN, resolveLeafHandle, type HandleKind, type HandleSize } from '../../domain/wardrobe/handles';
import { resolveMaterials, type HandleFinish } from '../../domain/materials/configured-materials';
import { browseMaterials, type MaterialFilter } from '../../domain/materials/material-browser';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';

const FIRST_COLOUR = HANDLE_FINISH_DEFS.find(f => f.key !== PUSH_TO_OPEN)!.key;
const HANDLE_ART: Partial<Record<HandleKind, readonly [number, number, boolean?]>> = {
  bar: [40, 6], knob: [12, 12, true], edge: [54, 4], recessed: [30, 10], profile: [60, 3], full: [6, 52],
};
const LEAF_FILTERS: readonly { id: MaterialFilter; label: string }[] = [
  { id: 'oak', label: 'Light wood' },
  { id: 'dark', label: 'Dark wood' },
  { id: 'neutral', label: 'White & grey' },
  { id: 'color', label: 'Colours' },
  { id: 'glass', label: 'Glass & mirror' },
];

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** Native FurniDraw popover for choosing a single door leaf's style (`Slab`, `Shaker`, `Profiled edge`, `Handle rail`). */
export function leafStylePopover(
  doc: Pick<Document, 'createElement'>,
  design: EditorDesign,
  leafKey: string,
  setLeafStyle: (key: string, style: FrontStyle | null) => boolean,
): HTMLElement {
  const wrap = doc.createElement('div');
  wrap.className = 'hp handles-picker';
  wrap.dataset.leafStyle = leafKey;
  wrap.style.cssText = 'width:min(320px,calc(100vw - 48px));padding:2px 0;';

  const render = () => {
    const own = design.fronts?.leaves?.[leafKey]?.style;
    const active = own ?? resolveFronts(design).style;
    wrap.innerHTML = `<div class="hp-head"><b class="mp-title">${own ? 'Door style' : 'Door style (default)'}</b>`
      + `${own ? '<button type="button" class="mp-pick" data-leaf-reset>Use default</button>' : ''}</div>`
      + `<div class="hp-chips">${FRONT_STYLES.map(s => `<button type="button" class="hp-chip${active === s.key ? ' on' : ''}" data-style-key="${s.key}" aria-pressed="${active === s.key}">${esc(s.name)}</button>`).join('')}</div>`;
    wrap.querySelector<HTMLButtonElement>('[data-leaf-reset]')?.addEventListener('click', () => { setLeafStyle(leafKey, null); render(); });
    for (const b of wrap.querySelectorAll<HTMLButtonElement>('[data-style-key]')) {
      b.onclick = () => { setLeafStyle(leafKey, b.dataset.styleKey as FrontStyle); render(); };
    }
  };
  render();
  return wrap;
}

/** Native FurniDraw popover for choosing a single door leaf's handle (kind, colour, size, push-to-open). */
export function leafHandlePopover(
  doc: Pick<Document, 'createElement'>,
  design: EditorDesign,
  leafKey: string,
  setLeafHandle: (key: string, handle: LeafHandleOverride | null) => boolean,
): HTMLElement {
  const wrap = doc.createElement('div');
  wrap.className = 'hp handles-picker';
  wrap.dataset.leafHandle = leafKey;
  wrap.style.cssText = 'width:min(360px,calc(100vw - 48px));max-height:min(420px,62vh);overflow:auto;padding:2px 0;';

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

    const sizes = h.none || h.kind.sizes.length <= 1 ? '' : `<section class="mp-row" data-row="size"><h4>Size</h4><div class="hp-chips">${
      h.kind.sizes.map(sz => {
        const on = h.size === sz;
        return `<button type="button" class="hp-chip${on ? ' on' : ''}" data-leaf-handle-size="${sz}" aria-pressed="${on}">${sz === 'full' ? 'Full height' : `${sz} mm`}</button>`;
      }).join('')}</div></section>`;

    wrap.innerHTML = `<div class="hp-head"><b class="mp-title">${own ? 'Door handle' : 'Door handle (default)'}</b>`
      + `${own ? '<button type="button" class="mp-pick" data-leaf-reset>Use default</button>' : ''}</div>`
      + `<section class="mp-row" data-row="style"><div class="mp-cards">${cards}</div></section>${dots}${sizes}`;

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

/** Native FurniDraw popover for choosing a single door leaf's finish/material (wood, matte, gloss, glass, mirror). */
export function leafMaterialPopover(
  doc: Pick<Document, 'createElement'>,
  design: EditorDesign,
  leafKey: string,
  setLeafDecor: (key: string, decorId: string | null) => boolean,
): HTMLElement {
  const wrap = doc.createElement('div');
  wrap.className = 'mp';
  wrap.dataset.leafMaterial = leafKey;
  wrap.style.cssText = 'width:min(360px,calc(100vw - 48px));max-height:min(420px,62vh);overflow:auto;padding:2px 0;';
  let activeFilter: MaterialFilter = 'oak';
  let query = '';

  const render = () => {
    const own = design.fronts?.leaves?.[leafKey]?.decor;
    const currentId = own ?? resolveMaterials(design).frontDecorId;
    wrap.innerHTML = `<div class="mp-tools"><b class="mp-title">${own ? 'Door material' : 'Door material (default)'}</b>`
      + `${own ? '<button type="button" class="mp-pick" data-leaf-reset>Use default</button>' : ''}</div>`
      + `<input type="search" class="mp-search" placeholder="Search wood, colour, glass, mirror…" value="${esc(query)}" style="display:block;width:100%;margin-bottom:8px;">`
      + `<div class="hp-chips" style="margin-bottom:8px;">${LEAF_FILTERS.map(f => `<button type="button" class="hp-chip${!query && activeFilter === f.id ? ' on' : ''}" data-leaf-filter="${f.id}">${esc(f.label)}</button>`).join('')}</div>`
      + '<div class="mp-cards" data-leaf-cards></div>';

    wrap.querySelector<HTMLButtonElement>('[data-leaf-reset]')?.addEventListener('click', () => { setLeafDecor(leafKey, null); render(); });
    const search = wrap.querySelector<HTMLInputElement>('.mp-search')!;
    const cardsHost = wrap.querySelector<HTMLElement>('[data-leaf-cards]')!;

    const renderCards = () => {
      const skus = browseMaterials('fronts', query, query ? 'all' : activeFilter).slice(0, 18);
      cardsHost.innerHTML = skus.map(sku => {
        const on = currentId === sku.id;
        const media = sku.pbr.swatchUrl
          ? `<img src="${esc(sku.pbr.swatchUrl)}" alt="" loading="lazy">`
          : '';
        return `<button type="button" class="mp-card${on ? ' on' : ''}" data-leaf-decor-id="${esc(sku.id)}" aria-pressed="${on}">`
          + `<i style="background:${sku.pbr.baseHex}">${media}</i><small>${esc(sku.manufacturer ?? '')}</small><b>${esc(sku.name)}</b></button>`;
      }).join('');
      for (const b of cardsHost.querySelectorAll<HTMLButtonElement>('[data-leaf-decor-id]')) {
        b.onclick = () => { setLeafDecor(leafKey, b.dataset.leafDecorId!); render(); };
      }
    };

    search.oninput = () => { query = search.value; renderCards(); };
    for (const b of wrap.querySelectorAll<HTMLButtonElement>('[data-leaf-filter]')) {
      b.onclick = () => { activeFilter = b.dataset.leafFilter as MaterialFilter; query = ''; render(); };
    }
    renderCards();
  };
  render();
  return wrap;
}
