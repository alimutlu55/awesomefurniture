import { Vector3, type Camera } from 'three';
import type { Studio } from '../../design/domain/studio/studio';
import { nearestSpot } from '../domain/viewed-wall';
import { placementAt, viewedPlacement } from './viewed-placement';

// Only the synchronous Add action sees this point. Click and keyboard additions keep their normal placement.
const drops = new WeakMap<HTMLElement, {x:number; y:number; floor:FloorPoint | undefined}>();
interface FloorPoint { readonly x: number; readonly z: number }
/** Where a point of the page lies on the floor of the plan drawn over the canvas; none while the plan is away. */
type FloorAt = (clientX: number, clientY: number) => FloorPoint | undefined;
const plans = new WeakMap<HTMLElement, FloorAt>();
/** Tells where a card dropped on the plan over `canvas` lands. */
export const dropsOnPlan = (canvas: HTMLElement, floorAt: FloorAt) => { plans.set(canvas, floorAt); };
/** `focus`: the point the camera is focused on (its orbit target). A card dropped on the room is focused where it lands
 * on the floor instead, so it goes into the room it was dropped on. On the plan it goes to the wall nearest that point. */
export function catalogPlacement(studio: Studio | null | undefined, camera: Camera, canvas: HTMLElement, focus?: FloorPoint) {
  const p = drops.get(canvas);
  if (studio && p?.floor) return placementAt(nearestSpot(studio, p.floor));
  const ray = p && new Vector3(p.x,p.y,.5).unproject(camera).sub(camera.position).normalize();
  const landed = ray && ray.y < -1e-6 ? camera.position.clone().addScaledVector(ray, -camera.position.y / ray.y) : undefined;
  return viewedPlacement(studio,camera,ray,landed ?? focus);
}

/** A finger that moves the way the list scrolls scrolls it (the card's `touch-action`: sideways in a phone's rail, up and down
 * in the left bar); a drag the other way carries the piece onto the room. */
export function bindCatalogDrag(container: HTMLElement) {
  const app = container.closest<HTMLElement>('[data-editor-id="app"]');
  const canvas = app?.querySelector<HTMLElement>('[data-editor-id="c"]');
  if (!canvas || !app) return;
  container.onpointerdown = event => {
    const card = (event.target as Element).closest<HTMLButtonElement>('.fc-product');
    if (card?.hasAttribute('data-design-card') || (event.pointerType === 'touch' && card?.closest('.expanded'))) return;
    if (!card || !event.isPrimary || event.button !== 0 || !card.closest('[data-add-context="furniture"]')) return;
    const {pointerId,clientX,clientY} = event;
    let ghost: HTMLElement | undefined;
    function move(e: PointerEvent) {
      if (e.pointerId !== pointerId) return;
      if (!ghost) {
        const dx = Math.abs(e.clientX-clientX), dy = Math.abs(e.clientY-clientY);
        if (dx+dy < 10) return;
        if (e.pointerType === 'touch' && getComputedStyle(card!).touchAction.includes(dx>dy ? 'pan-x' : 'pan-y')) { cleanup(); return; }
        card!.setPointerCapture(pointerId);
        ghost = card!.ownerDocument.createElement('div');
        ghost.className = 'fc-ghost';
        const image = card!.querySelector('img,svg');
        if (image) ghost.append(image.cloneNode(true));
        ghost.setAttribute('aria-hidden','true');
        app!.append(ghost);
      }
      ghost.style.left = e.clientX+'px';
      ghost.style.top = e.clientY+'px';
    }
    function cleanup() {
      ghost?.remove();
      card!.removeEventListener('pointermove',move);
      card!.removeEventListener('pointerup',end);
      card!.removeEventListener('pointercancel',end);
      card!.removeEventListener('lostpointercapture',end);
    }
    function end(e: PointerEvent) {
      if (e.pointerId !== pointerId) return;
      cleanup();
      if (!ghost || e.type !== 'pointerup') return;
      // Suppress the native click after capture, including releases outside the room.
      const stop = (click: MouseEvent) => { if (click.isTrusted) { click.stopImmediatePropagation(); click.preventDefault(); } };
      card!.addEventListener('click',stop,true);
      card!.ownerDocument.defaultView?.setTimeout(()=>card!.removeEventListener('click',stop,true),350);
      const rect = canvas!.getBoundingClientRect(), x = (e.clientX-rect.left)/rect.width, y = (e.clientY-rect.top)/rect.height;
      const panel = container.closest('[data-add-context]')?.getBoundingClientRect();
      if (x<0 || y<0 || x>1 || y>1 || (panel && e.clientX>=panel.left && e.clientX<=panel.right && e.clientY>=panel.top && e.clientY<=panel.bottom)) return;
      drops.set(canvas!,{x:2*x-1,y:1-2*y,floor:plans.get(canvas!)?.(e.clientX,e.clientY)});
      try { card!.click(); } finally { drops.delete(canvas!); }
    }
    card.setPointerCapture(pointerId);
    card.addEventListener('pointermove',move);
    card.addEventListener('pointerup',end);
    card.addEventListener('pointercancel',end);
    card.addEventListener('lostpointercapture',end);
  };
}
