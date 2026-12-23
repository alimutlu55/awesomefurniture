import { SKETCH_CATALOG_GROUPS, type SketchCatalogGroup, type SketchTemplate } from '../../domain/sketch/sketch-catalog';
import { drawingFromSketch, recognize } from '../../domain/sketch/sketch-recognize';
import { esc } from '../../../kit/presentation/editor-format.js';
import { sketchCanvasMarkup } from './sketch-canvas';

/** "Start from…": the ready pieces a business offers, a group at a time, each drawn by the sheet's own drawing code. A
 * card's click is the sheet's (`data-sketch-template`). */
const pictures = new WeakMap<SketchTemplate, string>();

export function catalogPicture(t: SketchTemplate): string {
  const cached = pictures.get(t);
  if (cached) return cached;
  const drawing = drawingFromSketch(t.sketch), seen = recognize(drawing);
  const pad = 4, w = t.sketch.w + 2 * pad, h = t.sketch.h + 2 * pad, px = Math.max(w / 72, h / 64);
  const svg = `<svg class="skc-thumb" viewBox="${-pad} ${-t.sketch.h - pad} ${w} ${h}" aria-hidden="true">`
    + sketchCanvasMarkup({ drawing, seen, px, view: { x0: -pad, x1: t.sketch.w + pad, y0: -pad, y1: t.sketch.h + pad }, thumb: true }) + '</svg>';
  pictures.set(t, svg);
  return svg;
}

/** The groups that hold a shown template; a group with none is not drawn. */
export const catalogGroups = (templates: readonly SketchTemplate[]) => SKETCH_CATALOG_GROUPS.filter(g => templates.some(t => t.group === g.key));

/** The bar for `templates` (what the business shows), open on `group`, or on the first group that holds one. With nothing
 * at all, one line says so. */
export function catalogMarkup(group: SketchCatalogGroup, templates: readonly SketchTemplate[]): string {
  const head = `<header class="skm-head"><span><small>Start from</small><b>A ready piece to redraw</b></span>`
    + `<button type="button" class="skm-x" data-catalog-toggle aria-label="Close">×</button></header>`;
  const groups = catalogGroups(templates), open = groups.find(g => g.key === group)?.key ?? groups[0]?.key;
  if (!open) return head + `<p class="skb-none">Nothing ready-made here: draw your own.</p>`;
  return head + `<div class="skb-tabs" role="tablist">${groups.map(g =>
      `<button type="button" role="tab" data-catalog-group="${g.key}" aria-selected="${g.key === open}">${esc(g.label)}</button>`).join('')}</div>`
    + `<div class="skb-cards">${templates.filter(t => t.group === open).map(t =>
      `<button type="button" class="skb-card" data-sketch-template="${t.id}">${catalogPicture(t)}<span>${esc(t.name)}</span></button>`).join('')}</div>`;
}
