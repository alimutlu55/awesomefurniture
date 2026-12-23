import * as THREE from "three";
import { createActionBar } from '../../kit/presentation/action-bar.js';
import { createWardrobeGeometry } from '../../furniture/domain/geometry/wardrobe-geometry.js';
import { turnRing } from './turn-ring';
import { handleScaleAt, showHandleScale } from './canvas-handle-sizing';
import { TURN_BUTTON_LIFT, turnButtonAt } from '../../furniture/domain/pieces/turn-handle';
import { TURN_KEY_STEP, TURN_MARKUP, TURN_TITLE } from '../../layout/presentation/turn-gesture';
import { createBoardFocus } from '../../furniture/presentation/board-focus';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
/** The least distance, in pixels, between the centres of a fitting's opposite resize handles (44 px targets). */
const HANDLE_GAP = 52;
/** @param {Pick<import('./cabinet-renderer.ports').CreateCabinetRendererPorts, 'studioCtx' | 'dom' | 'model' | 'renderState' | 'interactionState' | 'interactions' | 'shell' | 'inspector' | 'resources' | 'selectionState'> & { getRenderDesign(): import('../../design/domain/wardrobe/editor-design').EditorDesign; getChosen(): import('../../editing/application/projects/editor-scene').ChosenInside } & { callbacks: Pick<ReturnType<typeof import('./cabinet-renderer.js').createCabinetRenderer>, 'dimensionStroke' | 'drawSnapGuides'> } & { geometry: ReturnType<typeof createWardrobeGeometry> }} ports */
export function createViewportHandles({ studioCtx, dom, geometry, callbacks, model, renderState, interactionState, interactions, shell, inspector, resources, selectionState, getRenderDesign, getChosen }) {
    requireStudioCtx(studioCtx, 'createViewportHandles');
    const { chosenBoard } = createBoardFocus({ studioCtx });
    const { $, document } = dom;
    /** The turn handle every turnable piece has (turn-ring.ts, turn-gesture.ts), here on the selected cabinet: at the
     * cabinet's own level (its group stands at its underside), so it is right under a unit that hangs. */
    function addRotationIndicator() {
        const { ring } = turnRing(getRenderDesign().w, getRenderDesign().d), at = turnButtonAt(getRenderDesign().w, getRenderDesign().d);
        renderState.Gr.add(ring);
        const handle = document.createElement('button');
        handle.className = 'lbl ground-rotate';
        handle.type = 'button';
        handle.setAttribute('aria-label', 'Rotate ' + model.activeCabinet().name);
        handle.setAttribute('aria-pressed', 'false');
        handle.title = TURN_TITLE;
        handle.innerHTML = TURN_MARKUP;
        $('#labels').appendChild(handle);
        // `standOff`: the nearest point of the cabinet's front, which the button never covers (label-layout.js).
        const half = getRenderDesign().w / 2, edge = new THREE.Vector3(Math.max(-half, Math.min(half, at.x)), 0, getRenderDesign().d / 2);
        renderState.labs.push({ p: new THREE.Vector3(at.x, TURN_BUTTON_LIFT, at.z), el: handle, owner: renderState.Gr, standOff: edge });
        handle.onpointerdown = e => {
            if (e.button !== 0) {
                return;
            }
            e.preventDefault();
            e.stopPropagation();
            if (interactionState.rotationGesture) {
                interactions.finishRotation();
                return;
            }
            interactions.beginRotation(e, handle);
            handle.setPointerCapture(e.pointerId);
        };
        handle.onpointermove = e => {
            if (interactionState.rotationGesture?.handle === handle && handle.hasPointerCapture(e.pointerId)) {
                interactions.rotateFromPointer(e);
            }
        };
        handle.onpointerup = e => {
            if (!interactionState.rotationGesture || interactionState.rotationGesture.handle !== handle) {
                return;
            }
            if (handle.hasPointerCapture(e.pointerId)) {
                handle.releasePointerCapture(e.pointerId);
            }
            if (interactionState.rotationGesture.moved) {
                interactions.finishRotation();
            }
            else {
                shell.toast('Move to rotate · Click to set · Esc to cancel');
            }
        };
        handle.onpointercancel = () => interactions.finishRotation(true);
        handle.onclick = e => {
            if (e.detail === 0) {
                if (interactionState.rotationGesture) {
                    interactions.finishRotation();
                }
                else {
                    interactions.beginRotation(null, handle);
                }
            }
        };
        handle.onkeydown = e => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                e.preventDefault();
                inspector.setCabinetPose('angle', model.activeCabinet().angle + (e.key === 'ArrowLeft' ? -TURN_KEY_STEP : TURN_KEY_STEP));
            }
        };
    }
    function addWardrobeActions() {
        const actions = createActionBar(document, 'Wardrobe actions', [
            { key: 'dup', title: 'Duplicate wardrobe' },
            { key: 'del', title: 'Remove wardrobe' }
        ]);
        actions.classList.add('lbl', 'wardrobe-actions');
        for (const [key, action] of [['dup', 'duplicate'], ['del', 'remove']]) {
            const button = /** @type {HTMLButtonElement} */ (actions.querySelector('[data-ib="' + key + '"]'));
            button.dataset.wardrobeAction = action;
            button.onpointerdown = e => e.stopPropagation();
            button.onclick = e => {
                e.stopPropagation();
                if (action === 'duplicate') inspector.addCabinet(true);
                else $('#remove-wardrobe').click();
            };
        }
        $('#labels').appendChild(actions);
        renderState.labs.push({ p: new THREE.Vector3(0, getRenderDesign().h / 2, getRenderDesign().d / 2 + 4), el: actions, owner: renderState.Gr });
    }
    function updateMoveIcons() {
        if (!renderState.moveIcons.length || !renderState.Gr) {
            return;
        }
        resources.cam.updateMatrixWorld();
        const W = resources.cv.clientWidth, H = resources.cv.clientHeight, a = renderState.Gr.localToWorld(new THREE.Vector3(0, 12, getRenderDesign().d / 2 + 28)).project(resources.cam);
        for (const m of renderState.moveIcons) {
            const b = renderState.Gr.localToWorld(new THREE.Vector3(0, 12, getRenderDesign().d / 2 + 28)).add(m.world.clone().multiplyScalar(50)).project(resources.cam), dx = (b.x - a.x) * W / 2, dy = -(b.y - a.y) * H / 2;
            if (Math.hypot(dx, dy) < .5) {
                continue;
            }
            m.span.style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)';
        }
    }
    function addWardrobeMoveHandles() {
        renderState.moveIcons = [];
    }
    function updateItemResizeHandles() {
        callbacks.drawSnapGuides();
        if (!$('#item-resize-handles').children.length) {
            return;
        }
        const g = selectionState.focusOn && getChosen().item >= 0 && !interactionState.drag?.started && !interactionState.moveMode && !renderState.frontMotion.hasShutFronts(model.scene.activeWardrobe) ? geometry.itemGeom(getChosen().bay, getChosen().item) : null;
        const front = g && renderState.Gr.worldToLocal(resources.cam.position.clone()).z > getRenderDesign().d / 2;
        const r = resources.cv.getBoundingClientRect(), at = {};
        // A chosen shelf board has one handle: the edge it lies on.
        const board = front ? chosenBoard(selectionState, model.scene.activeWardrobe, model.activeCabinet(), renderState.buildStamp) : null;
        renderState.itemEdgeHandles.forEach(handle => {
            handle.hidden = !front || (!!board && handle.dataset.edge !== board.edge);
            if (handle.hidden) {
                return;
            }
            const edge = handle.dataset.edge, x = edge === 'left' ? g.x0 : edge === 'right' ? g.x1 : (g.x0 + g.x1) / 2, y = edge === 'top' ? g.y1 : edge === 'bottom' ? g.y0 : (g.y0 + g.y1) / 2;
            const q = renderState.Gr.localToWorld(new THREE.Vector3(x - getRenderDesign().w / 2, y, getRenderDesign().d / 2 + 1)), scale = handleScaleAt(q, handle, resources.cam, r);
            q.project(resources.cam);
            handle.hidden = q.z >= 1;
            at[edge] = { handle, scale, x: (q.x * .5 + .5) * r.width, y: (-q.y * .5 + .5) * r.height };
        });
        // On a short or narrow fitting the opposite handles move apart around its middle, so a finger can take either
        // one without the camera having to come closer.
        const apart = (a, b, key) => {
            if (!a || !b || b[key] - a[key] >= HANDLE_GAP) return;
            const mid = (a[key] + b[key]) / 2;
            a[key] = mid - HANDLE_GAP / 2; b[key] = mid + HANDLE_GAP / 2;
        };
        apart(at.top, at.bottom, 'y'); apart(at.left, at.right, 'x');
        for (const p of Object.values(at)) { showHandleScale(p.handle, p.scale); p.handle.style.transform = `translate(-50%,-50%) translate(${p.x}px,${p.y}px) scale(${p.scale})`; }
    }
    return { addRotationIndicator, addWardrobeActions, updateMoveIcons, addWardrobeMoveHandles, updateItemResizeHandles };
}
