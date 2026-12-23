import { Vector3, type Camera, type Object3D } from 'three';

/** The handles drawn over the model that are a mark to take hold of (turn, grips, corner dots, edge handles). A handle
 * that carries words (a shape handle with its measurement, a room pill) is a label and keeps its size to stay readable. */
export const CANVAS_HANDLES = '.ground-rotate,.lbl.shape-handle.point,.lbl.shape-handle.room-grip,.lbl.shape-handle.split-handle,.lbl.array-grip,.item-resize-handle';
/** How large the model is drawn, in screen pixels per centimetre, from which a handle is its drawn size. */
export const HANDLE_FULL_AT = 1.5;
/** The least a handle is drawn, as a share of its size; its touch area stays a finger wide (`--handle-scale` in the stylesheet). */
export const HANDLE_LEAST = .55;
const HELD = ['rotating', 'dragging', 'pulling', 'resizing'], SPAN = 10;
const at = new Vector3(), along = new Vector3();

interface HandleLabel { p: Vector3; el: HTMLElement; owner?: Object3D | undefined; canvasScale?: number | undefined; handle?: boolean; handleScale?: number }
interface View { width: number; height: number }

/** One rule for every handle: its drawn size while the model is near, smaller with the model as the camera stands back. */
export function handleScale(pixelsPerCm: number) {
    return Number.isFinite(pixelsPerCm) ? Math.max(HANDLE_LEAST, Math.min(1, pixelsPerCm / HANDLE_FULL_AT)) : 1;
}

/** How many screen pixels a centimetre takes at a point of the scene, measured across the view so it does not depend on where the camera looks from. */
export function pixelsPerCm(point: Vector3, camera: Camera, view: View) {
    along.setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar(SPAN).add(point).project(camera);
    at.copy(point).project(camera);
    return Math.hypot((along.x - at.x) * view.width / 2, (along.y - at.y) * view.height / 2) / SPAN;
}

/** The scale a handle is drawn at where it stands. A held handle is its drawn size, so the angle or size it shows reads. */
export function handleScaleAt(point: Vector3, el: HTMLElement, camera: Camera, view: View) {
    return HELD.some(name => el.classList.contains(name)) ? 1 : Math.round(handleScale(pixelsPerCm(point, camera, view)) * 1000) / 1000;
}

/** Tells the stylesheet the scale, so the touch area stays as wide on screen as the handle is drawn smaller. */
export function showHandleScale(el: HTMLElement, scale: number) {
    if (el.dataset?.handleScale === String(scale)) return;
    el.style.setProperty('--handle-scale', String(scale));
    if (el.dataset) el.dataset.handleScale = String(scale);
}

/** Sizes a label that is a handle, through the scale every label is drawn with (`canvasScale`); other labels are left alone. */
export function sizeCanvasHandle(label: HandleLabel, camera: Camera, view: View) {
    if (!(label.handle ??= label.el.matches(CANVAS_HANDLES))) return;
    const point = new Vector3().copy(label.p);
    label.owner?.localToWorld(point);
    label.canvasScale = handleScaleAt(point, label.el, camera, view);
    showHandleScale(label.el, label.canvasScale);
}
