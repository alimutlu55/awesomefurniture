import { Matrix4 } from 'three';
import { createFrontAnimation } from './front-animation';
import { swayGarments } from './garment-renderer';
import { imagesArriving } from './arriving-images';
import { tickLoadingShimmer } from './loading-shimmer';
import { aimCamera } from './camera-focus';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
/** Seconds a piece's fronts take to open or close. */
const FRONT_SECONDS = .9;
/** @param {Pick<import('./cabinet-renderer.ports').CreateCabinetRendererPorts, 'studioCtx' | 'dom' | 'renderState' | 'camera' | 'resources' | 'cameraState' | 'interactionState' | 'picking' | 'interactions' | 'shellState'> & { callbacks: Pick<ReturnType<typeof import('./cabinet-renderer.js').createCabinetRenderer>, 'positionLabels'> } & { studio?: Pick<ReturnType<typeof import('./studio-renderer').createStudioRenderer>, 'frame' | 'shadowKey'> }} ports */
export function createFrameRenderer({ studioCtx, dom, renderState, camera, resources, cameraState, interactionState, picking, interactions, shellState, studio, callbacks }) {
    requireStudioCtx(studioCtx, 'createFrameRenderer');
    const { $, matchMedia } = dom;
    const animateFronts = createFrontAnimation(studioCtx, renderState.frontMotion);
    const eye = new Matrix4(), lastEye = new Matrix4();
    let lastShadows, lastClockSec = -1, sway = 0;
    /** Draws the view as it is at `now` (ms), `dt` seconds after the last time (draw-pace.ts); `calm`: it rests soon, and the clothes
     * come to rest. Answers whether anything in it moved, or still will. */
    function frame(now, dt, calm) {
        // The modal borrows the GPU for its own static view: the editor's stands until the dialog closes.
        if (resources.scene?.userData?.productPreview) return false;
        const reduced = matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
        const kk = r => reduced ? 1 : 1 - Math.exp(-dt * r), ease = t => t * t * (3 - 2 * t);
        camera.cameraTick(now, dt);
        renderState.settling = renderState.settling.filter(a => {
            const t = Math.min(1, (now - a.start) / 340), travel = Math.max(0, Math.min(1, (t - .2) / .6)), k = 1 - ease(travel), z = a.lift * (t < .2 ? ease(t / .2) : t > .8 ? 1 - ease((t - .8) / .2) : 1);
            a.group.position.set(a.dx * k, a.dy * k, z);
            return t < 1;
        });
        aimCamera(resources.cam, cameraState);
        studio?.frame(resources.cam, dt);
        let moves = renderState.settling.length > 0 || imagesArriving(resources.cv.ownerDocument);
        resources.frameHooks?.forEach(hook => { moves = hook(resources.cam, dt) || moves; });
        resources.stage?.frame?.();
        const near = camera.cameraNearDistance(cameraState.dist);
        if (resources.cam.near !== near) {
            resources.cam.near = near;
            resources.cam.updateProjectionMatrix();
        }
        if (Math.abs(cameraState.vsT - cameraState.vs) > .2 || Math.abs(cameraState.vzT - cameraState.vz) > .002) {
            cameraState.vs += (cameraState.vsT - cameraState.vs) * kk(8);
            cameraState.vz += (cameraState.vzT - cameraState.vz) * kk(8);
            camera.applyView();
        }
        else if (cameraState.vs !== cameraState.vsT || cameraState.vz !== cameraState.vzT) {
            cameraState.vs = cameraState.vsT;
            cameraState.vz = cameraState.vzT;
            camera.applyView();
        }
        // What a sheet's opening or closing moved in the view glides to its place (camera-controller.js resize).
        if (cameraState.vy) {
            cameraState.vy = Math.abs(cameraState.vy) > .5 ? cameraState.vy * (1 - kk(8)) : 0;
            camera.applyView();
        }
        // While the view settles, re-grab the dragged item under the pointer so it never jumps. The grab offset stays inside the item.
        if (interactionState.drag && interactionState.drag.started && interactionState.drag.settling && interactionState.lastMoveEvent) {
            resources.cam.updateMatrixWorld(true);
            const q = picking.frontPoint(interactionState.lastMoveEvent);
            if (q) {
                interactionState.drag.offsetX = Math.max(-interactionState.drag.hw, Math.min(interactionState.drag.hw, q.x - interactionState.drag.cx));
                interactionState.drag.offsetY = Math.max(-interactionState.drag.hh, Math.min(interactionState.drag.hh, q.y - interactionState.drag.cy));
            }
            interactions.previewAt(interactionState.lastMoveEvent);
            if (!cameraState.camGoal && cameraState.vs === cameraState.vsT && cameraState.vz === cameraState.vzT) {
                interactionState.drag.settling = false;
            }
        }
        animateFronts(renderState.pivots, renderState.frontScene, reduced ? 1 : dt / FRONT_SECONDS);
        const draught = calm || reduced ? 0 : 1;
        sway = Math.abs(draught - sway) < .01 ? draught : sway + (draught - sway) * kk(6);
        swayGarments(renderState.garments, now / 1000, sway);
        // Surfaces still loading sweep their light; with reduced motion it stands still.
        if (!reduced) tickLoadingShimmer(now);
        // Shadows depend on the scene, not the camera: redraw them only when something moved.
        const shadows = studio?.shadowKey?.();
        if (shadows !== lastShadows) {
            lastShadows = shadows;
            resources.R.shadowMap.needsUpdate = moves = true;
        }
        resources.draw();
        // However the camera came to look from elsewhere, or through another lens.
        eye.multiplyMatrices(resources.cam.projectionMatrix, resources.cam.matrixWorldInverse);
        if (!eye.equals(lastEye)) { lastEye.copy(eye); moves = true; }
        moves = callbacks.positionLabels() || moves;
        resources.followers?.forEach(place => { moves = place() || moves; });
        const s = Math.floor((Date.now() - shellState.t0) / 1000);
        if (s !== lastClockSec) {
            lastClockSec = s;
            $('#clock').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
        }
        const app = $('#app');
        if (app?.dataset?.studioView !== '2d') {
            const zv = Math.round(cameraState.fitDist / cameraState.dist * 100) + '%', ze = $('#zoom-val');
            if (ze && ze.textContent !== zv) {
                ze.textContent = zv;
            }
        }
        return moves;
    }
    return { frame };
}
