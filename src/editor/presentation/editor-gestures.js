import { tags, noticeLabels } from '../../kit/presentation/storage-tags.js';
import * as THREE from "three";
import { createSceneSelection } from './scene-selection.js';
import { createItemResize } from './item-resize.js';
import { createCabinetDrag } from './cabinet-drag.js';
import { createDividerDrag } from './divider-drag.js';
import { WardrobePlanner } from '../../furniture/domain/planner/wardrobe-planner.js';
import { interiorFloorOf, wardrobePanelThickness } from '../../furniture/domain/wardrobe/carcass';
import { topThickness } from '../../furniture/domain/wardrobe/top-values';
import { createInteriorSmartGuides } from '../../furniture/presentation/interior-smart-guides';
import { freeMove, linedUpMove, pointerPlace, swapMove } from './item-carry';
import { INTERIOR_SNAP_CM, snapToleranceCm } from '../../basics/domain/geometry/alignment';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
/** Presentation behavior with explicit subsystem dependencies. */
/** @param {import('./editor-gestures.ports').CreateEditorGesturesPorts} ports */
export function createEditorGestures({ studioCtx, dom, camera, rendering, inspector, shell, picking, cameraState, interactionState, renderState, selectionState, shellState, geometry, cabinetGeometry, resources, model, commands, sceneCommands, history, room }) {
    requireStudioCtx(studioCtx, 'createEditorGestures');
    const { fittingSmartGuides } = createInteriorSmartGuides({ studioCtx });
    const { $, matchMedia } = dom;
    const { pick, hover } = createSceneSelection({ studioCtx, dom, picking, renderState, inspector, selectionState, model, resources, camera, room });
    const { beginItemEdgeResize, moveItemEdgeResize, finishItemEdgeResize, buildSnapContext, snapPxPerCm, snapItemEdge, setManualItemSize } = createItemResize({ studioCtx, dom, geometry, model, picking, camera, cameraState, interactionState, commands, history, shellState, inspector, renderState, shell, callbacks: { get cancelMovement() {
                return cancelMovement;
            } } });
    const { beginRotation, rotateFromPointer, finishRotation, beginWardrobeDrag, moveWardrobeFromPointer, finishWardrobeDrag } = createCabinetDrag({ studioCtx, dom, camera, inspector, model, picking, interactionState, cameraState, resources, sceneCommands, renderState, history, cabinetGeometry, callbacks: { get cancelMovement() {
                return cancelMovement;
            }, wallGuide: segment => rendering.wallGuide(segment), assist: sides => rendering.assist(sides),
            placeDrawn: (group, at) => rendering.placeDrawn(group, at) } });
    const { beginDividerDrag, moveDividerDrag, finishDividerDrag } = createDividerDrag({ dom, resources, model, picking, camera, cameraState, interactionState, commands, rendering, history, inspector });
    function cancelMovement() {
        rendering.holdOverlay(false);
        if (interactionState.panelWasOpen) {
            interactionState.panelWasOpen = false;
            queueMicrotask(inspector.reopenItemPanel);
        }
        interactionState.drag = null;
        interactionState.moveMode = null;
        interactionState.lastMoveEvent = null;
        rendering.clearPreview();
        inspector.movementUI();
        resources.cv.style.cursor = 'grab';
    }
    function itemBehindDoor(section, index) {
        const cabinet = model.activeCabinet(), item = geometry.itemGeom(section, index);
        if (!item) return false;
        const y = (item.y0 + item.y1) / 2;
        const x = item.x0 - cabinet.state.w / 2;
        return [.25, .75].some(offset => picking.frontBlocks(cabinet, x + offset * item.w, y));
    }
    function armMovement(mode) {
        if (model.activeCabinet().state.item < 0) {
            return;
        }
        if (itemBehindDoor(model.activeCabinet().state.sel, model.activeCabinet().state.item)) {
            shell.toast('Open the doors before moving items.');
            return;
        }
        if (interactionState.moveMode === mode) {
            cancelMovement();
            return;
        }
        cancelMovement();
        interactionState.moveMode = mode;
        rendering.clearSettling();
        inspector.hidePop();
        inspector.showPop({ clientX: resources.cv.getBoundingClientRect().left + 30, clientY: resources.cv.getBoundingClientRect().top + 30 }, '#pop3');
        cameraState.vsT = cameraState.vs;
        cameraState.vzT = cameraState.vz;
        inspector.movementUI();
        resources.cv.focus({ preventScroll: true });
        const status = $('#move-status');
        status.hidden = false;
        status.classList.remove('bad');
        status.innerHTML = tags(mode === 'swap' ? ['Swap', 'Pick item', 'Esc cancel'] : ['Move', 'Pick space', 'Esc cancel']);
    }
    function previewAt(e) {
        if (cameraState.camGoal) {
            camera.camRelease();
        }
        interactionState.lastMoveEvent = e;
        const { drag } = interactionState, { state } = model.activeCabinet();
        const from = drag?.from || { i: state.sel, j: state.item }, it = state.secs[from.i]?.[from.j], p = picking.frontPoint(e), ws = geometry.widths();
        if (!it) {
            return;
        }
        rendering.holdOverlay(true);
        const swap = interactionState.moveMode === 'swap' || e.shiftKey, stock = wardrobePanelThickness(studioCtx, state);
        const inside = { xL: -state.w / 2 + stock, xR: state.w / 2 - stock, yB: interiorFloorOf(studioCtx, state), yT: state.h - topThickness(studioCtx, state) };
        const at = pointerPlace(p, inside, ws, state.n, stock), { px, py, to } = at;
        const item = { from, width: WardrobePlanner.itemWidth(it, ws[from.i]), height: it.h, offsetX: drag?.offsetX || 0, offsetY: drag?.offsetY || 0 };
        /** @type {import('./item-carry').MovePlan} */
        let plan = { valid: false, reason: 'Outside the wardrobe: releasing here cancels the move.' };
        if (to >= 0) {
            plan = swap ? swapMove(geometry, item, at, ws[to]) : freeMove(geometry, item, at, inside.yB);
            if (!swap && plan.valid && !e.altKey) {
                plan = linedUpMove(geometry, item, at, inside.yB, plan, { drag, tolerance: () => catchOnFace(picking, e, p),
                    guides: (rect, own) => fittingSmartGuides(state, geometry, to, own, rect, (x, y) => ({ x, y, z: 0 })) });
            }
        }
        rendering.clearPreview(false);
        interactionState.previewPlan = plan;
        tellMove($('#move-status'), plan, drag?.started);
        resources.cv.style.cursor = plan.valid ? 'grabbing' : 'not-allowed';
        rendering.updatePreviewOutlines({ plan, it, to, px, py, ws, ...inside, offsetX: item.offsetX, offsetY: item.offsetY, itemWidth: item.width });
        const keep = new Set();
        if (plan.valid) {
            rendering.drawClearances(plan, it, keep);
        }
        else if (to >= 0) {
            keep.add('reason');
            const over = new THREE.Vector3(px, Math.min(inside.yT, py - item.offsetY + it.h / 2 + 8), state.d / 2 + 4);
            rendering.setPreviewLabel('reason', over, noticeLabels(plan.reason).join(' · '), 'lbl dim clearance bad preview');
        }
        rendering.dropPreviewLabels(keep);
    }
    function commitItemMove(plan) {
        if (!plan?.valid) {
            return false;
        }
        if (plan.unchanged) {
            shell.toast(plan.reason);
            return false;
        }
        const old = new Map(renderState.itemGroups.map(g => [g.it, g])), source = old.get(model.activeCabinet().state.secs[plan.from.i][plan.from.j]), target = plan.swap ? old.get(model.activeCabinet().state.secs[plan.to][plan.index]) : null;
        commands.applyMove(plan);
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
            const now = performance.now();
            renderState.itemGroups.forEach(g => {
                const previous = g.it === plan.moved ? source : plan.swap && g.i === plan.from.i && g.j === plan.from.j ? target : old.get(g.it);
                if (!previous) {
                    return;
                }
                const dx = previous.x - g.x, dy = previous.y - g.y;
                if (Math.abs(dx) + Math.abs(dy) < .01) {
                    return;
                }
                const lift = g.it === plan.moved ? model.activeCabinet().state.d + 4 : previous === target ? model.activeCabinet().state.d * 2 + 8 : 0;
                g.group.position.set(dx, dy, 0);
                renderState.settling.push({ group: g.group, dx, dy, lift, start: now });
            });
        }
        return true;
    }
    function performMove(plan) {
        if (plan.valid && (itemBehindDoor(plan.from.i, plan.from.j)
            || (plan.swap && itemBehindDoor(plan.to, plan.index)))) {
            shell.toast('Open the doors before moving items.');
            return false;
        }
        cancelMovement();
        if (!plan.valid) {
            shell.toast(plan.reason);
            return false;
        }
        return commitItemMove(plan);
    }
    function keyboardMove(key) {
        const from = { i: model.activeCabinet().state.sel, j: model.activeCabinet().state.item };
        if (key === 'ArrowUp' || key === 'ArrowDown') {
            const slot = geometry.verticalNeighbor(model.activeCabinet().state.sel, model.activeCabinet().state.item, key === 'ArrowUp' ? 1 : -1);
            if (slot < 0) {
                shell.toast('No item ' + (key === 'ArrowUp' ? 'above' : 'below') + ' in this stack.');
                return;
            }
            performMove(geometry.planItemMove(from, model.activeCabinet().state.sel, slot, true));
        }
        else {
            const to = model.activeCabinet().state.sel + (key === 'ArrowRight' ? 1 : -1);
            performMove(geometry.planItemMove(from, to, model.activeCabinet().state.secs[to]?.length || 0));
        }
    }
    return { beginDividerDrag, moveDividerDrag, finishDividerDrag, frontPoint: picking.frontPoint, cancelMovement, armMovement, previewAt, commitItemMove, cast: picking.cast, hitAt: picking.hitAt, pick, hover, groundPoint: picking.groundPoint, beginRotation, rotateFromPointer, finishRotation, screenPoint: picking.screenPoint, beginWardrobeDrag, moveWardrobeFromPointer, finishWardrobeDrag, beginItemEdgeResize, moveItemEdgeResize, finishItemEdgeResize, buildSnapContext, snapPxPerCm, snapItemEdge, performMove, keyboardMove, setManualItemSize };
}

/** How near a line must be to be caught, in centimetres: a few screen pixels on the wardrobe's face, where `p` is under the pointer. */
function catchOnFace(picking, e, p) {
    const aside = picking.frontPoint({ clientX: e.clientX + 10, clientY: e.clientY }), cmPer10px = aside && p ? Math.hypot(aside.x - p.x, aside.y - p.y) : 0;
    return snapToleranceCm(cmPer10px > 0 ? 10 / cmPer10px : 0, e.pointerType === 'touch', INTERIOR_SNAP_CM);
}

/** The notice of a move: where the fitting goes and how to put it there, or why it does not go. */
function tellMove(status, plan, dragged) {
    const message = tags([...noticeLabels(plan.reason), ...(plan.valid ? [dragged ? 'Release · Place' : 'Click · Place', 'Esc · Cancel'] : [])]);
    status.hidden = false;
    status.classList.toggle('bad', !plan.valid);
    if (status.innerHTML !== message) {
        status.innerHTML = message;
    }
}
