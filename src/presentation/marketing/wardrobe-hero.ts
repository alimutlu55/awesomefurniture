import type { MarketingCopy } from './copy';
import type { Guide } from './guides';
import { escapeHtml as e } from './seo';
import { SKETCH_FRAME } from '../../domain/sketch/sketch-rules';
import { sketchForSize } from '../../domain/sketch/sketch-for-size';
import { drawingFromSketch, recognize } from '../../domain/sketch/sketch-recognize';
import { sketchCanvasMarkup } from '../sketch/sketch-canvas';
import { WARDROBE_START, wardrobePlannerHref, wardrobeSketchSpec } from './wardrobe-planner-spec';

/**
 * The wardrobe designer page's opening: the size typed, a wardrobe drawn for it at once, every space a tap away from
 * changing, and Build it in 3D, which opens the editor on that same piece. The first drawing is written into the page, so
 * it shows before any script runs; wardrobe-planner.ts then makes it the editor's own Sketch.
 */

/** The page's starting piece in 3D: the header's link and the button before the script takes them over. */
export const wardrobeStartHref = (lang: string) => wardrobePlannerHref(lang, wardrobeSketchSpec(sketchForSize(WARDROBE_START)));

/** The first drawing, framed with room for its sizes below and to the left. */
function startDrawing(): string {
  const drawing = drawingFromSketch(sketchForSize(WARDROBE_START)), seen = recognize(drawing), box = seen.box!;
  const view = { x0: box.x0 - 70, x1: box.x1 + 40, y0: box.y0 - 40, y1: box.y1 + 20 }, px = (view.x1 - view.x0) / 1100;
  return `<svg class="sk-svg" viewBox="${view.x0} ${-view.y1} ${view.x1 - view.x0} ${view.y1 - view.y0}" aria-hidden="true">`
    + sketchCanvasMarkup({ drawing, seen, px, view }) + '</svg>';
}

export function wardrobeHero(c: MarketingCopy, guide: Guide, breadcrumb: string): string {
  const field = (key: keyof typeof WARDROBE_START, label: string) => {
    const [min, max] = SKETCH_FRAME[key];
    return `<label><span>${label}</span><input name="${key}" type="number" inputmode="decimal" min="${min}" max="${max}" step="0.1"`
      + ` value="${WARDROBE_START[key]}" required aria-label="${label} in centimetres"><i aria-hidden="true">cm</i></label>`;
  };
  return `<section class="wardrobe-hero" data-wardrobe-planner>
    ${breadcrumb}
    <div class="wardrobe-hero-head">
      <div class="eyebrow">${e(guide.eyebrow)}</div>
      <h1>Design a fitted wardrobe online.</h1>
      <p class="sub">Type your space and the wardrobe draws itself. Tap any part to change it, then build it in 3D.</p>
    </div>
    <div class="wardrobe-hero-bar">
      <fieldset class="wardrobe-measurements" data-nosnippet>
        <legend class="sr-only">Wardrobe size</legend>
        ${field('w', 'Width')}${field('h', 'Height')}${field('d', 'Depth')}
      </fieldset>
      <a class="btn wardrobe-build" data-wardrobe-open href="${e(wardrobeStartHref(c.lang))}">Build it in 3D <span aria-hidden="true">→</span></a>
    </div>
    <div class="wardrobe-sketch" data-wardrobe-sketch data-nosnippet>${startDrawing()}</div>
    <div class="wardrobe-sketch-foot" data-nosnippet>
      <p class="wardrobe-planner-status" role="status">Tap a space to choose its doors and what goes inside.</p>
      <button type="button" class="text-link wardrobe-redraw" data-wardrobe-redraw hidden>Draw it again for this size</button>
    </div>
  </section>`;
}
