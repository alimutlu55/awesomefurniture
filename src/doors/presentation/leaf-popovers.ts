import { madeIn } from '../../catalogue/domain/wardrobe/front-style-items';
import type { FrontStyle, FrontTypeKey, LeafHandleOverride } from '../../design/domain/wardrobe/front-settings';
import { frontStyle, leafKey as makeLeafKey, madeStyle, resolveFronts } from '../../furniture/domain/wardrobe/front-styles';
import { panelPhoto, styleRow } from '../../furniture/presentation/front-style-cards';
import { hungFrontAt } from '../../furniture/domain/drawings/fronts';
import { frontGrips, madeFrontLeaf, pieceFront } from '../../furniture/domain/wardrobe/made-fronts';
import { handleOnEdge } from '../../catalogue/domain/wardrobe/handles';
import { cabinetDoorLeaves } from '../../furniture/domain/wardrobe/door-layout';
import { createWardrobeGeometry } from '../../furniture/domain/geometry/wardrobe-geometry.js';
import { leafFrontTypeSection, createLeafFrontTypes } from './leaf-front-types';
import { defaultMaterials, resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import { getDecor } from '../../catalogue/domain/materials/decor-catalog';
import { browseMaterials, type MaterialFilter } from '../../catalogue/domain/materials/material-browser';
import { isMirror, type BoardDecorSKU } from '../../catalogue/domain/materials/decor-types';
import { forBoxesAlone } from '../../catalogue/domain/materials/material-stocks';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { ROW_PREVIEW, ROW_TITLES, SOLID_ROW_ORDER, createLeafPopoverCards, decorCardHtml, esc, scopeBar } from '../../furniture/presentation/leaf-popover-cards';
import { createFrontHandlePanel } from '../../furniture/presentation/front-handle-panel';
import { translate } from '../../kit/presentation/i18n/language';

const TYPE_ART = {
  solid: '<rect x="11" y="3" width="24" height="38" fill="#c7b9a4" stroke="#77736c"/><path d="M30 19v6" stroke="#5d5850" stroke-width="1.4"/>',
  glass: '<rect x="11" y="3" width="24" height="38" fill="#d7e7f2" stroke="#77736c"/><path d="M16 11l10 10M19 26l9 9" stroke="#ffffff" stroke-width="1.3"/>',
  mirror: '<rect x="11" y="3" width="24" height="38" fill="#dfe4e8" stroke="#77736c"/><path d="M15 9l14 14M17 22l12 12" stroke="#ffffff" stroke-width="1.5"/>',
} as const;

type LeafDoorType = 'solid' | 'glass' | 'mirror';

/** A chosen door's style, handle and material panels, under the studio's items. */
export function createLeafPopovers({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createLeafPopovers');
  const { offeredDecors, withCurrent, currentRow } = createLeafPopoverCards({ studioCtx });
  const { frontHandlePanel } = createFrontHandlePanel({ studioCtx });
  const { leafFrontTypes } = createLeafFrontTypes({ studioCtx });

  function leafDoorType(design: EditorDesign, leafKey: string): LeafDoorType {
    const decorId = design.fronts?.leaves?.[leafKey]?.decor ?? resolveMaterials(design).frontDecorId;
    const decor = (() => { try { return getDecor(studioCtx, decorId); } catch { return undefined; } })();
    if (decor?.category !== 'glass_mirror') return design.doors === 'glass' ? 'glass' : 'solid';
    return isMirror(decor) ? 'mirror' : 'glass';
  }

  /** Native `#left` drawer panel for one door leaf: how it opens (hinged, lift-up, fixed panel: leaf-front-types.ts, where
   * `setFrontType` is given), its Panel (Solid / Glass / Mirror) and style. A door
   * made another type is one leaf over its opening: the panel goes on under that leaf's key. */
  function leafStylePopover(
    doc: Pick<Document, 'createElement'>,
    design: EditorDesign,
    leafKey: string,
    setLeafStyle: (key: string, style: FrontStyle | null) => boolean,
    setLeafDecor: (key: string, decorId: string | null) => boolean,
    setFrontType?: (key: string, type: FrontTypeKey) => string | null,
  ): HTMLElement {
    const wrap = doc.createElement('div');
    wrap.className = 'leaf-panel';
    wrap.dataset.leafStyle = leafKey;

    const allGlazing = browseMaterials(offeredDecors(), 'fronts', '', 'glass');
    const offeredStyles = studioCtx.offered('front-styles').map(entry => entry.item);
    const glassSkus = allGlazing.filter(s => !isMirror(s));
    const mirrorSkus = allGlazing.filter(s => isMirror(s));
    const defaultGlassId = glassSkus[0]?.id;
    const defaultMirrorId = mirrorSkus[0]?.id;

    const render = () => {
      const entry = design.fronts?.leaves?.[leafKey];
      const front = hungFrontAt(studioCtx, design, leafKey);
      const ownStyle = entry?.style;
      const ownDecor = entry?.decor;
      const activeStyle = ownStyle ?? front?.style ?? resolveFronts(studioCtx, design).style;
      const decorId = ownDecor ?? front?.decorId ?? resolveMaterials(design).frontDecorId;
      const decor = (() => { try { return getDecor(studioCtx, decorId); } catch { return undefined; } })();
      const activeType = leafDoorType(design, leafKey);
      const isSolid = activeType === 'solid';
      const styleDef = frontStyle(studioCtx, activeStyle) ?? madeStyle(studioCtx, design);
      const incompatible = isSolid && decor && !madeIn(styleDef, decor);

      const typeCards = ([
        ['solid', 'Solid'],
        ['glass', 'Glass'],
        ['mirror', 'Mirror'],
      ] as const).map(([key, label]) => {
        const on = activeType === key;
        const disabled = key === 'solid' ? design.doors === 'glass' : key === 'glass' ? !defaultGlassId : !defaultMirrorId;
        return `<button type="button" class="${on ? 'on' : ''}" data-leaf-type="${key}" aria-pressed="${on}"${disabled && !on ? ' disabled' : ''}>`
          + `<span class="door-art"><svg viewBox="0 0 46 44" fill="none" stroke-width="1">${TYPE_ART[key]}</svg>${panelPhoto(key)}</span><span>${label}</span></button>`;
      }).join('');

      const shapes = front ? [madeFrontLeaf(pieceFront(studioCtx, design, front))] : [];
      const context = decor && { current: decor, shapes };
      const styleSection = isSolid
        ? styleRow(offeredStyles, styleDef, activeStyle, context, !!incompatible)
        : '';

      const typeSkus = activeType === 'glass' ? withCurrent(glassSkus, decorId, s => s.category === 'glass_mirror' && !isMirror(s))
        : activeType === 'mirror' ? withCurrent(mirrorSkus, decorId, isMirror) : [];
      const finishTitle = activeType === 'mirror' ? 'Mirror finish' : 'Glass finish';
      const finishStrip = typeSkus.length > 0
        ? `<div class="door-hang"><span>${finishTitle}</span></div><div class="mp-cards">${typeSkus.map(sku => {
            const on = decorId === sku.id;
            const media = sku.pbr.swatchUrl ? `<img src="${esc(sku.pbr.swatchUrl)}" alt="" loading="lazy">` : '';
            return `<button type="button" class="mp-card${on ? ' on' : ''}" data-leaf-glass-id="${esc(sku.id)}" aria-pressed="${on}">`
              + `<i style="background:${sku.pbr.baseHex}">${media}</i><small>${esc(sku.manufacturer ?? '')}</small><b>${esc(sku.name)}</b></button>`;
          }).join('')}</div>`
        : '';

      wrap.innerHTML = scopeBar(!!ownStyle || (!isSolid && !!ownDecor))
        + styleSection
        + '<div class="door-hang"><span>Panel</span></div>'
        + `<div class="door-grid" role="group" aria-label="Panel">${typeCards}</div>`
        + (design.doors === 'glass' ? '<p class="door-style-note">Switch the cabinet to hinged doors to use solid panels.</p>' : '')
        + finishStrip
        + (setFrontType ? leafFrontTypeSection(leafFrontTypes(design, leafKey)) : '');

      wrap.querySelector<HTMLButtonElement>('[data-leaf-reset]')?.addEventListener('click', () => {
        if (isSolid) setLeafStyle(leafKey, null);
        else setLeafDecor(leafKey, null);
        render();
      });
      for (const b of wrap.querySelectorAll<HTMLButtonElement>('[data-leaf-type]')) {
        b.onclick = () => {
          const t = b.dataset.leafType as LeafDoorType;
          if (t === activeType) return;
          const mats = resolveMaterials(design);
          const defaultIsGlazing = (() => { try { return getDecor(studioCtx, mats.frontDecorId).category === 'glass_mirror'; } catch { return false; } })();
          if (t === 'solid') setLeafDecor(leafKey, defaultIsGlazing ? mats.carcassDecorId : null);
          else if (t === 'glass' && defaultGlassId) setLeafDecor(leafKey, defaultGlassId);
          else if (t === 'mirror' && defaultMirrorId) setLeafDecor(leafKey, defaultMirrorId);
          render();
        };
      }
      for (const b of wrap.querySelectorAll<HTMLButtonElement>('[data-front-type]')) {
        b.onclick = () => {
          const next = b.getAttribute('aria-pressed') === 'true' ? null : setFrontType?.(leafKey, b.dataset.frontType as FrontTypeKey);
          if (next) { leafKey = next; wrap.dataset.leafStyle = next; render(); }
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

  /** One door leaf's handle (front-handle-panel.ts), and what its edge pull does to the door beside it. */
  function leafHandlePopover(
    doc: Pick<Document, 'createElement'>,
    design: EditorDesign,
    leafKey: string,
    setLeafHandle: (key: string, handle: LeafHandleOverride | null) => boolean,
  ): HTMLElement {
    const wrap = frontHandlePanel(doc, design, {
      noun: 'this door',
      own: () => design.fronts?.leaves?.[leafKey]?.handle,
      set: handle => { setLeafHandle(leafKey, handle); },
      grips: () => {
        const front = hungFrontAt(studioCtx, design, leafKey);
        return !!front && frontGrips(studioCtx, design, pieceFront(studioCtx, design, front));
      },
      solid: () => leafDoorType(design, leafKey) === 'solid',
      note: handle => {
        if (!handleOnEdge(handle)) return '';
        const leaves = cabinetDoorLeaves(studioCtx, design, createWardrobeGeometry(studioCtx, () => design).widths());
        const cur = leaves.find(l => makeLeafKey(l.bay, l.row, l.leaf) === leafKey);
        if (!cur) return '';
        const handleX = cur.hinge === 'left' ? cur.x1 : cur.x0;
        return leaves.some(o => o !== cur && o.y0 < cur.y1 && o.y1 > cur.y0 && Math.abs((o.hinge === 'left' ? o.x0 : o.x1) - handleX) < 1.5)
          ? 'This edge pull sits beside the neighbouring door\'s hinge and will limit its opening angle. Flip the neighbouring door\'s hinge side or use an inset handle.' : '';
      },
    });
    wrap.dataset.leafHandle = leafKey;
    return wrap;
  }

  /** Native `#left` drawer panel for one door leaf's material — full 10-family Finish library including Glass & mirror. */
  function leafMaterialPopover(
    doc: Pick<Document, 'createElement'>,
    design: EditorDesign,
    leafKey: string,
    setLeafDecor: (key: string, decorId: string | null) => boolean,
  ): HTMLElement {
    const wrap = doc.createElement('div');
    wrap.className = 'leaf-panel mp';
    wrap.dataset.leafMaterial = leafKey;
    const decors = offeredDecors();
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
          const ofType = (s: BoardDecorSKU) => s.category === 'glass_mirror' && (doorType === 'mirror' ? isMirror(s) : !isMirror(s));
          const skus = withCurrent(browseMaterials(decors, 'fronts', '', 'glass').filter(ofType), currentId, ofType);
          const heading = doorType === 'mirror' ? 'Mirror finishes' : 'Glass finishes';
          const other = doorType === 'mirror' ? 'solid or glass' : 'solid or mirror';
          body.innerHTML = `<section class="mp-row"><div class="mp-rowhead"><h4>${heading}</h4></div>`
            + `<div class="mp-cards">${skus.map(cardHtml).join('')}</div></section>`
            + `<p class="door-style-note">Showing ${doorType} finishes for this door. Change door type in Style for ${other}.</p>`;
        } else if (query.trim()) {
          const hits = browseMaterials(decors, 'fronts', query.trim(), 'all', translate).filter(s => s.category !== 'glass_mirror');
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
  function drawerMaterialPopover(
    doc: Pick<Document, 'createElement'>,
    design: EditorDesign,
    bay: number,
    index: number,
    setItemDecor: (bay: number, index: number, decorId: string | null) => boolean,
  ): HTMLElement {
    // Its front's finish: a board for boxes alone makes no front.
    const decors = offeredDecors().filter(sku => !forBoxesAlone(sku));
    const wrap = doc.createElement('div');
    wrap.className = 'leaf-panel mp';
    wrap.dataset.drawerMaterial = `${bay}.${index}`;
    const expanded = new Set<MaterialFilter>();
    let query = '';

    const render = () => {
      const it = design.secs[bay]?.[index];
      const own = it?.decor;
      const mats = resolveMaterials(design);
      const currentId = own ?? (it?.f ? defaultMaterials(it.f).frontDecorId : mats.frontDecorId);
      wrap.innerHTML = scopeBar(!!own, 'this front')
        + `<input type="search" class="lp-search" placeholder="Search wood, linen, leather, colour…" value="${esc(query)}">`
        + '<div class="mp-body" data-drawer-body></div>';

      wrap.querySelector<HTMLButtonElement>('[data-leaf-reset]')?.addEventListener('click', () => { setItemDecor(bay, index, null); render(); });
      const search = wrap.querySelector<HTMLInputElement>('.lp-search')!;
      const body = wrap.querySelector<HTMLElement>('[data-drawer-body]')!;
      const cardHtml = (sku: BoardDecorSKU) => decorCardHtml(sku, currentId, 'data-drawer-decor-id');

      const renderBody = () => {
        if (query.trim()) {
          const hits = browseMaterials(decors, 'drawers', query.trim(), 'all', translate);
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

  return { leafStylePopover, leafHandlePopover, leafMaterialPopover, drawerMaterialPopover };
}
