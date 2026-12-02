import { SKETCH_CATALOG, SKETCH_CATALOG_GROUPS, type SketchCatalogGroup } from '../../domain/sketch/sketch-catalog';
import { drawingFromSketch, recognize } from '../../domain/sketch/sketch-recognize';
import { esc } from '../editor/editor-format.js';
import { sketchCanvasMarkup } from './sketch-canvas';

/** The catalogue under the sheet: a tab per group and a card per ready sketch, each card drawn by the sheet's own
 * drawing code. A card's click is the sheet's (`data-template`). */
const pictures = new Map<string, string>();

function picture(id: string): string {
  const cached = pictures.get(id);
  if (cached) return cached;
  const t = SKETCH_CATALOG.find(x => x.id === id)!, drawing = drawingFromSketch(t.sketch), seen = recognize(drawing);
  const pad = 4, w = t.sketch.w + 2 * pad, h = t.sketch.h + 2 * pad, px = Math.max(w / 92, h / 72);
  const svg = `<svg class="skc-thumb" viewBox="${-pad} ${-t.sketch.h - pad} ${w} ${h}" aria-hidden="true">`
    + sketchCanvasMarkup({ drawing, seen, px, view: { x0: -pad, x1: t.sketch.w + pad, y0: -pad, y1: t.sketch.h + pad }, thumb: true }) + '</svg>';
  pictures.set(id, svg);
  return svg;
}

export function catalogBarMarkup(group: SketchCatalogGroup, open: boolean): string {
  return `<div class="skb-head"><button type="button" class="skb-toggle" data-catalog-toggle aria-expanded="${open}">Catalog <span aria-hidden="true">${open ? '▾' : '▴'}</span></button>`
    + `<div class="skb-tabs" role="tablist">${SKETCH_CATALOG_GROUPS.map(g =>
      `<button type="button" role="tab" data-catalog-group="${g.key}" aria-selected="${g.key === group}">${esc(g.label)}</button>`).join('')}</div></div>`
    + (open ? `<div class="skb-cards">${SKETCH_CATALOG.filter(t => t.group === group).map(t =>
      `<button type="button" class="skb-card" data-sketch-template="${t.id}" title="${esc(t.name)}">${picture(t.id)}<span>${esc(t.name)}</span></button>`).join('')}</div>` : '');
}
