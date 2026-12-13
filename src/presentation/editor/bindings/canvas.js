/** Pointer and wheel gestures on the 3D canvas: select, orbit, drag, rotate, zoom.
 * Event bindings only: each binder reads controls and calls commands or presenters it is given. */
import { cancelCanvasSession, releaseCanvasPointer } from './canvas-pointer-lifecycle.js';
import { fittingAtOpening } from '../scene-picking.js';
import { boardUnder, chosenBoard } from '../board-focus';
import { pointerTapSlop } from '../interaction-state.js';
import { wheelZoom } from '../../viewport/wheel-zoom';
export { bindCanvasPointercancel, bindCanvasLostpointercapture, bindCanvasGestureBlur } from './canvas-pointer-lifecycle.js';
/** DOM event bindings call application commands through the mounted view ports. */
/** @param {import('./canvas.ports').ObserveViewportSizePorts} ports */
export function observeViewportSize({ dom, camera, lifetime }) {
    const { $ } = dom;
    lifetime.observe(new ResizeObserver(camera.resize), $('#view'));
}
/** @param {import('./canvas.ports').BindCanvasPointerdownPorts} ports */
export function bindCanvasPointerdown({ dom, camera, touch, interactions, inspector, picking, geometry, interactionState, renderState, selectionState, resources, model, lifetime, room, kitchenArray,
    make, picker, doors }) {
    // The right button pans; it opens no menu on the model.
    lifetime.listen(resources.cv, 'contextmenu', e => e.preventDefault());
    lifetime.listen(resources.cv, 'pointerdown', e => {
        camera.camRelease();
        // Right or middle button: pan the view.
        if (e.button === 1 || e.button === 2) {
            e.preventDefault();
            interactionState.panGesture = { id: e.pointerId, x: e.clientX, y: e.clientY };
            resources.cv.setPointerCapture(e.pointerId);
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
            touch.release();
            doors?.cancel();
            kitchenArray?.holdCancel();
            if (kitchenArray?.active()) kitchenArray.end(true);
            if (room?.dragging()) room.end(true);
            if (interactionState.dividerGesture) interactions.finishDividerDrag(true);
            if (interactionState.wardrobeGesture) interactions.finishWardrobeDrag(true);
            interactions.cancelMovement();
            camera.camRelease();
            // Finishing a surface/board drag releases its capture. The camera
            // now owns both live fingers, including the one just handed over.
            for (const id of interactionState.ptrs.keys()) resources.cv.setPointerCapture(id);
            interactionState.moved = 99;
            const [a, b] = [...interactionState.ptrs.values()];
            interactionState.pd = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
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
        // In Make nothing is dragged: a drag turns the view and a tap picks a part, as on empty space. So while picking pieces.
        if (make?.active || picker?.active()) return;
        // Placing doors: a press on the piece's front starts a drag over its spaces (door-mode.ts).
        if (doors?.grab(e)) return;
        // The selected room surface moves unless furniture is in front of it.
        if (room?.grab(e, picking.cast(e, renderState.allHits))) return;
        // Two selection layers: only the furniture layer may move the whole
        // piece. Inside it, only the chosen fitting or board is draggable.
        const chosen = selectionState.focusOn, state = model.activeCabinet().state, opening = picking.cast(e, renderState.allHits);
        const fitting = chosen && !selectionState.shapeEditing ? picking.cast(e, renderState.ihits) : null;
        const part = fittingAtOpening(opening, fitting) ? fitting.object : null, u = part?.userData;
        const onPart = !!part && u.wardrobe === model.scene.activeWardrobe
            && (u.divider !== undefined ? state.divider === u.divider : state.divider < 0 && state.sel === u.i && state.item === u.j);
        // The piece moves once the pointer moves, so a tap on it still chooses what is under it. Its frame counts as the piece.
        const pieceUnder = () => opening?.object.userData.wardrobe ?? picking.pieceAt(e);
        const body = !onPart && !selectionState.shapeEditing ? pieceUnder() : undefined;
        const cabinet = model.activeCabinet(), point = onPart ? picking.frontPoint(e) : null;
        const covered = point && picking.frontBlocks(cabinet, point.x, point.y);
        if (onPart && part.userData.divider !== undefined && !covered) {
            // The chosen divider is dragged where it is.
            interactions.beginDividerDrag(e, part.userData.divider);
            return;
        }
        // Drag the selected wardrobe with one finger, as with the mouse.
        // Register the touch so another finger can safely take over for pinch.
        if (!onPart && !selectionState.shapeEditing && selectionState.focusOn && !inspector.inside()) {
            if (body === model.scene.activeWardrobe) {
                interactions.beginWardrobeDrag(e, 'floor');
                // A kitchen unit held still for a moment pulls out copies instead of moving.
                kitchenArray?.holdStart(e.clientX, e.clientY, () => interactions.finishWardrobeDrag(true));
                return;
            }
        }
        if (onPart && part.userData.divider === undefined && !covered) {
            const p = point, g = geometry.itemGeom(u.i, u.j);
            if (!g) return;
            // A chosen shelf board is dragged as the edge it lies on (board-focus.ts); the room under it is not moved.
            const board = chosenBoard(selectionState, model.scene.activeWardrobe, state, renderState.buildStamp);
            // A Shelves fitting's chosen shelf, pressed on, is dragged up or down as a shelf of its own.
            const pressed = board && board.shelf !== undefined ? fitting.board ?? (p ? boardUnder(state, u.i, p) : null) : null;
            if (board && board.shelf !== undefined && pressed && 'shelf' in pressed && pressed.shelf === board.shelf && pressed.item === board.item
                && interactions.beginShelfDrag(e, { bay: board.bay, item: board.item, shelf: board.shelf, y0: board.y0, y1: board.y1 }, next => { selectionState.board = { ...next, wardrobe: model.scene.activeWardrobe }; })) return;
            const grip = board && p && boardUnder(state, u.i, p)?.edge === board.edge ? renderState.itemEdgeHandles.find(h => h.dataset.edge === board.edge) : null;
            if (grip) {
                // The handle owns the press from here, as when it is pressed itself: the canvas lets the pointer go.
                releaseCanvasPointer(interactionState, resources.cv, e.pointerId);
                interactions.beginItemEdgeResize(e, board.edge, grip);
                return;
            }
            // Cut fittings use an extruded outline with its mesh at the origin.
            // Grabbing is measured from the model, independent of mesh shape.
            const cx = (g.x0 + g.x1) / 2 - state.w / 2, cy = (g.y0 + g.y1) / 2;
            interactionState.drag = { from: { i: u.i, j: u.j }, offsetX: p ? p.x - cx : 0, offsetY: p ? p.y - cy : 0,
                cx, cy, hw: g.w / 2, hh: g.h / 2, settling: false, started: false, id: e.pointerId };
        }
    });
}
/** @param {import('./canvas.ports').BindCanvasPointermovePorts} ports */
export function bindCanvasPointermove({ dom, camera, touch, rendering, interactions, inspector, cameraState, interactionState, resources, lifetime, room, kitchenArray, make, doors }) {
    const { $ } = dom;
    lifetime.listen(resources.cv, 'pointermove', e => {
        if (doors?.dragging()) {
            doors.move(e);
            return;
        }
        if (room?.dragging()) {
            room.move(e);
            return;
        }
        if (interactionState.dividerGesture) {
            interactions.moveDividerDrag(e);
            return;
        }
        if (kitchenArray?.active()) {
            kitchenArray.move(e.clientX, e.clientY);
            return;
        }
        kitchenArray?.holdMoved(e.clientX, e.clientY);
        const pan = interactionState.panGesture;
        if (pan?.id === e.pointerId) {
            camera.panBy(e.clientX - pan.x, e.clientY - pan.y);
            pan.x = e.clientX;
            pan.y = e.clientY;
            return;
        }
        if (interactionState.rotationGesture) {
            interactions.rotateFromPointer(e);
            return;
        }
        if (interactionState.wardrobeGesture) {
            if (interactionState.ptrs.has(e.pointerId)) interactionState.ptrs.set(e.pointerId, e);
            interactions.moveWardrobeFromPointer(e);
            if (e.pointerType === 'touch' && interactionState.wardrobeGesture?.follows) touch.followEdge(e, interactions.moveWardrobeFromPointer, () => !!interactionState.wardrobeGesture);
            return;
        }
        if (!interactionState.ptrs.has(e.pointerId)) {
            if (interactionState.moveMode) {
                interactions.previewAt(e);
            }
            else if (!make?.active) {
                interactions.hover(e);
            }
            return;
        }
        const o = interactionState.ptrs.get(e.pointerId);
        interactionState.moved = Math.max(interactionState.moved, Math.hypot(e.clientX - interactionState.sx, e.clientY - interactionState.sy));
        if (interactionState.ptrs.size === 1) {
            if (interactionState.drag) {
                if (interactionState.moved >= 6) {
                    if (!interactionState.drag.started) {
                        interactionState.drag.started = true;
                        interactionState.drag.settling = false;
                        interactionState.panelWasOpen = $('#pop3').classList.contains('show');
                        camera.camRelease();
                        inspector.hidePop();
                        cameraState.vsT = cameraState.vs;
                        cameraState.vzT = cameraState.vz;
                        rendering.clearSettling();
                    }
                    interactions.previewAt(e);
                }
            }
            else if (interactionState.moveMode) {
                interactions.previewAt(e);
            }
            else if (interactionState.moved >= pointerTapSlop(e) && e.shiftKey) {
                // Shift-drag on empty space pans, for trackpads without a right button.
                camera.panBy(e.clientX - o.clientX, e.clientY - o.clientY);
                // Make's panel (a part, the assembly film) stays open while the view turns or pans.
                if (!make?.active) inspector.hidePop();
            }
            else if (interactionState.moved >= pointerTapSlop(e)) {
                // A finger turns the view around what is in the middle of it, keeping to its direction (touch-camera.ts).
                if (e.pointerType === 'touch') touch.turn(e.clientX - o.clientX, e.clientY - o.clientY);
                else {
                    cameraState.az -= (e.clientX - o.clientX) * .007;
                    cameraState.el = Math.max(0, Math.min(1.35, cameraState.el + (e.clientY - o.clientY) * .007));
                }
                if (!make?.active) inspector.hidePop();
            }
        }
        const before = interactionState.ptrs.size === 2 ? [...interactionState.ptrs.values()] : null;
        interactionState.ptrs.set(e.pointerId, e);
        if (interactionState.ptrs.size === 2) {
            const [a, b] = [...interactionState.ptrs.values()];
            // Two fingers moving together pan the view while they pinch, which zooms about the point between them.
            if (before) touch.pinch([before[0], before[1]], [a, b]);
            interactionState.pd = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
            interactionState.moved = 99;
        }
    });
}
/** @param {import('./canvas.ports').BindCanvasPointerupPorts} ports */
export function bindCanvasPointerup({ dom, touch, interactions, shell, interactionState, resources, lifetime, room, kitchenArray, make, picker, doors }) {
    lifetime.listen(resources.cv, 'pointerup', e => {
        // Retire the press before any tool can return early or rebuild the scene.
        // An up from a cancelled session (or a control outside the canvas) is
        // never a new click, regardless of the last gesture's movement distance.
        const tracked = interactionState.ptrs.has(e.pointerId), pan = interactionState.panGesture?.id === e.pointerId;
        if (!tracked && !pan) return;
        releaseCanvasPointer(interactionState, resources.cv, e.pointerId);
        touch.release(); touch.stopFollowing();
        kitchenArray?.holdCancel();
        if (kitchenArray?.active()) {
            kitchenArray.end();
            return;
        }
        if (doors?.dragging()) {
            doors.end();
            return;
        }
        // A tap on the selected part (no drag) selects what is under the pointer, as any tap does.
        if (room?.dragging()) {
            if (!room.end()) interactions.pick(e);
            return;
        }
        if (pan) {
            interactionState.panGesture = null;
            return;
        }
        if (interactionState.dividerGesture) {
            interactions.finishDividerDrag();
            return;
        }
        if (interactionState.rotationClick) {
            interactionState.rotationClick = false;
            return;
        }
        if (interactionState.wardrobeGesture) {
            const changed = interactionState.wardrobeGesture.moved;
            interactions.finishWardrobeDrag();
            if (!changed) {
                interactions.pick(e);
            }
            return;
        }
        const wasDragging = interactionState.drag?.started;
        if (wasDragging) {
            interactions.previewAt(e);
            const plan = interactionState.previewPlan;
            interactions.cancelMovement();
            if (plan?.valid) {
                interactions.commitItemMove(plan);
            }
            else {
                shell.toast(plan?.reason || 'Move cancelled.');
            }
        }
        else if (interactionState.moved < pointerTapSlop(e) && interactionState.ptrs.size === 0) {
            interactionState.drag = null;
            if (interactionState.moveMode) {
                interactions.previewAt(e);
                if (interactionState.previewPlan?.valid) {
                    const plan = interactionState.previewPlan;
                    interactions.cancelMovement();
                    interactions.commitItemMove(plan);
                }
                else {
                    shell.toast(interactionState.previewPlan?.reason || 'Choose a destination.');
                }
            }
            else if (make?.active) make.pick(e);
            // While picking pieces for a finish, a tap picks the piece under it or lets it go.
            else if (picker?.tap(e)) { /* picked */ }
            // While placing doors, a tap off the piece ends it.
            else if (doors?.tapOff()) { /* done */ }
            else {
                interactions.pick(e);
            }
        }
        interactionState.drag = null;
        if (!interactionState.ptrs.size && !make?.active) {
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
