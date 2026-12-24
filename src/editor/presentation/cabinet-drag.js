import { placeDrawn } from '../../view-3d/presentation/cabinet-accents';
import { millimetreTranslation } from '../../basics/domain/geometry/millimetres';
import * as THREE from "three";
import { pieceOf, roomOf } from '../../layout/domain/pieces/pieces';
import { pointerTapSlop } from '../../editing/presentation/interaction-state.js';
import { createSceneSmartGuides } from '../../layout/presentation/scene-smart-guides';
import { piecePoint, snapTurn } from '../../kit/domain/pieces/piece-motion';
import { sweptAngle } from '../../layout/presentation/turn-gesture';
import { createWorktopRiders } from '../../layout/presentation/worktop-riders';
import { caughtPlace, floorShows, frontShows, gapSides, pieceTravel, stoppedBehind, travelUpFace } from '../../layout/presentation/cabinet-travel';
import { snapToleranceCm } from '../../basics/domain/geometry/alignment';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
/** @param {Pick<import('./editor-gestures.ports').CreateEditorGesturesPorts, 'studioCtx' | 'dom' | 'camera' | 'inspector' | 'model' | 'picking' | 'interactionState' | 'cameraState' | 'resources' | 'sceneCommands' | 'renderState' | 'history' | 'cabinetGeometry'> & { callbacks: Pick<ReturnType<typeof import('./editor-gestures.js').createEditorGestures>, 'cancelMovement'> & { wallGuide(segment: { a: { x: number; z: number }; b: { x: number; z: number } } | null): void; assist(sides: import('../../room/domain/scene-gaps').GapSide[] | null): void; } }} ports */
export function createCabinetDrag({ studioCtx, dom, camera, inspector, model, picking, interactionState, cameraState, resources, sceneCommands, renderState, history, cabinetGeometry, callbacks }) {
    requireStudioCtx(studioCtx, 'createCabinetDrag');
    const { cabinetSmartGuides } = createSceneSmartGuides({ studioCtx }), riders = createWorktopRiders({ studioCtx, model, renderState, placeDrawn });
    function beginRotation(e, handle) {
        if (inspector.inside()) return;
        callbacks.cancelMovement();
        camera.camRelease();
        inspector.hidePop();
        const w = model.activeCabinet(), p = e && picking.groundPoint(e);
        const polar = p ? Math.atan2(p.x - w.x, p.z - w.z) : null;
        // `from`: where the turn started, so a piece slid out from a wall comes back there.
        interactionState.rotationGesture = { id: w.id, original: w.angle, from: { x: w.x, z: w.z }, edit: history.begin(), handle,
            x: e?.clientX ?? null, polar, spatial: cameraState.el > .15, moved: false };
        riders.begin(w);
        handle.classList.add('rotating');
        handle.setAttribute('aria-pressed', 'true');
        resources.cv.style.cursor = 'grabbing';
    }
    function rotateFromPointer(e) {
        const g = interactionState.rotationGesture;
        if (!g) {
            return;
        }
        if (inspector.inside()) { finishRotation(true); return; }
        const w = model.activeCabinet(), p = picking.groundPoint(e);
        if (g.x === null) {
            g.x = e.clientX;
            g.polar = p ? Math.atan2(p.x - w.x, p.z - w.z) : null;
            return;
        }
        // The turn every piece shares: the pointer's sweep round its middle, snapped in 5° steps with a quarter-turn catch.
        const raw = sweptAngle({ angle: g.original, centre: { x: w.x, z: w.z }, polar: g.polar, x: g.x, spatial: g.spatial }, p, e.clientX);
        sceneCommands.previewRotation(w.id, snapTurn(raw, e.shiftKey), g.from);
        g.moved = g.moved || Math.abs(raw - g.original) > 2;
        placeDrawn(renderState.Gr, w);
        riders.follow(w);
        g.handle.querySelector('span').textContent = Math.round(w.angle) + '°';
    }
    function finishRotation(cancel = false) {
        const g = interactionState.rotationGesture;
        if (!g) {
            return;
        }
        interactionState.rotationGesture = null;
        const w = model.scene.wardrobes.find(w => w.id === g.id);
        // A turn may have slid the piece out from a wall: undoing it puts it back where it started.
        const back = cancel || w.angle !== g.original && sceneCommands.settleCabinet(g.id);
        if (back) sceneCommands.restorePose(g.id, { angle: g.original, ...g.from });
        resources.cv.style.cursor = 'grab';
        // The turn stays on between two presses, and a size may have been typed meanwhile: that was a step of its own.
        if (back || w.angle === g.original) g.edit.drop(); else g.edit.keep();
    }
    /** What a centimetre at `point` shows on the screen, along each axis of the room, along the piece's own width (where a wall
     * unit's left-right drag goes, whichever way its wall faces) and out from its back. */
    function shownAt(point, angle) {
        const at = picking.screenPoint(point), foot = { x: point.x, z: point.z, angle };
        const show = (x, y, z) => { const to = picking.screenPoint(new THREE.Vector3(x, y, z)); return { x: (to.x - at.x) / 50, y: (to.y - at.y) / 50 }; };
        const along = piecePoint(foot, 50, 0), out = piecePoint(foot, 0, 50);
        return { x: show(point.x + 50, point.y, point.z), y: show(point.x, point.y + 50, point.z), z: show(point.x, point.y, point.z + 50),
            along: show(along.x, point.y, along.z), out: show(out.x, point.y, out.z) };
    }
    /** The piece says the plane it moves in (Movable.dragsOn), from where it stands and how the view shows it. */
    const planeOf = (w, projected) => pieceOf(studioCtx, w).dragsOn(roomOf(studioCtx, model.scene.studio, model.scene.wardrobes), cameraState.el, floorShows(projected));
    /** Which guides the move can catch: a slide across the floor never changes a level. */
    const guidesOf = (axis, plane) => axis === 'floor' ? plane === 'floor' ? 'floor' : undefined : axis === 'y' ? 'y' : undefined;
    function beginWardrobeDrag(e, axis, handle = null) {
        if (inspector.inside()) return;
        if (interactionState.rotationGesture) {
            finishRotation();
        }
        callbacks.cancelMovement();
        camera.camRelease();
        const w = model.activeCabinet(), origin = { x: w.x, y: w.y || 0, z: w.z, angle: w.angle }, anchor = renderState.Gr.localToWorld(new THREE.Vector3(0, 12, model.activeCabinet().state.d / 2 + 28)), projected = shownAt(anchor, w.angle);
        const planeHeight = axis === 'floor' ? (picking.cast(e, renderState.hits)?.point.y || 0) : 0;
        const plane = planeOf(w, projected), ground = picking.groundPoint(e, planeHeight);
        // Where the canvas begins in the page: the pointer is over the point it took hold of.
        const taken = picking.screenPoint(ground ? new THREE.Vector3(ground.x, planeHeight, ground.z) : anchor), corner = { x: e.clientX - taken.x, y: e.clientY - taken.y };
        interactionState.wardrobeGesture = { id: w.id, origin, axis, handle, projected, guides: guidesOf(axis, plane), plane, face: null, held: new Set(),
            x: e.clientX, y: e.clientY, planeHeight, ground, corner, edit: history.begin(), moved: false, follows: false };
        riders.begin(w);
        resources.cv.style.cursor = 'grabbing';
        if (handle) {
            handle.classList.add('moving');
        }
    }
    /** The face a piece stopped on its way back stands against now, held by the point it was taken by. */
    function faceBehind(g, w) {
        const by = { x: w.x - g.origin.x, y: (w.y || 0) - g.origin.y, z: w.z - g.origin.z }, held = new THREE.Vector3(g.ground.x, g.planeHeight, g.ground.z);
        const at = picking.screenPoint(held.add(by));
        return { origin: { x: w.x, y: w.y || 0, z: w.z }, x: g.corner.x + at.x, y: g.corner.y + at.y, projected: shownAt(held, w.angle) };
    }
    /** Across the floor to `goal`, and up the face of what stops a hung piece on its way back. */
    function carryAcross(g, e, w, goal) {
        const catches = e.shiftKey || e.altKey ? 0 : snapToleranceCm(Math.hypot(g.projected.y.x, g.projected.y.y), e.pointerType === 'touch');
        const up = () => g.face && travelUpFace(g.face, { x: e.clientX, y: e.clientY }, w.angle, catches);
        let travel = up();
        if (!travel) {
            sceneCommands.previewTranslation(g.id, goal);
            g.face = g.ground && frontShows(g.projected) && stoppedBehind(goal, { x: w.x, y: w.y || 0, z: w.z }, w.angle) && planeOf(w, g.projected) === 'wall' ? faceBehind(g, w) : null;
            travel = up();
        }
        if (!travel) g.face = null;
        else sceneCommands.previewTranslation(g.id, cabinetGeometry.cabinetTranslation(g.face.origin, e.shiftKey ? travel : millimetreTranslation(travel, w.angle)));
        // The view stands still while the piece goes up.
        g.follows = g.follows && !g.face;
        g.guides = guidesOf(g.axis, g.face ? 'wall' : 'floor');
    }
    function moveWardrobeFromPointer(e) {
        const g = interactionState.wardrobeGesture;
        if (!g) {
            return;
        }
        if (inspector.inside()) { finishWardrobeDrag(true); return; }
        const dx = e.clientX - g.x, dy = e.clientY - g.y;
        if (!g.moved && Math.hypot(dx, dy) < pointerTapSlop(e)) {
            return;
        }
        if (!g.moved) {
            inspector.hidePop();
        }
        g.moved = true;
        const { angle } = model.activeCabinet();
        let delta = pieceTravel(g, { x: dx, y: dy }, { angle, tilt: cameraState.el, ground: () => picking.groundPoint(e, g.planeHeight) });
        // One millimetre per step; Shift retains continuous pointer travel.
        if (!e.shiftKey) {
            delta = millimetreTranslation(delta, g.axis === 'floor' ? angle : 0);
        }
        const w = model.activeCabinet(), goal = cabinetGeometry.cabinetTranslation(g.origin, delta);
        if (g.axis === 'floor' && g.plane === 'floor') carryAcross(g, e, w, goal); else sceneCommands.previewTranslation(g.id, goal);
        const caught = !e.shiftKey && !e.altKey && caughtPlace(g, { x: w.x, y: w.y || 0, z: w.z }, e.pointerType === 'touch', () => cabinetSmartGuides(model.scene, w, g.guides));
        if (caught) sceneCommands.previewTranslation(g.id, caught);
        // Show an exact wall-contact guide without pulling the cabinet across a gap or turning it.
        const snap = g.axis === 'floor' && !e.shiftKey ? sceneCommands.wallSnap(w, { x: w.x, z: w.z, angle: w.angle }, 0, 0) : null;
        callbacks.wallGuide(snap ? backEdge(snap, w.state) : null);
        callbacks.assist(gapSides(g.axis, g.axis === 'floor' && (pieceOf(studioCtx, w).mobility === 'on-wall' || (w.y || 0) > .5)));
        placeDrawn(renderState.Gr, w);
        riders.follow(w);
    }
    function finishWardrobeDrag(cancel = false) {
        const g = interactionState.wardrobeGesture;
        if (!g) {
            return;
        }
        interactionState.wardrobeGesture = null;
        callbacks.wallGuide(null);
        callbacks.assist(null);
        const w = model.scene.wardrobes.find(w => w.id === g.id);
        const moved = !cancel && (w.x !== g.origin.x || (w.y || 0) !== g.origin.y || w.z !== g.origin.z);
        // Dropped under a staircase or a sloped ceiling, it takes the ceiling's shape; too low there, it goes back.
        const back = cancel || moved && sceneCommands.settleCabinet(g.id);
        if (back) sceneCommands.restorePose(g.id, g.origin);
        resources.cv.style.cursor = 'grab';
        if (back || !moved) g.edit.drop(); else g.edit.keep();
    }
    return { beginRotation, rotateFromPointer, finishRotation, beginWardrobeDrag, moveWardrobeFromPointer, finishWardrobeDrag };
}
/** The back edge of a wardrobe in a pose, on the floor: where it meets the wall it snapped to. */
function backEdge(pose, state) {
    const a = pose.angle * Math.PI / 180, ux = Math.cos(a), uz = -Math.sin(a), bx = pose.x - Math.sin(a) * state.d / 2, bz = pose.z - Math.cos(a) * state.d / 2;
    return { a: { x: bx - ux * state.w / 2, z: bz - uz * state.w / 2 }, b: { x: bx + ux * state.w / 2, z: bz + uz * state.w / 2 } };
}
