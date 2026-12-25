import { getDecor, swatchPicture } from '../../catalogue/domain/materials/decor-catalog';
import { browseMaterials, type MaterialFilter } from '../../catalogue/domain/materials/material-browser';
import type { BoardDecorSKU } from '../../catalogue/domain/materials/decor-types';
import { keptFirst } from '../../kit/presentation/kept-choice';
import { ROW_PREVIEW, rowLink, samplesClass } from '../../kit/presentation/panel-rows';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

/** The material cards of a door's panels, from the studio's materials. */
export function createLeafPopoverCards({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createLeafPopoverCards');

  // The cards, rows and bars the per-door and drawer popovers (`leaf-popovers.ts`) draw.

  /** The materials the business offers (B68): every list below is drawn from these, never from every known one. */
  const offeredDecors = (): readonly BoardDecorSKU[] => studioCtx.offered('materials').map(entry => entry.item);
  /** The decor saved on the piece, offered or not (D3), for showing it as the current choice. */
  const decorOf = (id: string): BoardDecorSKU | undefined => { try { return getDecor(studioCtx, id); } catch { return undefined; } };
  /** `skus` with the current decor first when the business no longer offers it, so a saved choice still shows as chosen. */
  const withCurrent = (skus: readonly BoardDecorSKU[], currentId: string, fits: (sku: BoardDecorSKU) => boolean): readonly BoardDecorSKU[] =>
    keptFirst(skus, currentId, sku => sku.id, id => { const current = decorOf(id); return current && fits(current) ? current : undefined; }).items;

  /** A row holding the current decor alone when the business does not offer it for `zone` (D3: a saved choice still shows,
   * chosen), else nothing. */
  const currentRow = (decors: readonly BoardDecorSKU[], zone: 'fronts' | 'drawers', currentId: string, cardHtml: (sku: BoardDecorSKU) => string) => {
    if (browseMaterials(decors, zone).some(sku => sku.id === currentId)) return '';
    const current = decorOf(currentId);
    return current ? `<section class="mp-row" data-row="current">${familyHead('Current')}<div class="${samplesClass(true)}">${cardHtml(current)}</div></section>` : '';
  };
  return { offeredDecors, decorOf, withCurrent, currentRow };
}

const ROW_TITLES: Partial<Record<MaterialFilter, string>> = {
  neutral: 'White & grey', oak: 'Light wood', dark: 'Dark wood', color: 'Colours',
  stone: 'Stone & concrete', textile: 'Textile & linen', veneer: 'Real wood veneer',
  gloss: 'High gloss', metal: 'Metal',
};
const SOLID_ROW_ORDER: readonly MaterialFilter[] = ['neutral', 'oak', 'dark', 'color', 'stone', 'textile', 'veneer', 'gloss', 'metal'];
/** What a family of samples is called, and `link`, what opens it out. */
export const familyHead = (title: string, link = '') => `<div class="mp-rowhead bar-head"><h4>${esc(title)}</h4>${link}</div>`;

export const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** Over a front's own choices: that they are its own, and the way back to the piece's. Nothing while it follows the piece. */
export const scopeBar = (own: boolean, noun = 'this door') => own
  ? `<div class="lp-bar"><span>Custom for ${noun}</span><button type="button" class="lp-reset" data-leaf-reset>Use default</button></div>` : '';

export const decorCardHtml = (sku: BoardDecorSKU, currentId: string, dataAttr: string) => {
  const on = currentId === sku.id;
  const picture = swatchPicture(sku), media = picture ? `<img src="${esc(picture)}" alt="" loading="lazy">` : '';
  return `<button type="button" class="mp-card bar-card${on ? ' on' : ''}" ${dataAttr}="${esc(sku.id)}" aria-pressed="${on}">`
    + `<i class="bar-pic" style="background:${sku.pbr.baseHex}">${media}</i><small class="sheet-only">${esc(sku.manufacturer ?? '')}</small><small class="bar-only" translate="no">${esc(`${sku.code} ${sku.surfaceStructure}`)}</small><b>${esc(sku.name)}</b></button>`;
};

export const familyName = (filter: MaterialFilter) => ROW_TITLES[filter] ?? filter;
/** The families of samples of a front, one row each; a row's link names its own (`data-family`). `opened`: those opened out in
 * a sheet. */
export const familyRows = (decors: readonly BoardDecorSKU[], zone: 'fronts' | 'drawers', opened: ReadonlySet<MaterialFilter>, cardHtml: (sku: BoardDecorSKU) => string) =>
  SOLID_ROW_ORDER.map(filter => {
    const all = browseMaterials(decors, zone, '', filter), open = opened.has(filter);
    return all.length ? `<section class="mp-row">${familyHead(familyName(filter), rowLink(all.length, `data-family="${filter}"`, open ? 'Show less' : `All ${all.length}`))}`
      + `<div class="${samplesClass(open)}">${(open ? all : all.slice(0, ROW_PREVIEW)).map(cardHtml).join('')}</div></section>` : '';
  }).join('');
