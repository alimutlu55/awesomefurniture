import type { TrackEvent } from '../../usage/application/analytics-port';
import { createSketchCommands } from '../../ideas/application/commands/sketch-commands';
import { resizeFrame } from '../../furniture/domain/sketch/sketch-edits';
import type { SketchDrawing } from '../../ideas/domain/sketch/sketch-panels';
import { readInk } from '../../ideas/domain/sketch/ink/ink-read';
import { drawingFromSketch, recognize, tidyFrame } from '../../ideas/domain/sketch/sketch-recognize';
import { sketchCanvasMarkup } from '../../ideas/presentation/sketch/sketch-canvas';
import { createSketchView } from '../../ideas/presentation/sketch/sketch-view';
import { emptyWardrobe } from './wardrobe-hero';
import { WARDROBE_START, landingEditorHref } from './wardrobe-planner-spec';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

type Size = { w: number; h: number; d: number };
const ENGLISH_HINT = 'Draw a line across for a shelf, or up and down for a divider.';
const ENGLISH_INVALID = 'Enter a {name} between {min} and {max} cm.';

/** The marketing page's wardrobe planner, built with the studio's items. */
export function createWardrobePlanner({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createWardrobePlanner');

  /**
   * The wardrobe designer page's drawing (wardrobe-hero.ts): the empty carcass for the size typed, and lines drawn in it
   * freely, as ink, become boards when the pen lifts, read as Sketch reads them (`readInk`: across a shelf, up and down a
   * divider, snapped to the boards they meet; a scratch-out takes one away). That is all it
   * does; Undo takes the last line back. A size typed with nothing drawn draws the carcass again, and after, stretches
   * what was drawn. Build it in 3D (and the header's link) opens the editor on the piece as drawn; untouched, it takes
   * someone who has used the editor before (`returning`) back to their latest design (`landingEditorHref`).
   */
  function mountWardrobePlanner(root: HTMLElement, track: TrackEvent = () => {}, returning = false) {
    const doc = root.ownerDocument;
    const inputs = Array.from(root.querySelectorAll<HTMLInputElement>('.wardrobe-measurements input'));
    const status = root.querySelector<HTMLElement>('.wardrobe-planner-status')!;
    const card = root.querySelector<HTMLElement>('[data-wardrobe-sketch]')!;
    const undo = root.querySelector<HTMLButtonElement>('[data-wardrobe-undo]')!;
    const links = doc.querySelectorAll<HTMLAnchorElement>('[data-wardrobe-open]');
    // The page's own language, where it gives one (the home page in every language; the wardrobe page is English).
    const HINT = status.dataset.hint || ENGLISH_HINT, INVALID = status.dataset.invalid || ENGLISH_INVALID;
    const { check } = createSketchCommands({ active: () => { throw new Error('No piece on this page.'); }, checkpoint: () => {}, studioCtx });
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('sk-svg');
    svg.setAttribute('role', 'img');
    const view = createSketchView(svg, fn => requestAnimationFrame(() => fn()));
    const typed = (): Size => Object.fromEntries(inputs.map(input => [input.name, input.valueAsNumber])) as Size;
    let drawing: SketchDrawing = drawingFromSketch(emptyWardrobe(WARDROBE_START));
    let past: SketchDrawing[] = [], said = HINT, pending = 0;
    let stroke: { path: { x: number; y: number }[]; touch: boolean; id: number } | null = null;
    const done = new Set<string>();
    const once = (event: 'landing_size_changed' | 'landing_sketch_drawn') => { if (!done.has(event)) { done.add(event); track(event, {}); } };

    function render() {
      const seen = recognize(drawing), problems = seen.sketch ? check(seen.sketch).problems : [];
      view.apply();
      svg.setAttribute('aria-label', seen.sketch ? `Front drawing of a ${seen.sketch.w} by ${seen.sketch.h} cm wardrobe` : 'Front drawing of a wardrobe');
      const badCells = new Set(problems.map(p => p.path).filter(p => p !== 'frame'));
      svg.innerHTML = sketchCanvasMarkup({ drawing, seen, px: view.px(), view: view.visible(), badCells }) + ink();
      undo.hidden = !past.length;
      const wrong = seen.problems[0]?.message ?? problems[0]?.message;
      status.textContent = wrong ?? said;
      status.classList.toggle('is-bad', !!wrong);
      const changed = past.length > 0 || done.has('landing_size_changed');
      const href = wrong ? null : landingEditorHref(doc.documentElement.lang, seen.sketch ?? null, { returning, changed });
      links.forEach(link => {
        if (href) { link.href = href; link.removeAttribute('aria-disabled'); } else { link.removeAttribute('href'); link.setAttribute('aria-disabled', 'true'); }
      });
    }
    const frame = () => { view.fit(drawing, { top: 40, bottom: 60 }); render(); };
    const change = (next: SketchDrawing) => { past.push(drawing); drawing = tidyFrame(next); said = HINT; render(); };

    // One finger or the mouse draws as a pen: the line shows as ink, and is read as Sketch reads it when it is let go.
    const at = (e: PointerEvent) => view.toWorld(e.clientX, e.clientY);
    /** The line being drawn, as drawn. */
    function ink() {
      if (!stroke || stroke.path.length < 2) return '';
      const d = stroke.path.map((p, i) => `${i ? 'L' : 'M'}${Math.round(p.x * 10) / 10} ${Math.round(-p.y * 10) / 10}`).join('');
      return `<path d="${d}" fill="none" stroke="currentColor" stroke-opacity=".75" stroke-linecap="round" stroke-linejoin="round" stroke-width="${2.4 * view.px()}"/>`;
    }
    svg.addEventListener('pointerdown', e => {
      if (stroke || e.button !== 0) return;
      e.preventDefault();
      svg.setPointerCapture?.(e.pointerId);
      stroke = { path: [at(e)], touch: e.pointerType === 'touch', id: e.pointerId };
    });
    svg.addEventListener('pointermove', e => {
      if (stroke?.id !== e.pointerId) return;
      for (const c of e.getCoalescedEvents?.() ?? [e]) stroke.path.push(at(c));
      render();
    });
    const end = (cancel: boolean) => (e: PointerEvent) => {
      if (stroke?.id !== e.pointerId) return;
      const { path, touch } = stroke;
      path.push(at(e));
      stroke = null;
      if (cancel) { render(); return; }
      // Boards only: nothing else is put in for the visitor (no fronts, no corners).
      const meant = readInk(path, drawing, { scale: view.px(), touch });
      if (meant.kind !== 'drawing') { render(); return; }
      once('landing_sketch_drawn');
      change(meant.drawing);
    };
    svg.addEventListener('pointerup', end(false));
    svg.addEventListener('pointercancel', end(true));
    undo.addEventListener('click', () => { if (past.length) { drawing = past.pop()!; said = HINT; render(); } });

    const applyInputs = () => {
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
    };
    root.querySelector('.wardrobe-measurements')!.addEventListener('input', () => {
      window.clearTimeout(pending);
      pending = window.setTimeout(applyInputs, 250);
    });
    links.forEach(link => link.addEventListener('click', () => {
      track('landing_editor_opened', { from: link.closest('header') ? 'header' : 'hero', changed_size: done.has('landing_size_changed'), drew: done.has('landing_sketch_drawn') });
    }));
    card.replaceChildren(svg, undo);
    new ResizeObserver(frame).observe(card);
    const initialInvalid = inputs.some(input => !input.validity.valid);
    const initialSize = typed();
    if (initialInvalid || initialSize.w !== WARDROBE_START.w || initialSize.h !== WARDROBE_START.h || initialSize.d !== WARDROBE_START.d) {
      applyInputs();
    } else {
      frame();
    }
  }
  return { mountWardrobePlanner };
}
