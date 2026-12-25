import type { MarketingCopy } from './copy';
import type { Guide } from './guides';
import { escapeHtml as e } from './seo';
import type { HomeCopy } from './home-copy';
import { SKETCH_FRAME } from '../../furniture/domain/sketch/sketch-rules';
import { drawingFromSketch, recognize } from '../../ideas/domain/sketch/sketch-recognize';
import { sketchCanvasMarkup } from '../../ideas/presentation/sketch/sketch-canvas';
import { SKETCH_VERSION, type Sketch } from '../../design/domain/sketch/sketch';
import { WARDROBE_START, wardrobePlannerHref, wardrobeSketchSpec } from './wardrobe-planner-spec';

/**
 * The wardrobe designer page's opening: the size typed, the empty carcass drawn for it at once (as Sketch draws it, on
 * its squared paper, with its sizes), lines drawn in it for shelves and dividers, and Build it in 3D, which opens the
 * editor on the piece as drawn. Nothing is put inside for the visitor. The first drawing is written into the page, so it
 * shows before any script runs; wardrobe-planner.ts takes it over.
 */

/** An empty carcass of a size: sides, top and base, nothing inside. */
export const emptyWardrobe = (size: { readonly w: number; readonly h: number; readonly d: number }): Sketch =>
  ({ version: SKETCH_VERSION, w: size.w, h: size.h, d: size.d, root: { fill: 'empty', front: 'open' } });

/** The page's starting carcass in 3D: the header's link and the button before the script takes them over. */
export const wardrobeStartHref = (lang: string) => wardrobePlannerHref(lang, wardrobeSketchSpec(emptyWardrobe(WARDROBE_START)));

/** Sketch's drawing of a piece, framed with room for its sizes below and to the left, its squared paper filling `screen`
 * (the drawing's box on screen, in pixels: lines and sizes are drawn for it). */
export function wardrobeDrawing(sketch: Sketch, screen = { w: 1130, h: 540 }): string {
  const drawing = drawingFromSketch(sketch), seen = recognize(drawing), box = seen.box!;
  const frame = { x0: box.x0 - 70, x1: box.x1 + 50, y0: box.y0 - 50, y1: box.y1 + 40 };
  const px = Math.max((frame.x1 - frame.x0) / screen.w, (frame.y1 - frame.y0) / screen.h);
  // The paper reaches past the frame to every edge of the box, however its shape compares with the piece's.
  const paper = { x0: frame.x0 - screen.w * px, x1: frame.x1 + screen.w * px, y0: frame.y0 - screen.h * px, y1: frame.y1 + screen.h * px };
  return `<svg class="sk-svg" viewBox="${frame.x0} ${-frame.y1} ${frame.x1 - frame.x0} ${frame.y1 - frame.y0}" role="img"`
    + ` aria-label="Front drawing of an empty ${sketch.w} by ${sketch.h} cm wardrobe">${sketchCanvasMarkup({ drawing, seen, px, view: paper })}</svg>`;
}

export interface HookLabels { readonly width: string; readonly height: string; readonly depth: string; readonly undo: string }
const ENGLISH_HOOK: HookLabels = { width: 'Width', height: 'Height', depth: 'Depth', undo: 'Undo the last line' };

interface SketchControlsCopy {
  readonly tryLabel: string;
  readonly twoBay: string;
  readonly threeBay: string;
  readonly clear: string;
  readonly units: string;
}

const SKETCH_CONTROLS: Readonly<Record<string, SketchControlsCopy>> = {
  en: { tryLabel: 'Quick layout', twoBay: '2-bay', threeBay: '3-bay', clear: 'Clear', units: 'Units' },
  de: { tryLabel: 'Schnellstart', twoBay: '2 Abteile', threeBay: '3 Abteile', clear: 'Leeren', units: 'Einheiten' },
  fr: { tryLabel: 'Aperçu rapide', twoBay: '2 modules', threeBay: '3 modules', clear: 'Effacer', units: 'Unités' },
  es: { tryLabel: 'Inicio rápido', twoBay: '2 módulos', threeBay: '3 módulos', clear: 'Limpiar', units: 'Unidades' },
  pl: { tryLabel: 'Szybki układ', twoBay: '2 sekcje', threeBay: '3 sekcje', clear: 'Wyczyść', units: 'Jednostki' },
  pt: { tryLabel: 'Início rápido', twoBay: '2 módulos', threeBay: '3 módulos', clear: 'Limpar', units: 'Unidades' },
  tr: { tryLabel: 'Hızlı düzen', twoBay: '2 bölmeli', threeBay: '3 bölmeli', clear: 'Temizle', units: 'Birimler' },
};

const controlsFor = (lang: string): SketchControlsCopy => SKETCH_CONTROLS[lang] ?? SKETCH_CONTROLS.en!;

/** The size fields of the drawing: width, height and depth in centimetres (or inches via toggle), within Sketch bounds. */
export function hookFields(labels: HookLabels = ENGLISH_HOOK, lang = 'en'): string {
  const ctrl = controlsFor(lang);
  const field = (key: keyof typeof WARDROBE_START, label: string) => {
    const [min, max] = SKETCH_FRAME[key];
    return `<label><span>${e(label)}</span><input name="${key}" type="number" inputmode="decimal" min="${min}" max="${max}" step="0.1"`
      + ` value="${WARDROBE_START[key]}" data-min-cm="${min}" data-max-cm="${max}" required data-name="${e(label.toLowerCase())}" aria-label="${e(label)} (cm)"><i data-unit-suffix aria-hidden="true">cm</i></label>`;
  };
  return `<div class="wardrobe-hook-controls" data-nosnippet>`
    + `<fieldset class="wardrobe-measurements"><legend class="sr-only">${e(labels.width)} × ${e(labels.height)} × ${e(labels.depth)}</legend>`
    + `${field('w', labels.width)}${field('h', labels.height)}${field('d', labels.depth)}</fieldset>`
    + `<div class="wardrobe-quickbar">`
    + `<div class="wardrobe-presets" role="group" aria-label="${e(ctrl.tryLabel)}">`
    + `<span class="quickbar-label">${e(ctrl.tryLabel)}</span>`
    + `<button type="button" data-sketch-preset="two-bay">${e(ctrl.twoBay)}</button>`
    + `<button type="button" data-sketch-preset="three-bay">${e(ctrl.threeBay)}</button>`
    + `<button type="button" data-sketch-preset="clear">${e(ctrl.clear)}</button>`
    + `</div>`
    + `<div class="unit-toggle" role="group" aria-label="${e(ctrl.units)}">`
    + `<button type="button" data-unit-choice="cm" aria-pressed="true">cm</button>`
    + `<button type="button" data-unit-choice="in" aria-pressed="false">in</button>`
    + `</div>`
    + `</div></div>`;
}

/** The drawing itself, written into the page so it shows before any script runs, with its Undo. */
export function hookSketch(labels: HookLabels = ENGLISH_HOOK): string {
  return `<div class="wardrobe-sketch" data-wardrobe-sketch data-nosnippet>${wardrobeDrawing(emptyWardrobe(WARDROBE_START))}`
    + `<button type="button" class="wardrobe-undo" data-wardrobe-undo aria-label="${e(labels.undo)}" title="${e(labels.undo)}" hidden>`
    + `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg></button></div>`;
}

/** `h`: the page language's own words (home-locales), given by the page so this module, which the browser's drawing
 * also reads, never brings every language's words with it. */
export function wardrobeHero(c: MarketingCopy, h: HomeCopy, guide: Guide, breadcrumb: string): string {
  const s = h.studio, p = h.page;
  return `<section class="wardrobe-hero" data-wardrobe-planner>
    ${breadcrumb}
    <div class="wardrobe-hero-head">
      <div class="eyebrow">${e(guide.eyebrow)}</div>
      <h1>${e(p.wardrobeTitle)} <em>${e(p.wardrobeTitleEm)}</em></h1>
      <p class="sub">${e(p.wardrobeSub)}</p>
    </div>
    <div class="wardrobe-hero-bar">
      ${hookFields(s, c.lang)}
      <a class="btn wardrobe-build" data-wardrobe-open rel="nofollow" href="${e(wardrobeStartHref(c.lang))}">${e(s.build)} <span aria-hidden="true">→</span></a>
    </div>
    ${hookSketch(s)}
    <p class="wardrobe-planner-status" role="status" data-nosnippet data-hint="${e(s.hint)}" data-invalid="${e(s.invalid)}">${e(s.hint)}</p>
  </section>`;
}
