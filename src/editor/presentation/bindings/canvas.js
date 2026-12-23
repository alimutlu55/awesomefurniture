/** Pointer and wheel gestures on the 3D canvas: select, orbit, drag, rotate, zoom.
 * Event bindings only: each binder reads controls and calls commands or presenters it is given. */
import { cancelCanvasSession, releaseCanvasPointer } from './canvas-pointer-lifecycle.js';
import { gestureMoves, dragOne, keepPointer, pointAt } from './canvas-move';
import { handToView, holdPart, pressedOn, startPan, takenBefore } from './canvas-press';
import { gestureEnds, putDown, tap } from './canvas-release';
import { createBoardFocus } from '../../../furniture/presentation/board-focus';
import { pointerTapSlop } from '../../../editing/presentation/interaction-state.js';
import { wheelZoom } from '../../../view-3d/presentation/wheel-zoom';
export { bindCanvasPointercancel, bindCanvasLostpointercapture, bindCanvasGestureBlur } from './canvas-pointer-lifecycle.js';
/** DOM event bindings call application commands through the mounted view ports. */
/** @param {import('./canvas.ports').ObserveViewportSizePorts} ports */
export function observeViewportSize({ dom, camera, lifetime }) {
    const { $ } = dom;
    lifetime.observe(new ResizeObserver(camera.resize), $('#view'));
}
/** @param {import('./canvas.ports').BindCanvasPointerdownPorts} ports */
export function bindCanvasPointerdown(ports) {
    // The right button pans; it opens no menu on the model.
    const { studioCtx, camera, interactions, inspector, picking, geometry, interactionState, renderState, selectionState, resources, model, lifetime, kitchenArray } = ports;
    const boards = createBoardFocus({ studioCtx });
    lifetime.listen(resources.cv, 'contextmenu', e => e.preventDefault());
    lifetime.listen(resources.cv, 'pointerdown', e => {
        camera.camRelease();
        if (e.button === 1 || e.button === 2) {
            startPan(interactionState, resources.cv, e);
            return;
        }
        if (e.button !== 0) {
            return;
        }
        // The canvas owns every press before delegating it to a drag tool.
        // A divider, room surface and wardrobe must all participate in the same
        // pointer lifecycle, so a second finger can always take over for pinch.
        resources.cv.focus({ preventScroll: true });
        resources.cv.setPointerCapture(e.pointerId);
        interactionState.ptrs.set(e.pointerId, e);
        if (interactionState.ptrs.size > 1) {
            handToView(ports);
            return;
        }
        interactionState.moved = 0;
        interactionState.sx = e.clientX;
        interactionState.sy = e.clientY;
        interactionState.rotationClick = false;
        if (interactionState.rotationGesture) {
            interactionState.rotationClick = true;
            interactions.finishRotation();
            return;
        }
        if (takenBefore(ports, e)) return;
        const { part, piece } = pressedOn(ports, e);
        if (part) holdPart({ picking, geometry, renderState, selectionState, model, resources, interactions, interactionState, boards }, e, part);
        // Drag the selected wardrobe with one finger, as with the mouse.
        // Register the touch so another finger can safely take over for pinch.
        else if (selectionState.focusOn && !inspector.inside() && piece === model.scene.activeWardrobe) {
            interactions.beginWardrobeDrag(e, 'floor');
            // A kitchen unit held still for a moment pulls out copies instead of moving.
            kitchenArray?.holdStart(e.clientX, e.clientY, () => interactions.finishWardrobeDrag(true));
        }
    });
}
/** @param {import('./canvas.ports').BindCanvasPointermovePorts} ports */
export function bindCanvasPointermove(ports) {
    const { interactionState, resources, lifetime } = ports;
    lifetime.listen(resources.cv, 'pointermove', e => {
        if (gestureMoves(ports, e)) return;
        const { ptrs } = interactionState;
        if (!ptrs.has(e.pointerId)) {
            pointAt(ports, e);
            return;
        }
        interactionState.moved = Math.max(interactionState.moved, Math.hypot(e.clientX - interactionState.sx, e.clientY - interactionState.sy));
        if (ptrs.size === 1) dragOne(ports, e, ptrs.get(e.pointerId));
        keepPointer(ports, e);
    });
}
/** @param {import('./canvas.ports').BindCanvasPointerupPorts} ports */
export function bindCanvasPointerup(ports) {
    const { touch, interactions, interactionState, resources, lifetime, kitchenArray, make, doors } = ports;
    lifetime.listen(resources.cv, 'pointerup', e => {
        // Retire the press before any tool can return early or rebuild the scene.
        // An up from a cancelled session (or a control outside the canvas) is
        // never a new click, regardless of the last gesture's movement distance.
        const tracked = interactionState.ptrs.has(e.pointerId), pan = interactionState.panGesture?.id === e.pointerId;
        if (!tracked && !pan) return;
        releaseCanvasPointer(interactionState, resources.cv, e.pointerId);
        touch.release(); touch.stopFollowing();
        kitchenArray?.holdCancel();
        if (gestureEnds(ports, e, pan)) return;
        if (interactionState.drag?.started) putDown(ports, e);
        else if (interactionState.moved < pointerTapSlop(e) && interactionState.ptrs.size === 0) {
            interactionState.drag = null;
            tap(ports, e);
        }
        interactionState.drag = null;
        if (!interactionState.ptrs.size && !make?.active && !doors?.active()) {
            interactions.hover(e);
        }
    });
}
/** @param {import('./canvas.ports').BindCanvasWheelPorts} ports */
export function bindCanvasWheel({ dom, camera, interactions, interactionState, resources, lifetime }) {
    lifetime.listen(resources.cv, 'wheel', e => {
        e.preventDefault();
        if (interactionState.drag?.started || interactionState.dividerGesture || interactionState.itemEdgeGesture || interactionState.wardrobeGesture || interactionState.rotationGesture) {
            return;
        }
        const zoom = wheelZoom(e, resources.cv?.clientHeight ?? 0);
        if (!zoom) return;
        interactions.cancelMovement();
        camera.cameraZoom(zoom.factor, e, zoom.response);
    }, { passive: false });
}
/** @param {import('./canvas.ports').BindCanvasPointerleavePorts} ports */
export function bindCanvasPointerleave({ dom, renderState, resources, lifetime }) {
    lifetime.listen(resources.cv, 'pointerleave', () => {
        renderState.outs.forEach(o => {
            o.visible = false;
            if (o.userData.label) {
                o.userData.label.dataset.active = 'false';
            }
        });
        renderState.ihits.forEach(x => {
            if (x.userData.o) {
                x.userData.o.visible = !!x.userData.o.userData.s;
            }
        });
    });
}
/** @param {import('./canvas.ports').BindCanvasGestureEscapePorts} ports */
export function bindCanvasGestureEscape(ports) {
    const { interactionState } = ports;
    ports.lifetime.listen(ports.dom.window, 'keydown', e => {
        if ((interactionState.dividerGesture || interactionState.rotationGesture || interactionState.wardrobeGesture) && e.key === 'Escape') {
            e.preventDefault();
            e.stopImmediatePropagation();
            cancelCanvasSession(ports);
        }
    }, true);
}
