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
import { createLeafPopoverCards, decorCardHtml, esc, familyHead, familyName, familyRows, scopeBar } from '../../furniture/presentation/leaf-popover-cards';
import { createFrontHandlePanel } from '../../furniture/presentation/front-handle-panel';
import { translate } from '../../kit/presentation/i18n/language';
import { findField } from '../../kit/presentation/find-bar';
import { createListPage } from '../../kit/presentation/list-page';
import { samplesClass } from '../../kit/presentation/panel-rows';

const TYPE_ART = {
  solid: '<rect x="11" y="3" width="24" height="38" fill="#c7b9a4" stroke="#77736c"/><path d="M30 19v6" stroke="#5d5850" stroke-width="1.4"/>',
  glass: '<rect x="11" y="3" width="24" height="38" fill="#d7e7f2" stroke="#77736c"/><path d="M16 11l10 10M19 26l9 9" stroke="#ffffff" stroke-width="1.3"/>',
  mirror: '<rect x="11" y="3" width="24" height="38" fill="#dfe4e8" stroke="#77736c"/><path d="M15 9l14 14M17 22l12 12" stroke="#ffffff" stroke-width="1.5"/>',
} as const;

const searchField = (placeholder: string, query: string) => `<div class="bar-top">${findField(`class="lp-search" placeholder="${placeholder}" value="${esc(query)}"`)}</div>`;

type LeafDoorType = 'solid' | 'glass' | 'mirror';

/** One front whose finish is chosen. */
interface FrontFinish {
  readonly zone: 'fronts' | 'drawers';
  readonly decors: readonly BoardDecorSKU[];
  /** What it is called where it has a finish of its own. */
  readonly noun?: string;
  /** What its search says, and what it says where nothing is found. */
  readonly search: string;
  readonly none: string;
  /** The finish it has of its own, and the one it shows. */
  own(): string | undefined;
  current(): string;
  /** Null: it follows the piece again. */
  set(id: string | null): void;
  glazing?(): { readonly finishes: readonly BoardDecorSKU[]; readonly heading: string; readonly note: string } | null;
}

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
        return `<button type="button" class="bar-card${on ? ' on' : ''}" data-leaf-type="${key}" aria-pressed="${on}"${disabled && !on ? ' disabled' : ''}>`
          + `<span class="door-art bar-pic"><svg viewBox="0 0 46 44" fill="none" stroke-width="1">${TYPE_ART[key]}</svg>${panelPhoto(key)}</span><span>${label}</span></button>`;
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
        ? `<div class="door-hang bar-head"><span>${finishTitle}</span></div><div class="mp-cards bar-cards three">${typeSkus.map(sku => {
            const on = decorId === sku.id;
            const media = sku.pbr.swatchUrl ? `<img src="${esc(sku.pbr.swatchUrl)}" alt="" loading="lazy">` : '';
            return `<button type="button" class="mp-card bar-card${on ? ' on' : ''}" data-leaf-glass-id="${esc(sku.id)}" aria-pressed="${on}">`
              + `<i class="bar-pic" style="background:${sku.pbr.baseHex}">${media}</i><small>${esc(sku.manufacturer ?? '')}</small><b>${esc(sku.name)}</b></button>`;
          }).join('')}</div>`
        : '';

      wrap.innerHTML = scopeBar(!!ownStyle || (!isSolid && !!ownDecor))
        + styleSection
        + '<div class="door-hang bar-head"><span>Panel</span></div>'
        + `<div class="door-grid bar-cards" role="group" aria-label="Panel">${typeCards}</div>`
        + (design.doors === 'glass' ? '<p class="door-style-note small-note">Switch the cabinet to hinged doors to use solid panels.</p>' : '')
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

  /** The finishes of one front, a door's or a drawer's: every family of the Finish library with a search over them, beside the
   * room each with a page of its own (list-page.ts). `glazing`: the finishes of a glass or a mirror door instead. */
  function frontFinishPanel(doc: Pick<Document, 'createElement'>, { zone, decors, noun, search, none, own, current, set, glazing = () => null }: FrontFinish): HTMLElement {
    const wrap = doc.createElement('div'), panel = doc.createElement('div'), opened = new Set<MaterialFilter>();
    wrap.className = 'mp'; panel.className = 'leaf-panel';
    let query = '';
    const find = (question: string, family: MaterialFilter = 'all') => browseMaterials(decors, zone, question, family, translate).filter(s => s.category !== 'glass_mirror');
    const cardHtml = (sku: BoardDecorSKU) => decorCardHtml(sku, current(), 'data-front-decor');
    const page = createListPage({ document: doc, classes: samplesClass(true), search: 'Search by name or code…', none, page: 60 });
    wrap.append(panel, page.host);

    function drawRows() {
      const glass = glazing(), body = panel.querySelector<HTMLElement>('.mp-body')!;
      if (glass) {
        body.innerHTML = `<section class="mp-row">${familyHead(glass.heading)}<div class="${samplesClass(true)}">${glass.finishes.map(cardHtml).join('')}</div></section>`
          + `<p class="door-style-note small-note">${glass.note}</p>`;
      } else if (query.trim()) {
        const hits = find(query.trim());
        body.innerHTML = hits.length ? `<div class="${samplesClass(true)}">${hits.map(cardHtml).join('')}</div>` : `<p class="door-style-note small-note">${none}</p>`;
      } else body.innerHTML = currentRow(decors, zone, current(), cardHtml) + familyRows(decors, zone, opened, cardHtml);
    }
    function draw() {
      panel.innerHTML = scopeBar(!!own(), noun) + (glazing() ? '' : searchField(search, query)) + '<div class="mp-body"></div>';
      const field = panel.querySelector<HTMLInputElement>('.lp-search');
      if (field) field.oninput = () => { query = field.value; drawRows(); };
      drawRows();
      for (const card of page.host.querySelectorAll<HTMLElement>('[data-front-decor]')) {
        const on = card.dataset.frontDecor === current();
        card.classList.toggle('on', on); card.setAttribute('aria-pressed', String(on));
      }
    }
    wrap.onclick = event => {
      const pressed = (event.target as HTMLElement).closest<HTMLElement>('button'), { frontDecor, leafReset } = pressed?.dataset ?? {}, family = pressed?.dataset.family as MaterialFilter | undefined;
      if (frontDecor !== undefined) { set(frontDecor); draw(); }
      else if (leafReset !== undefined) { set(null); draw(); }
      else if (family && wrap.closest('[data-left-bar]')) {
        page.open(familyName(family), question => find(question, family).map(sku => () => cardHtml(sku)), () => panel.querySelector<HTMLElement>(`[data-family="${family}"]`));
      } else if (family) { if (!opened.delete(family)) opened.add(family); drawRows(); }
    };
    draw();
    return wrap;
  }

  /** One door leaf's finish. */
  function leafMaterialPopover(
    doc: Pick<Document, 'createElement'>,
    design: EditorDesign,
    leafKey: string,
    setLeafDecor: (key: string, decorId: string | null) => boolean,
  ): HTMLElement {
    const decors = offeredDecors(), own = () => design.fronts?.leaves?.[leafKey]?.decor, current = () => own() ?? resolveMaterials(design).frontDecorId;
    return frontFinishPanel(doc, {
      zone: 'fronts', decors, search: 'Search wood, matte, stone, colour…', none: 'No solid finishes match your search.', own, current, set: id => { setLeafDecor(leafKey, id); },
      glazing() {
        const type = leafDoorType(design, leafKey), mirror = type === 'mirror';
        if (type === 'solid') return null;
        const ofType = (s: BoardDecorSKU) => s.category === 'glass_mirror' && isMirror(s) === mirror;
        return { finishes: withCurrent(browseMaterials(decors, 'fronts', '', 'glass').filter(ofType), current(), ofType), heading: mirror ? 'Mirror finishes' : 'Glass finishes',
          note: `Showing ${type} finishes for this door. Change door type in Style for ${mirror ? 'solid or glass' : 'solid or mirror'}.` };
      },
    });
  }

  /** One drawer's finish: its front's, so a board for boxes alone is none. */
  function drawerMaterialPopover(
    doc: Pick<Document, 'createElement'>,
    design: EditorDesign,
    bay: number,
    index: number,
    setItemDecor: (bay: number, index: number, decorId: string | null) => boolean,
  ): HTMLElement {
    const item = () => design.secs[bay]?.[index], own = () => item()?.decor;
    return frontFinishPanel(doc, {
      zone: 'drawers', decors: offeredDecors().filter(sku => !forBoxesAlone(sku)), noun: 'this front', search: 'Search wood, linen, leather, colour…', none: 'No drawer finishes match your search.',
      own, current: () => { const family = item()?.f; return own() ?? (family ? defaultMaterials(family) : resolveMaterials(design)).frontDecorId; },
      set: id => { setItemDecor(bay, index, id); },
    });
  }

  return { leafStylePopover, leafHandlePopover, leafMaterialPopover, drawerMaterialPopover };
}
