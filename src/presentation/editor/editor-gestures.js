import { tags, noticeLabels } from './storage-tags.js';
import * as THREE from "three";
import { createSceneSelection } from './scene-selection.js';
import { createItemResize } from './item-resize.js';
import { createCabinetDrag } from './cabinet-drag.js';
import { createDividerDrag } from './divider-drag.js';
import { WardrobePlanner } from '../../domain/planner/wardrobe-planner.js';
import { interiorFloorOf, wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import { topThickness } from '../../domain/wardrobe/top-values';
import { createInteriorSmartGuides } from './interior-smart-guides';
import { autoGuideTranslation } from './smart-guides';
import { INTERIOR_SNAP_CM, snapToleranceCm } from '../../domain/geometry/alignment';
import { requireStudioCtx } from '../../domain/catalog/studio-context';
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
        const from = interactionState.drag?.from || { i: model.activeCabinet().state.sel, j: model.activeCabinet().state.item }, it = model.activeCabinet().state.secs[from.i]?.[from.j], p = picking.frontPoint(e), ws = geometry.widths();
        if (!it) {
            return;
        }
        rendering.holdOverlay(true);
        const swap = interactionState.moveMode === 'swap' || e.shiftKey;
        const state = model.activeCabinet().state, stock = wardrobePanelThickness(studioCtx, state);
        let to = -1, bayL = -state.w / 2 + stock;
        // The pointer is held inside the wardrobe interior, so the item stops at the borders instead of following the pointer out.
        // More than 30 cm outside is the cancel zone. The gaps between sections snap to the nearest section.
        const xL = -state.w / 2 + stock, xR = state.w / 2 - stock, yB = interiorFloorOf(studioCtx, state), yT = state.h - topThickness(studioCtx, state), cancelZone = !p || Math.max(xL - p.x, p.x - xR, yB - p.y, p.y - yT) > 30, px = p ? Math.max(xL, Math.min(xR, p.x)) : 0, py = p ? Math.max(yB, Math.min(yT, p.y)) : 0;
        if (!cancelZone) {
            let best = Infinity;
            for (let i = 0, l = xL; i < state.n; l += ws[i] + stock, i++) {
                const gap = Math.max(l - px, px - (l + ws[i]), 0);
                if (gap < best - 1e-9) {
                    best = gap;
                    to = i;
                    bayL = l;
                }
            }
        }
        let plan = { valid: false, reason: 'Outside the wardrobe: releasing here cancels the move.' }, ax = it.ax || 'c';
        if (to >= 0) {
            const w = WardrobePlanner.itemWidth(it, ws[from.i]), local = px - (interactionState.drag?.offsetX || 0) - bayL;
            /** @type {Array<["l" | "c" | "r", number]>} */ const choices = [['l', w / 2], ['c', ws[to] / 2], ['r', ws[to] - w / 2]];
            choices.sort((a, b) => Math.abs(local - a[1]) - Math.abs(local - b[1]));
            ax = choices[0][0];
            const lay = geometry.computeLayout(to), centerY = py - (interactionState.drag?.offsetY || 0);
            let slot;
            if (swap) {
                const x0 = ax === 'l' ? 0 : ax === 'r' ? ws[to] - w : (ws[to] - w) / 2, x1 = x0 + w;
                const candidates = lay.map((q, j) => ({ q, j })).filter(({ q, j }) => !(to === from.i && j === from.j) && py >= q.y0 && py <= q.y1 && x0 < q.x1 - .01 && q.x0 < x1 - .01);
                candidates.sort((a, b) => Math.abs(local - (a.q.x0 + a.q.x1) / 2) - Math.abs(local - (b.q.x0 + b.q.x1) / 2));
                slot = candidates[0]?.j;
                plan = slot === undefined ? { valid: false, reason: 'Point at another item to swap. Both items must fit their new sections.' } : geometry.planItemMove(from, to, slot, true);
            }
            else {
                plan = geometry.planFreeMove(from, to, { x: local - w / 2, y: centerY - it.h / 2 - (interiorFloorOf(studioCtx, model.activeCabinet().state)) }, { free: true });
                if (plan.valid && !e.altKey) {
                    const rect = plan.layouts?.[to]?.[plan.index];
                    if (rect) {
                        const frame = (x, y) => ({ x, y, z: 0 });
                        // A few screen pixels on the wardrobe's face: it catches what its guide shows and keeps it as it is let go.
                        const aside = picking.frontPoint({ clientX: e.clientX + 10, clientY: e.clientY }), cmPer10px = aside && p ? Math.hypot(aside.x - p.x, aside.y - p.y) : 0;
                        const drag = interactionState.drag;
                        if (drag && !drag.held) drag.held = new Set();
                        const held = drag?.held;
                        const d = autoGuideTranslation(fittingSmartGuides(model.activeCabinet().state, geometry, to, from.i === to ? from.j : -1, rect, frame),
                            ['x', 'y', 'z'], snapToleranceCm(cmPer10px > 0 ? 10 / cmPer10px : 0, e.pointerType === 'touch', INTERIOR_SNAP_CM), held);
                        if (Math.hypot(d.x, d.y) > 1e-6) {
                            const aligned = geometry.planFreeMove(from, to, { x: rect.x0 + d.x,
                                y: rect.y0 - interiorFloorOf(studioCtx, model.activeCabinet().state) + d.y }, { free: true });
                            if (aligned.valid) plan = aligned;
                        }
                    }
                }
            }
        }
        rendering.clearPreview(false);
        interactionState.previewPlan = plan;
        const status = $('#move-status'), message = tags([...noticeLabels(plan.reason), ...(plan.valid ? [interactionState.drag?.started ? 'Release · Place' : 'Click · Place', 'Esc · Cancel'] : [])]);
        status.hidden = false;
        status.classList.toggle('bad', !plan.valid);
        if (status.innerHTML !== message) {
            status.innerHTML = message;
        }
        resources.cv.style.cursor = plan.valid ? 'grabbing' : 'not-allowed';
        rendering.updatePreviewOutlines({
            plan, it, to, px, py, ws, xL, xR, yB, yT,
            offsetX: interactionState.drag?.offsetX || 0,
            offsetY: interactionState.drag?.offsetY || 0,
            itemWidth: WardrobePlanner.itemWidth(it, ws[from.i])
        });
        const keep = new Set();
        if (plan.valid) {
            rendering.drawClearances(plan, it, keep);
        }
        else if (to >= 0) {
            keep.add('reason');
            rendering.setPreviewLabel('reason', new THREE.Vector3(px, Math.min(yT, py - (interactionState.drag?.offsetY || 0) + it.h / 2 + 8), model.activeCabinet().state.d / 2 + 4), noticeLabels(plan.reason).join(' · '), 'lbl dim clearance bad preview');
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
