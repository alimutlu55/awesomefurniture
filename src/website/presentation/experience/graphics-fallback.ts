import type { FurnitureOffer } from '../../../furniture/domain/furniture-offer';
import type { SpecOffer } from '../../../spec/application/spec-offer';
import { starterLayouts } from '../../../ideas/application/projects/starter-layouts';
import { gallery, type Layout } from './gallery';
import look from '../../../kit/presentation/look.css?raw';
import css from './first-visit.css?raw';
import { esc } from '../../../kit/presentation/editor-format.js';

/** No renderer is needed to choose a layout or transfer its starter link. */
export function graphicsFallback(root: ShadowRoot | HTMLElement, offer: FurnitureOffer, spec: SpecOffer, auto: boolean, brand: string, initial?: string) {
  const rooms = starterLayouts(spec, auto);
  if (!rooms.length) return false;
  const style = document.createElement('style');
  style.textContent = look + css;
  const panel = document.createElement('div');
  root.replaceChildren(style, panel);
  function show(layout: Layout) {
    const url = new URL(location.pathname, location.origin);
    url.searchParams.set('starter', 'room');
    url.searchParams.set('room', layout.id);
    panel.className = 'fv-gallery fv-fallback';
    panel.innerHTML = `<header><strong>${esc(brand)}</strong></header>
      <article><img src="/onboarding/${encodeURIComponent(layout.id)}.jpg" alt="">
      <small>You picked</small><b>${esc(layout.label)}</b>
      <h1>This device can’t show 3D right now</h1>
      <p>Open this layout on a computer or another phone. Everything you picked comes with it.</p>
      <button data-copy>Copy the link</button><a href="mailto:?body=${encodeURIComponent(url.href)}">Send it to myself</a>
      <button data-retry>Try 3D again</button><button data-back>Back to all rooms</button></article>`;
    panel.scrollTop = 0;
    const copy = panel.querySelector<HTMLButtonElement>('[data-copy]')!;
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText(url.href); copy.textContent = 'Copied'; }
      catch { window.prompt('Copy the link', url.href); }
    };
    panel.querySelector<HTMLButtonElement>('[data-retry]')!.onclick = () => location.assign(url.href);
    panel.querySelector<HTMLButtonElement>('[data-back]')!.onclick = () => browse(layout);
  }
  function browse(previous?: Layout) { gallery(panel, rooms, offer.rooms, brand, show, {}, previous?.item.room); }
  const picked = rooms.find(r => r.id === initial);
  if (picked) show(picked);
  else browse();
  return true;
}
