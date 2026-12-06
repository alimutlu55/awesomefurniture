import type { TrackEvent } from '../../application/analytics/analytics-port';
import { sketchForSize } from '../../domain/sketch/sketch-for-size';
import { wardrobeDrawing } from './wardrobe-hero';
import { wardrobePlannerHref, wardrobeSketchSpec } from './wardrobe-planner-spec';

/**
 * The wardrobe designer page's drawing (wardrobe-hero.ts), kept to the size typed: each size draws the wardrobe again
 * and points Build it in 3D (and the header's link) at that piece.
 */
export function mountWardrobePlanner(root: HTMLElement, track: TrackEvent = () => {}) {
  const doc = root.ownerDocument;
  const inputs = Array.from(root.querySelectorAll<HTMLInputElement>('.wardrobe-measurements input'));
  const status = root.querySelector<HTMLElement>('.wardrobe-planner-status')!;
  const picture = root.querySelector<HTMLElement>('[data-wardrobe-sketch]')!;
  const links = doc.querySelectorAll<HTMLAnchorElement>('[data-wardrobe-open]');
  let pending = 0, typed = false;

  root.querySelector('.wardrobe-measurements')!.addEventListener('input', () => {
    window.clearTimeout(pending);
    pending = window.setTimeout(() => {
      const invalid = inputs.find(input => !input.validity.valid);
      inputs.forEach(input => input.setAttribute('aria-invalid', String(!input.validity.valid)));
      status.textContent = invalid ? `Enter a ${invalid.dataset.name} between ${invalid.min} and ${invalid.max} cm.` : '';
      if (invalid) return;
      const sketch = sketchForSize(Object.fromEntries(inputs.map(input => [input.name, input.valueAsNumber])) as { w: number; h: number; d: number });
      picture.innerHTML = wardrobeDrawing(sketch);
      const href = wardrobePlannerHref(doc.documentElement.lang, wardrobeSketchSpec(sketch));
      links.forEach(link => { link.href = href; });
      if (!typed) { typed = true; track('landing_size_changed', {}); }
    }, 200);
  });
  links.forEach(link => link.addEventListener('click', () => {
    track('landing_editor_opened', { from: link.closest('header') ? 'header' : 'hero', changed_size: typed });
  }));
}
