import { placeDrawn } from '../../view-3d/presentation/cabinet-accents';
import { millimetreTranslation, toMm } from '../../basics/domain/geometry/millimetres';
import * as THREE from "three";
import { pieceOf, roomOf } from '../../layout/domain/pieces/pieces';
import { pointerTapSlop } from '../../editing/presentation/interaction-state.js';
import { createSceneSmartGuides } from '../../layout/presentation/scene-smart-guides';
import { snapTurn } from '../../kit/domain/pieces/piece-motion';
import { sweptAngle } from '../../layout/presentation/turn-gesture';
import { createWorktopRiders } from '../../layout/presentation/worktop-riders';
import { caughtPlace, crossFloor, floorShows, gapSides, pieceTravel } from '../../layout/presentation/cabinet-travel';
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
    /** The piece says the plane it moves in (Movable.dragsOn): its wall's face or that of what stands behind it, or across the
     * room when nothing does or when seen from above. */
    const goesUpright = (w, projected) => pieceOf(studioCtx, w).dragsOn(roomOf(studioCtx, model.scene.studio, model.scene.wardrobes), cameraState.el, floorShows(projected)) === 'wall';
    /** Which guides the move can catch: a slide across the floor never changes a level. */
    const guidesOf = (axis, upright) => axis === 'floor' && !upright ? 'floor' : axis === 'y' ? 'y' : undefined;
    function beginWardrobeDrag(e, axis, handle = null) {
        if (inspector.inside()) return;
        if (interactionState.rotationGesture) {
            finishRotation();
        }
        callbacks.cancelMovement();
        camera.camRelease();
        const w = model.activeCabinet(), origin = { x: w.x, y: w.y || 0, z: w.z, angle: w.angle }, anchor = renderState.Gr.localToWorld(new THREE.Vector3(0, 12, model.activeCabinet().state.d / 2 + 28)), projected = /** @type {Record<'x' | 'y' | 'z' | 'along', { x: number, y: number }>} */ ({});
        for (const key of ['x', 'y', 'z']) {
            const q = anchor.clone();
            q[key] += 50;
            const a = picking.screenPoint(anchor), b = picking.screenPoint(q);
            projected[key] = { x: (b.x - a.x) / 50, y: (b.y - a.y) / 50 };
        }
        // Along the piece's own width: where a wall unit's left-right drag goes, whichever way its wall faces.
        const turn = w.angle * Math.PI / 180, along = anchor.clone();
        along.x += Math.cos(turn) * 50; along.z -= Math.sin(turn) * 50;
        const a0 = picking.screenPoint(anchor), a1 = picking.screenPoint(along);
        projected.along = { x: (a1.x - a0.x) / 50, y: (a1.y - a0.y) / 50 };
        const planeHeight = axis === 'floor' ? (picking.cast(e, renderState.hits)?.point.y || 0) : 0;
        const onWall = goesUpright(w, projected);
        interactionState.wardrobeGesture = { id: w.id, origin, axis, handle, projected, guides: guidesOf(axis, onWall), onWall, foot: null, held: new Set(),
            x: e.clientX, y: e.clientY, planeHeight, ground: picking.groundPoint(e, planeHeight), edit: history.begin(), moved: false, follows: false };
        riders.begin(w);
        resources.cv.style.cursor = 'grabbing';
        if (handle) {
            handle.classList.add('moving');
        }
    }
    /** Across the floor, and up the face of what stops a hung piece on its way back (cabinet-travel.ts). */
    function carryAcross(g, e, w, goal) {
        // The way is taken from the floor again, not from where it went up to.
        if (g.foot) sceneCommands.restorePose(g.id, g.foot);
        crossFloor(g, goal, { angle: w.angle, round: cm => e.shiftKey ? cm : toMm(cm) / 10,
            catches: e.shiftKey || e.altKey ? 0 : snapToleranceCm(Math.hypot(g.projected.y.x, g.projected.y.y), e.pointerType === 'touch'),
            reach: to => { sceneCommands.previewTranslation(g.id, to); return { x: w.x, y: w.y || 0, z: w.z }; },
            backed: () => goesUpright(w, g.projected), under: through => picking.uprightPoint(e, through, w.angle) });
        g.guides = guidesOf(g.axis, !!g.foot);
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
        if (g.axis === 'floor' && !g.onWall) carryAcross(g, e, w, goal); else sceneCommands.previewTranslation(g.id, goal);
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
