import { SKETCH_CATALOG, SKETCH_CATALOG_GROUPS, type SketchCatalogGroup } from '../../domain/sketch/sketch-catalog';
import { drawingFromSketch, recognize } from '../../domain/sketch/sketch-recognize';
import { esc } from '../editor/editor-format.js';
import { sketchCanvasMarkup } from './sketch-canvas';

/** "Start from…": the ready pieces, a group at a time, each drawn by the sheet's own drawing code. A card's click is the
 * sheet's (`data-sketch-template`). */
const pictures = new Map<string, string>();

export function catalogPicture(id: string): string {
  const cached = pictures.get(id);
  if (cached) return cached;
  const t = SKETCH_CATALOG.find(x => x.id === id)!, drawing = drawingFromSketch(t.sketch), seen = recognize(drawing);
  const pad = 4, w = t.sketch.w + 2 * pad, h = t.sketch.h + 2 * pad, px = Math.max(w / 72, h / 64);
  const svg = `<svg class="skc-thumb" viewBox="${-pad} ${-t.sketch.h - pad} ${w} ${h}" aria-hidden="true">`
    + sketchCanvasMarkup({ drawing, seen, px, view: { x0: -pad, x1: t.sketch.w + pad, y0: -pad, y1: t.sketch.h + pad }, thumb: true }) + '</svg>';
  pictures.set(id, svg);
  return svg;
}

export function catalogMarkup(group: SketchCatalogGroup): string {
  return `<header class="skm-head"><span><small>Start from</small><b>A ready piece to redraw</b></span>`
    + `<button type="button" class="skm-x" data-catalog-toggle aria-label="Close">×</button></header>`
    + `<div class="skb-tabs" role="tablist">${SKETCH_CATALOG_GROUPS.map(g =>
      `<button type="button" role="tab" data-catalog-group="${g.key}" aria-selected="${g.key === group}">${esc(g.label)}</button>`).join('')}</div>`
    + `<div class="skb-cards">${SKETCH_CATALOG.filter(t => t.group === group).map(t =>
      `<button type="button" class="skb-card" data-sketch-template="${t.id}">${catalogPicture(t.id)}<span>${esc(t.name)}</span></button>`).join('')}</div>`;
}
