import type { MarketingCopy } from './copy';
import type { Guide } from './guides';
import { escapeHtml as e } from './seo';
import { SKETCH_FRAME } from '../../domain/sketch/sketch-rules';
import { sketchForSize } from '../../domain/sketch/sketch-for-size';
import { drawingFromSketch, recognize } from '../../domain/sketch/sketch-recognize';
import { sketchCanvasMarkup } from '../sketch/sketch-canvas';
import type { Sketch } from '../../domain/sketch/sketch';
import { WARDROBE_START, wardrobePlannerHref, wardrobeSketchSpec } from './wardrobe-planner-spec';

/**
 * The wardrobe designer page's opening: the size typed, a wardrobe drawn for it at once (as Sketch draws it), and
 * Build it in 3D, which opens the editor on that same piece. Only a picture: it is changed in the editor.
 * The first drawing is written into the page, so it shows before any script runs; wardrobe-planner.ts draws it again
 * for each size typed.
 */

/** The page's starting piece in 3D: the header's link and the button before the script takes them over. */
export const wardrobeStartHref = (lang: string) => wardrobePlannerHref(lang, wardrobeSketchSpec(sketchForSize(WARDROBE_START)));

/** The drawing of a sketch, framed: Sketch's own picture, doors and drawers as drawn, without the sheet's grid or sizes. */
export function wardrobeDrawing(sketch: Sketch): string {
  const drawing = drawingFromSketch(sketch), seen = recognize(drawing), box = seen.box!;
  const view = { x0: box.x0 - 20, x1: box.x1 + 20, y0: box.y0 - 20, y1: box.y1 + 20 }, px = (view.x1 - view.x0) / 700;
  return `<svg class="sk-svg" viewBox="${view.x0} ${-view.y1} ${view.x1 - view.x0} ${view.y1 - view.y0}" role="img"`
    + ` aria-label="Front drawing of a ${sketch.w} by ${sketch.h} cm wardrobe">${sketchCanvasMarkup({ drawing, seen, px, view, thumb: true })}</svg>`;
}

export function wardrobeHero(c: MarketingCopy, guide: Guide, breadcrumb: string): string {
  const field = (key: keyof typeof WARDROBE_START, label: string) => {
    const [min, max] = SKETCH_FRAME[key];
    return `<label><span>${label}</span><input name="${key}" type="number" inputmode="decimal" min="${min}" max="${max}" step="0.1"`
      + ` value="${WARDROBE_START[key]}" required data-name="${label.toLowerCase()}" aria-label="${label} in centimetres"><i aria-hidden="true">cm</i></label>`;
  };
  return `<section class="wardrobe-hero" data-wardrobe-planner>
    ${breadcrumb}
    <div class="wardrobe-hero-head">
      <div class="eyebrow">${e(guide.eyebrow)}</div>
      <h1>Design a fitted wardrobe online.</h1>
      <p class="sub">Type your space and the wardrobe draws itself. Then build it in 3D and make it yours.</p>
    </div>
    <div class="wardrobe-hero-bar">
      <fieldset class="wardrobe-measurements" data-nosnippet>
        <legend class="sr-only">Wardrobe size</legend>
        ${field('w', 'Width')}${field('h', 'Height')}${field('d', 'Depth')}
      </fieldset>
      <a class="btn wardrobe-build" data-wardrobe-open href="${e(wardrobeStartHref(c.lang))}">Build it in 3D <span aria-hidden="true">→</span></a>
    </div>
    <div class="wardrobe-sketch" data-wardrobe-sketch data-nosnippet>${wardrobeDrawing(sketchForSize(WARDROBE_START))}</div>
    <p class="wardrobe-planner-status" role="status" data-nosnippet></p>
  </section>`;
}
