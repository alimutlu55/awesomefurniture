import { wardrobePanelThickness } from '../../furniture/domain/wardrobe/carcass';
import { createWardrobeGeometry } from '../../furniture/domain/geometry/wardrobe-geometry';
import type { Object3D } from 'three';
import { createTactileFeedback } from '../../kit/presentation/tactile-feedback';
import { panelOverRoom } from '../../kit/presentation/panel-over-room';
import type { MountEditorBindingsPorts } from './mount-editor-bindings.ports';
import type { createTactileEdits } from '../../layout/application/commands/tactile-edits';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

type Ports = Pick<MountEditorBindingsPorts, 'dom' | 'model' | 'lifetime' | 'picking' | 'renderState' | 'geometry'
    | 'selectionState' | 'interactionState' | 'interactions' | 'resources' | 'camera' | 'room'>
    & { edits: ReturnType<typeof createTactileEdits> };
type Bay = { cabinet: number; section: number; x: number; y: number };
/** Two fingers that start in the same visible bay and rest there for a moment (HOLD_MS) edit its shelf boards.
 * Fingers that move sooner, and all other pinches, keep the camera gesture: a pinch to zoom never edits shelves.
 * The remaining finger is drained after release so finishing a shelf edit never becomes a camera jump or tap. */
export const HOLD_MS = 280;
/** The accordion shelf gestures, under the studio's items. */
export function createAccordionGestures({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createAccordionGestures');
  function bindAccordionGestures(ports: Ports) {
      const { dom, model, lifetime, picking, renderState, geometry, selectionState, interactionState,
          interactions, resources, camera, room, edits } = ports;
      const cv = resources.cv, app = dom.$('#app'), feedback = createTactileFeedback(dom);
      const pointers = new Map<number, { start: PointerEvent; current: PointerEvent; bay: Bay | null }>();
      let gesture: { span: number; requested: number } | null = null, draining = false, queued = false, suppressClickUntil = 0;
      /** Two fingers resting in one bay, waiting to become a shelf edit. */
      let hold: unknown = null;
      const cancelHold = () => { if (hold !== null) lifetime.cancelTimeout(hold as never); hold = null; };
      /** While a finger rests on the model, the bays' Add labels let further fingers through to it, so a pinch over one zooms. */
      const lifted = () => { if (!pointers.size) delete app.dataset.fingerDown; };
      const stop = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); };
      function bayAt(e: PointerEvent): Bay | null {
          const control = (e.target as HTMLElement).closest('button,input,[role="slider"],.shape-handle,.mobile-bottom-sheet');
          // Add labels and measurements let a second finger through to the model (the first one decides what it does).
          if (control && !control.matches('.lbl.add,.measurement-badge')) return null;
          if (selectionState.viewMode !== 'furniture' || selectionState.shapeEditing || selectionState.editingSize
              || panelOverRoom(app) || app.classList.contains('auto-design-open') || room?.surface.dragging() || !model.scene.wardrobes.length) return null;
          const hit = picking.cast(e, renderState.allHits), data = hit?.object.userData;
          const cabinet = model.scene.wardrobes.find(c => c.id === data?.wardrobe);
          if (!hit || !cabinet || typeof data?.i !== 'number') return null;
          const state = cabinet.state;
          let group = hit.object;
          const groups: readonly Object3D[] = renderState.wardrobeGroups;
          while (group.parent && !groups.includes(group)) group = group.parent;
          if (!groups.includes(group) || group.worldToLocal(resources.cam.position.clone()).z < state.d / 2) return null;
          const p = group.worldToLocal(hit.point.clone());
          if (picking.frontBlocks(cabinet, p.x, p.y)) return null;
          const widths = (cabinet.id === model.scene.activeWardrobe ? geometry : createWardrobeGeometry(studioCtx, () => state)).widths(), stock = wardrobePanelThickness(studioCtx, state);
          const left = -state.w / 2 + stock + widths.slice(0, data.i).reduce((sum, w) => sum + w + stock, 0);
          const x = p.x - left;
          return x >= 0 && x <= widths[data.i]! ? { cabinet: cabinet.id, section: data.i, x, y: p.y } : null;
      }
      function flush() {
          if (!gesture || pointers.size !== 2) return;
          const [a, b] = [...pointers.values()];
          const span = Math.hypot(a!.current.clientX - b!.current.clientX, a!.current.clientY - b!.current.clientY);
          const count = Math.max(-8, Math.min(8, Math.trunc((span - gesture.span) / 36)));
          if (count === gesture.requested) return;
          gesture.requested = count;
          feedback.tick(edits.previewShelves(count)); edits.show();
      }
      function finish(cancel = false) {
          if (!gesture) return;
          if (!cancel) flush();
          gesture = null; delete app.dataset.accordion; suppressClickUntil = performance.now() + 350;
          interactionState.moved = 99; edits.finish(cancel);
      }
      const reset = () => {
          cancelHold(); finish(true); draining = false;
          const ids = [...pointers.keys()]; pointers.clear(); lifted();
          for (const id of ids) if (cv.hasPointerCapture(id)) cv.releasePointerCapture(id);
      };
      lifetime.listen(app, 'pointerdown', (raw: Event) => {
          const e = raw as PointerEvent;
          if (e.pointerType !== 'touch') return;
          if (!(e.target as HTMLElement).closest('.lbl.add,.measurement-badge')) app.dataset.fingerDown = '';
          if (gesture || draining) {
              stop(e); pointers.set(e.pointerId, { start: e, current: e, bay: null });
              finish(true); draining = true; cv.setPointerCapture(e.pointerId); return;
          }
          if (edits.active()) return;
          const bay = bayAt(e); pointers.set(e.pointerId, { start: e, current: e, bay });
          if (pointers.size !== 2 || !bay) return;
          const [a, b] = [...pointers.values()];
          if (!a?.bay || !b?.bay || a.bay.cabinet !== b.bay.cabinet || a.bay.section !== b.bay.section || e.timeStamp - a.start.timeStamp > 450) return;
          if (model.scene.wardrobes.find(c => c.id === bay.cabinet)!.state.dividers.some(d => d.i === bay.section && d.orientation === 'vertical'
              && d.x! > Math.min(a.bay!.x, b.bay!.x) && d.x! < Math.max(a.bay!.x, b.bay!.x))) return;
          hold = lifetime.timeout(() => { hold = null; begin(); }, HOLD_MS);
      }, true);
      /** Both fingers rested in the bay: from here they edit its shelves, and the camera lets go of them. */
      function begin() {
          const [a, b] = [...pointers.values()], bay = a?.bay;
          if (pointers.size !== 2 || !bay || !b?.bay || edits.active()) return;
          if (interactionState.wardrobeGesture) interactions.finishWardrobeDrag(true);
          if (interactionState.dividerGesture) interactions.finishDividerDrag(true);
          interactions.cancelMovement(); interactionState.ptrs.clear(); interactionState.moved = 99; camera.camRelease();
          edits.beginShelves(bay.section, (bay.x + b.bay.x) / 2, (bay.y + b.bay.y) / 2, bay.cabinet);
          feedback.begin(0);
          gesture = { span: Math.hypot(a.current.clientX - b.current.clientX, a.current.clientY - b.current.clientY), requested: 0 };
          app.dataset.accordion = String(bay.section);
          for (const id of pointers.keys()) cv.setPointerCapture(id);
      }
      lifetime.listen(app, 'pointermove', (raw: Event) => {
          const e = raw as PointerEvent, p = pointers.get(e.pointerId);
          if (p) {
              p.current = e;
              if (!gesture && Math.hypot(e.clientX - p.start.clientX, e.clientY - p.start.clientY) > 8) { p.bay = null; cancelHold(); }
          }
          if (!gesture && !draining) return;
          stop(e);
          if (!queued) { queued = true; lifetime.frame(() => { queued = false; flush(); }); }
      }, true);
      const end = (raw: Event, cancel: boolean) => {
          const e = raw as PointerEvent;
          cancelHold();
          if (!gesture && !draining) { pointers.delete(e.pointerId); lifted(); return; }
          stop(e); finish(cancel); pointers.delete(e.pointerId); lifted(); draining = pointers.size > 0;
      };
      lifetime.listen(app, 'pointerup', (e: Event) => end(e, false), true);
      lifetime.listen(app, 'pointercancel', (e: Event) => end(e, true), true);
      lifetime.listen(app, 'click', (e: Event) => {
          if ((e.target as HTMLElement).closest('.lbl.add') && (draining || performance.now() < suppressClickUntil)) stop(e);
      }, true);
      lifetime.listen(app, 'lostpointercapture', (raw: Event) => {
          const e = raw as PointerEvent;
          if (gesture && pointers.has(e.pointerId)) { stop(e); reset(); }
      }, true);
      lifetime.listen(dom.document, 'keydown', (raw: Event) => {
          const e = raw as KeyboardEvent;
          if (gesture && (e.key === 'Escape' || e.metaKey || e.ctrlKey)) {
              reset(); if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); }
          }
      }, true);
      lifetime.listen(dom.window, 'blur', reset); lifetime.cleanup(reset);
  }
  return { bindAccordionGestures };
}
