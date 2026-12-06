import type { TrackEvent } from '../../application/analytics/analytics-port';
import { createSketchCommands } from '../../application/commands/sketch-commands';
import type { Sketch } from '../../domain/sketch/sketch';
import { resizeFrame } from '../../domain/sketch/sketch-edits';
import { settle, sketchForSize } from '../../domain/sketch/sketch-for-size';
import { drawingFromSketch } from '../../domain/sketch/sketch-recognize';
import { createSketchSheet } from '../sketch/sketch-sheet';
import { wardrobePlannerHref, wardrobeSketchSpec } from './wardrobe-planner-spec';

type Size = { w: number; h: number; d: number };

/**
 * The wardrobe designer page's live Sketch (wardrobe-hero.ts): the size fields draw a wardrobe for the size typed, the
 * editor's own Sketch sheet, set in the page, changes any space with a tap, and Build it in 3D opens the editor on the
 * piece drawn. Until a space is changed a new size draws the wardrobe again; after, it stretches what was drawn, and
 * "Draw it again" starts over for the size.
 */
export function mountWardrobePlanner(root: HTMLElement, track: TrackEvent = () => {}) {
  const doc = root.ownerDocument;
  const fieldset = root.querySelector<HTMLFieldSetElement>('.wardrobe-measurements')!;
  const inputs = Array.from(fieldset.querySelectorAll<HTMLInputElement>('input'));
  const status = root.querySelector<HTMLElement>('.wardrobe-planner-status')!;
  const redraw = root.querySelector<HTMLButtonElement>('[data-wardrobe-redraw]')!;
  const host = root.querySelector<HTMLElement>('[data-wardrobe-sketch]')!;
  const links = doc.querySelectorAll<HTMLAnchorElement>('[data-wardrobe-open]');
  const lang = doc.documentElement.lang;
  // The drawing says what to do in its own line; this one is for the size fields.
  const said = '';
  status.textContent = said;
  const commands = createSketchCommands({ active: () => { throw new Error('No piece on this page.'); }, checkpoint: () => {} });
  /** A space changed by hand since the size last drew the wardrobe; what the visitor has done, sent once each. */
  let edited = false, pending = 0;
  const done = new Set<string>();
  const once = (what: 'space' | 'size') => { if (!done.has(what)) { done.add(what); track('landing_sketch_changed', { what }); } };

  const sheet = createSketchSheet({
    dom: { document: doc, $: (selector: string) => doc.querySelector(selector) as HTMLElement },
    lifetime: {
      listen: (target: EventTarget, type: string, fn: EventListener, options?: AddEventListenerOptions) => target.addEventListener(type, fn, options),
      frame: (fn: () => void) => { requestAnimationFrame(() => fn()); },
      observe: (observer: ResizeObserver, target: Element) => observer.observe(target),
    } as never,
    check: sketch => commands.check(sketch),
    finish: () => [],
    inline: host,
    changed: () => { edited = true; redraw.hidden = false; once('space'); update(); },
  });

  function update() {
    const sketch = sheet.sketch;
    links.forEach(link => {
      if (sketch) { link.href = wardrobePlannerHref(lang, wardrobeSketchSpec(sketch)); link.removeAttribute('aria-disabled'); }
      else { link.removeAttribute('href'); link.setAttribute('aria-disabled', 'true'); }
    });
  }
  function drawFor(size: Size) {
    edited = false;
    redraw.hidden = true;
    sheet.open(drawingFromSketch(sketchForSize(size)), 'Build it in 3D');
    requestAnimationFrame(update);
  }
  const size = (): Size | null => {
    const invalid = inputs.find(input => !input.validity.valid);
    inputs.forEach(input => input.setAttribute('aria-invalid', String(!input.validity.valid)));
    if (invalid) {
      status.textContent = `Enter a ${invalid.getAttribute('aria-label')?.split(' ')[0]?.toLowerCase()} between ${invalid.min} and ${invalid.max} cm.`;
      return null;
    }
    status.textContent = said;
    return Object.fromEntries(inputs.map(input => [input.name, input.valueAsNumber])) as Size;
  };

  fieldset.addEventListener('input', () => {
    window.clearTimeout(pending);
    pending = window.setTimeout(() => {
      const next = size();
      if (!next) return;
      once('size');
      if (!edited) { drawFor(next); return; }
      // Changed by hand: what was drawn is stretched to the new size, as Sketch's own size fields do.
      const now: Sketch | null = sheet.sketch;
      const resized = now ? resizeFrame({ ...now, d: next.d }, { w: next.w, h: next.h }) : null;
      if (!resized || 'message' in resized) { status.textContent = resized && 'message' in resized ? resized.message : 'Put the drawing right first.'; return; }
      // A door made too wide by the new size becomes a pair, a fill that no longer fits takes less.
      sheet.set(drawingFromSketch(settle(resized.sketch)));
      update();
    }, 250);
  });
  redraw.addEventListener('click', () => { const next = size(); if (next) drawFor(next); });
  links.forEach(link => link.addEventListener('click', () => {
    track('landing_editor_opened', { from: link.closest('header') ? 'header' : 'hero', edited, changed_size: done.has('size') });
  }));

  host.replaceChildren();
  drawFor(size() ?? { w: 240, h: 240, d: 60 });
}
