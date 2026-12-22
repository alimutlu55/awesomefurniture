import { millimetreTranslation } from '../../domain/geometry/millimetres';
import * as THREE from "three";
import { pieceOf } from '../../domain/pieces/pieces';
import { pointerTapSlop } from './interaction-state.js';
import { createSceneSmartGuides } from './scene-smart-guides';
import { autoGuideTranslation } from './smart-guides';
import { snapArmed, snapToleranceCm } from '../../domain/geometry/alignment';
import { snapTurn } from '../../domain/pieces/piece-motion';
import { sweptAngle } from './turn-gesture';
import { createWorktopRiders } from './worktop-riders';
import { requireStudioCtx } from '../../domain/catalog/studio-context';
/** @param {Pick<import('./editor-gestures.ports').CreateEditorGesturesPorts, 'studioCtx' | 'dom' | 'camera' | 'inspector' | 'model' | 'picking' | 'interactionState' | 'cameraState' | 'resources' | 'sceneCommands' | 'renderState' | 'history' | 'cabinetGeometry'> & { callbacks: Pick<ReturnType<typeof import('./editor-gestures.js').createEditorGestures>, 'cancelMovement'> & { wallGuide(segment: { a: { x: number; z: number }; b: { x: number; z: number } } | null): void; assist(sides: import('../../domain/studio/scene-gaps').GapSide[] | null): void } }} ports */
export function createCabinetDrag({ studioCtx, dom, camera, inspector, model, picking, interactionState, cameraState, resources, sceneCommands, renderState, history, cabinetGeometry, callbacks }) {
    requireStudioCtx(studioCtx, 'createCabinetDrag');
    const { cabinetSmartGuides } = createSceneSmartGuides({ studioCtx }), riders = createWorktopRiders({ studioCtx, model, renderState });
    function beginRotation(e, handle) {
        if (inspector.inside()) return;
        callbacks.cancelMovement();
        camera.camRelease();
        inspector.hidePop();
        const w = model.activeCabinet(), p = e && picking.groundPoint(e);
        const polar = p ? Math.atan2(p.x - w.x, p.z - w.z) : null;
        // `from`: where the turn started, so a piece slid out from a wall comes back there.
        interactionState.rotationGesture = { id: w.id, original: w.angle, from: { x: w.x, z: w.z }, snapshot: model.snapshot(), handle,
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
        renderState.Gr.rotation.y = w.angle * Math.PI / 180;
        renderState.Gr.updateMatrixWorld(true);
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
        const start = { angle: g.original, ...g.from };
        if (cancel) {
            sceneCommands.restorePose(g.id, start);
        }
        else if (w.angle !== g.original) {
            if (sceneCommands.settleCabinet(g.id)) sceneCommands.restorePose(g.id, start);
            else history.checkpoint(g.snapshot);
        }
        resources.cv.style.cursor = 'grab';
        inspector.update(true);
    }
    function beginWardrobeDrag(e, axis, handle = null) {
        if (inspector.inside()) return;
        if (interactionState.rotationGesture) {
            finishRotation();
        }
        callbacks.cancelMovement();
        camera.camRelease();
        const w = model.activeCabinet(), origin = { x: w.x, y: w.y || 0, z: w.z, angle: w.angle }, anchor = renderState.Gr.localToWorld(new THREE.Vector3(0, 12, model.activeCabinet().state.d / 2 + 28)), projected = {};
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
        // Which guides the move can catch: a slide across the floor never changes a level.
        // The piece says the plane it moves in (Movable.dragsOn): its wall's face, or across the room when seen from above.
        const onWall = pieceOf(studioCtx, w).dragsOn(model.scene.studio, cameraState.el) === 'wall';
        const guides = axis === 'floor' && !onWall ? 'floor' : axis === 'y' ? 'y' : undefined;
        interactionState.wardrobeGesture = { id: w.id, origin, axis, handle, projected, guides, onWall, held: new Set(),
            x: e.clientX, y: e.clientY, planeHeight, ground: picking.groundPoint(e, planeHeight), snapshot: model.snapshot(), moved: false, follows: false };
        riders.begin(w);
        resources.cv.style.cursor = 'grabbing';
        if (handle) {
            handle.classList.add('moving');
        }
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
        let delta = {};
        if (g.axis === 'floor' && g.onWall) {
            // Wall units: the pointer moves them in the plane of their wall: along it and up or down.
            const u = g.projected.along, v = g.projected.y, det = u.x * v.y - u.y * v.x, turn = model.activeCabinet().angle * Math.PI / 180;
            const upright = v.x * v.x + v.y * v.y;
            // A wall seen nearly edge on shows no travel along it: there the pointer only raises and lowers.
            if (Math.abs(det) < .15 * upright) {
                delta = { y: (dx * v.x + dy * v.y) / upright };
            }
            else if (Math.abs(det) > .01) {
                const along = (dx * v.y - dy * v.x) / det, up = (u.x * dy - u.y * dx) / det;
                delta = { x: along * Math.cos(turn), y: up, z: -along * Math.sin(turn) };
            }
        }
        else if (g.axis === 'floor') {
            const p = picking.groundPoint(e, g.planeHeight);
            // Seen from above, the piece stays under the pointer on the floor, so the view can move on under it.
            g.follows = cameraState.el > .15 && !!p && !!g.ground;
            if (g.follows) {
                delta = { x: p.x - g.ground.x, z: p.z - g.ground.z };
            }
            else {
                const u = g.projected.x, v = g.projected.z, det = u.x * v.y - u.y * v.x;
                if (Math.abs(det) > .01) {
                    delta = { x: (dx * v.y - dy * v.x) / det, z: (u.x * dy - u.y * dx) / det };
                }
                else {
                    delta = { x: dx / Math.max(.15, Math.abs(u.x)), z: -dy / Math.max(.15, Math.abs(v.y)) };
                }
            }
        }
        else {
            const v = g.projected[g.axis], length = v.x * v.x + v.y * v.y;
            delta[g.axis] = length > .005 ? (dx * v.x + dy * v.y) / length : dx * 1.5;
        }
        // One millimetre per step; Shift retains continuous pointer travel.
        if (!e.shiftKey) {
            delta = millimetreTranslation(delta, g.axis === 'floor' ? model.activeCabinet().angle : 0);
        }
        sceneCommands.previewTranslation(g.id, cabinetGeometry.cabinetTranslation(g.origin, delta));
        const w = model.activeCabinet();
        const axes = g.axis === 'floor' ? (g.onWall ? ['x', 'y', 'z'] : ['x', 'z']) : [g.axis];
        // Caught within a few screen pixels, as the guides show it; the caught line holds while the pointer settles.
        const pxPerCm = Math.max(...axes.map(k => Math.hypot(g.projected[k].x, g.projected[k].y)));
        const tolerance = snapToleranceCm(pxPerCm, e.pointerType === 'touch');
        const travel = Math.hypot(w.x - g.origin.x, (w.y || 0) - g.origin.y, w.z - g.origin.z);
        if (!e.shiftKey && !e.altKey && snapArmed(g, travel, tolerance)) {
            const correction = autoGuideTranslation(cabinetSmartGuides(model.scene, w, g.guides), axes, tolerance, g.held);
            if (Math.hypot(correction.x, correction.y, correction.z) > 1e-6) {
                sceneCommands.previewTranslation(g.id, { x: w.x + correction.x, y: (w.y || 0) + correction.y, z: w.z + correction.z });
            }
        }
        // Show an exact wall-contact guide without pulling the cabinet across a gap or turning it.
        const snap = g.axis === 'floor' && !e.shiftKey ? sceneCommands.wallSnap(w, { x: w.x, z: w.z, angle: w.angle }, 0, 0) : null;
        callbacks.wallGuide(snap ? backEdge(snap, w.state) : null);
        // The gaps it is moved along: to the walls and wardrobes beside it, behind and in front, or the ceiling and units above and below.
        const sides = g.axis === 'x' ? ['left', 'right'] : g.axis === 'z' ? ['back', 'front'] : g.axis === 'y' ? ['top', 'bottom']
            : (pieceOf(studioCtx, w).mobility === 'on-wall' || (w.y || 0) > .5) ? ['left', 'right', 'top', 'bottom', 'back', 'front'] : ['left', 'right', 'back', 'front'];
        callbacks.assist(/** @type {import('../../domain/studio/scene-gaps').GapSide[]} */ (sides));
        renderState.Gr.rotation.y = w.angle * Math.PI / 180;
        renderState.Gr.position.set(w.x, w.y, w.z);
        renderState.Gr.children.forEach(o => {
            if (o.userData.floorShadow) {
                o.position.y = .12 - w.y;
            }
        });
        renderState.Gr.updateMatrixWorld(true);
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
        if (cancel) {
            sceneCommands.restorePose(g.id, g.origin);
        }
        else if (w.x !== g.origin.x || (w.y || 0) !== g.origin.y || w.z !== g.origin.z) {
            // Dropped under a staircase or a sloped ceiling, it takes the ceiling's shape; too low there, it goes back.
            if (sceneCommands.settleCabinet(g.id)) sceneCommands.restorePose(g.id, g.origin);
            else history.checkpoint(g.snapshot);
        }
        resources.cv.style.cursor = 'grab';
        inspector.update(true);
    }
    /** The back edge of a wardrobe in a pose, on the floor: where it meets the wall it snapped to. */
    function backEdge(pose, state) {
        const a = pose.angle * Math.PI / 180, ux = Math.cos(a), uz = -Math.sin(a), bx = pose.x - Math.sin(a) * state.d / 2, bz = pose.z - Math.cos(a) * state.d / 2;
        return { a: { x: bx - ux * state.w / 2, z: bz - uz * state.w / 2 }, b: { x: bx + ux * state.w / 2, z: bz + uz * state.w / 2 } };
    }
    return { beginRotation, rotateFromPointer, finishRotation, beginWardrobeDrag, moveWardrobeFromPointer, finishWardrobeDrag };
}
