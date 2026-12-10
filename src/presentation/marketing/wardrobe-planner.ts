import type { TrackEvent } from '../../application/analytics/analytics-port';
import type { OffersFitting } from '../../domain/wardrobe/fitting-offer';
import type { CatalogPort } from '../../domain/catalog/catalog-port';
import { decorCatalog } from '../../domain/materials/decor-catalog';
import { createSketchCommands } from '../../application/commands/sketch-commands';
import { snapToleranceCm } from '../../domain/geometry/alignment';
import { resizeFrame } from '../../domain/sketch/sketch-edits';
import { addPanel, readDrag, type SketchDrawing, type SketchGuide, type SketchPanel } from '../../domain/sketch/sketch-panels';
import { drawingFromSketch, recognize, tidyFrame } from '../../domain/sketch/sketch-recognize';
import { sketchCanvasMarkup } from '../sketch/sketch-canvas';
import { createSketchView } from '../sketch/sketch-view';
import { emptyWardrobe } from './wardrobe-hero';
import { wardrobePlannerHref, wardrobeSketchSpec } from './wardrobe-planner-spec';

type Size = { w: number; h: number; d: number };
type Preview = { panel?: SketchPanel; guides?: readonly SketchGuide[]; bad?: boolean };
const ENGLISH_HINT = 'Draw a line across for a shelf, or up and down for a divider.';
const ENGLISH_INVALID = 'Enter a {name} between {min} and {max} cm.';

/**
 * The wardrobe designer page's drawing (wardrobe-hero.ts): the empty carcass for the size typed, and lines drawn in it
 * become boards as in Sketch (across a shelf, up and down a divider, snapped to the boards they meet). That is all it
 * does; Undo takes the last line back. A size typed with nothing drawn draws the carcass again, and after, stretches
 * what was drawn. Build it in 3D (and the header's link) opens the editor on the piece as drawn.
 */
export function mountWardrobePlanner(root: HTMLElement, offersFitting: OffersFitting, catalog: CatalogPort, track: TrackEvent = () => {}) {
  const doc = root.ownerDocument;
  const inputs = Array.from(root.querySelectorAll<HTMLInputElement>('.wardrobe-measurements input'));
  const status = root.querySelector<HTMLElement>('.wardrobe-planner-status')!;
  const card = root.querySelector<HTMLElement>('[data-wardrobe-sketch]')!;
  const undo = root.querySelector<HTMLButtonElement>('[data-wardrobe-undo]')!;
  const links = doc.querySelectorAll<HTMLAnchorElement>('[data-wardrobe-open]');
  // The page's own language, where it gives one (the home page in every language; the wardrobe page is English).
  const HINT = status.dataset.hint || ENGLISH_HINT, INVALID = status.dataset.invalid || ENGLISH_INVALID;
  const { check } = createSketchCommands({ active: () => { throw new Error('No piece on this page.'); }, checkpoint: () => {}, catalog, materials: decorCatalog, offersFitting });
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('sk-svg');
  svg.setAttribute('role', 'img');
  const view = createSketchView(svg, fn => requestAnimationFrame(() => fn()));
  const typed = (): Size => Object.fromEntries(inputs.map(input => [input.name, input.valueAsNumber])) as Size;
  let drawing: SketchDrawing = drawingFromSketch(emptyWardrobe(typed()));
  let past: SketchDrawing[] = [], said = HINT, pending = 0, preview: Preview | undefined;
  let stroke: { start: { x: number; y: number }; touch: boolean; id: number } | null = null;
  const done = new Set<string>();
  const once = (event: 'landing_size_changed' | 'landing_sketch_drawn') => { if (!done.has(event)) { done.add(event); track(event, {}); } };

  function render() {
    const seen = recognize(drawing), problems = seen.sketch ? check(seen.sketch).problems : [];
    view.apply();
    svg.setAttribute('aria-label', seen.sketch ? `Front drawing of a ${seen.sketch.w} by ${seen.sketch.h} cm wardrobe` : 'Front drawing of a wardrobe');
    const badCells = new Set(problems.map(p => p.path).filter(p => p !== 'frame'));
    svg.innerHTML = sketchCanvasMarkup({ drawing, seen, px: view.px(), view: view.visible(), preview, badCells });
    undo.hidden = !past.length;
    const wrong = seen.problems[0]?.message ?? problems[0]?.message;
    status.textContent = wrong ?? said;
    status.classList.toggle('is-bad', !!wrong);
    const href = seen.sketch && !wrong ? wardrobePlannerHref(doc.documentElement.lang, wardrobeSketchSpec(seen.sketch)) : null;
    links.forEach(link => {
      if (href) { link.href = href; link.removeAttribute('aria-disabled'); } else { link.removeAttribute('href'); link.setAttribute('aria-disabled', 'true'); }
    });
  }
  const frame = () => { view.fit(drawing, { top: 40, bottom: 60 }); render(); };
  const change = (next: SketchDrawing) => { past.push(drawing); drawing = tidyFrame(next); said = HINT; render(); };

  // One finger or the mouse draws; the line is read as Sketch reads it, and shown snapped while it is drawn.
  const at = (e: PointerEvent) => view.toWorld(e.clientX, e.clientY);
  const read = (e: PointerEvent) => readDrag(drawing, stroke!.start, at(e), snapToleranceCm(1 / view.px(), stroke!.touch));
  svg.addEventListener('pointerdown', e => {
    if (stroke || e.button !== 0) return;
    e.preventDefault();
    svg.setPointerCapture?.(e.pointerId);
    stroke = { start: at(e), touch: e.pointerType === 'touch', id: e.pointerId };
  });
  svg.addEventListener('pointermove', e => {
    if (stroke?.id !== e.pointerId) return;
    const drag = read(e);
    preview = drag.kind === 'panel' ? { panel: drag.panel, guides: drag.guides, bad: !!drag.problem } : undefined;
    render();
  });
  const end = (cancel: boolean) => (e: PointerEvent) => {
    if (stroke?.id !== e.pointerId) return;
    const drag = read(e);
    stroke = null; preview = undefined;
    if (cancel || drag.kind !== 'panel') { render(); return; }
    const added = addPanel(drawing, drag);
    if (!added.ok) { said = added.message; render(); return; }
    once('landing_sketch_drawn');
    change(added.drawing);
  };
  svg.addEventListener('pointerup', end(false));
  svg.addEventListener('pointercancel', end(true));
  undo.addEventListener('click', () => { if (past.length) { drawing = past.pop()!; said = HINT; render(); } });

  root.querySelector('.wardrobe-measurements')!.addEventListener('input', () => {
    window.clearTimeout(pending);
    pending = window.setTimeout(() => {
      const invalid = inputs.find(input => !input.validity.valid);
      inputs.forEach(input => input.setAttribute('aria-invalid', String(!input.validity.valid)));
      if (invalid) { status.textContent = INVALID.replace('{name}', invalid.dataset.name ?? '').replace('{min}', invalid.min).replace('{max}', invalid.max); status.classList.add('is-bad'); return; }
      once('landing_size_changed');
      const size = typed();
      if (!past.length) { drawing = drawingFromSketch(emptyWardrobe(size)); frame(); return; }
      // Lines drawn: stretched to the new size, boards in proportion, as Sketch's own size fields do.
      const now = recognize(drawing).sketch, resized = now ? resizeFrame(now, size) : null;
      if (!resized?.ok) { said = resized ? resized.message : 'Put the drawing right first.'; render(); return; }
      change(drawingFromSketch(resized.sketch));
      frame();
    }, 250);
  });
  links.forEach(link => link.addEventListener('click', () => {
    track('landing_editor_opened', { from: link.closest('header') ? 'header' : 'hero', changed_size: done.has('landing_size_changed'), drew: done.has('landing_sketch_drawn') });
  }));
  card.replaceChildren(svg, undo);
  new ResizeObserver(frame).observe(card);
  frame();
}
