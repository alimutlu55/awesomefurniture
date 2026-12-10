import { getDecor } from '../../domain/materials/decor-catalog';
import { browseMaterials, type MaterialFilter } from '../../domain/materials/material-browser';
import type { BoardDecorSKU } from '../../domain/materials/decor-types';
import type { CatalogPort } from '../../domain/catalog/catalog-port';

// The cards, rows and bars the per-door and drawer popovers (`leaf-popovers.ts`) draw.

/** The materials the business offers (B68): every list below is drawn from these, never from every known one. */
export const offeredDecors = (catalog: CatalogPort): readonly BoardDecorSKU[] => catalog.offered('materials').map(entry => entry.item);
/** The decor saved on the piece, offered or not (D3), for showing it as the current choice. */
export const decorOf = (id: string): BoardDecorSKU | undefined => { try { return getDecor(id); } catch { return undefined; } };
/** `skus` with the current decor first when the business no longer offers it, so a saved choice still shows as chosen. */
export const withCurrent = (skus: readonly BoardDecorSKU[], currentId: string, fits: (sku: BoardDecorSKU) => boolean): readonly BoardDecorSKU[] => {
  if (skus.some(sku => sku.id === currentId)) return skus;
  const current = decorOf(currentId);
  return current && fits(current) ? [current, ...skus] : skus;
};

export const ROW_TITLES: Partial<Record<MaterialFilter, string>> = {
  neutral: 'White & grey', oak: 'Light wood', dark: 'Dark wood', color: 'Colours',
  stone: 'Stone & concrete', textile: 'Textile & linen', veneer: 'Real wood veneer',
  gloss: 'High gloss', metal: 'Metal',
};
export const SOLID_ROW_ORDER: readonly MaterialFilter[] = ['neutral', 'oak', 'dark', 'color', 'stone', 'textile', 'veneer', 'gloss', 'metal'];
export const ROW_PREVIEW = 6;

export const isMirrorSku = (sku: { readonly construction?: string | undefined; readonly glassStyle?: string | undefined; readonly name: string; readonly id: string }) =>
  sku.construction === 'mirror' || !!sku.glassStyle?.endsWith('mirror') || /mirror/i.test(sku.name + sku.id);

export const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export const scopeBar = (own: boolean, noun = 'this door') =>
  `<div class="lp-bar"><span>${own ? `Custom for ${noun}` : 'Using cabinet default'}</span>`
  + `${own ? '<button type="button" class="lp-reset" data-leaf-reset>Use default</button>' : ''}</div>`;

export const decorCardHtml = (sku: BoardDecorSKU, currentId: string, dataAttr: string) => {
  const on = currentId === sku.id;
  const media = sku.pbr.swatchUrl ? `<img src="${esc(sku.pbr.swatchUrl)}" alt="" loading="lazy">` : '';
  return `<button type="button" class="mp-card${on ? ' on' : ''}" ${dataAttr}="${esc(sku.id)}" aria-pressed="${on}">`
    + `<i style="background:${sku.pbr.baseHex}">${media}</i><small>${esc(sku.manufacturer ?? '')}</small><b>${esc(sku.name)}</b></button>`;
};

/** A row holding the current decor alone when the business does not offer it for `zone` (D3: a saved choice still shows,
 * chosen), else nothing. */
export const currentRow = (decors: readonly BoardDecorSKU[], zone: 'fronts' | 'drawers', currentId: string, cardHtml: (sku: BoardDecorSKU) => string) => {
  if (browseMaterials(decors, zone).some(sku => sku.id === currentId)) return '';
  const current = decorOf(currentId);
  return current ? `<section class="mp-row" data-row="current"><div class="mp-rowhead"><h4>Current</h4></div><div class="mp-cards">${cardHtml(current)}</div></section>` : '';
};
