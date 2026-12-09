import { wardrobePanelThickness, type PanelStockDesign } from '../../domain/wardrobe/carcass';
import type { CameraPose } from '../viewport/camera-types';
import type { MountEditorBindingsPorts } from './mount-editor-bindings.ports';

/** How much of the space on each side of a part its close-up keeps: enough to read its gaps to what is next to it,
 * not the whole wardrobe. A side never shows less than `PART_MIN_CM`. */
export const PART_CONTEXT_CM = 45;
export const PART_MIN_CM = 50;
/** Almost level, so gaps read at their true size; a touch above so the boards still read as boards. */
export const PART_ELEVATION = .08;
const FRONT_DEPTH = 12;

type PartGeometry = Pick<MountEditorBindingsPorts['geometry'], 'itemGeom' | 'itemMeasurements' | 'dividerRect' | 'dividerMeasurements'
    | 'widths' | 'interiorFloor'>;
interface PartCabinet {
    id: number; x: number; y?: number; z: number; angle: number;
    state: PanelStockDesign & { w: number; d: number; sel: number; item: number; divider: number; dividers?: readonly unknown[] };
}
export interface PartBox { x: number; y: number; z: number; w: number; h: number; d: number }

/** Which part is chosen (a fitting or a board of the active cabinet), or null for none. */
export function partKey(cabinet: PartCabinet): string | null {
    const s = cabinet.state;
    if (s.item >= 0) return cabinet.id + ':item:' + s.sel + ':' + s.item;
    if (s.divider >= 0 && s.dividers?.[s.divider]) return cabinet.id + ':board:' + s.divider;
    return null;
}

/** The box a phone's close-up of the chosen part fits, in the room's centimetres: the part with up to
 * `PART_CONTEXT_CM` of the space on each side it can be moved to (above and below a shelf or fitting, beside a
 * divider), at the cabinet's front. Null when no part is chosen. */
export function partWorkBox(cabinet: PartCabinet, geometry: PartGeometry): PartBox | null {
    const s = cabinet.state, near = (gap: number | undefined) => Math.min(Math.max(0, gap ?? 0), PART_CONTEXT_CM);
    let x0: number, x1: number, y0: number, y1: number;
    if (s.item >= 0) {
        const g = geometry.itemGeom(s.sel, s.item), m = geometry.itemMeasurements(s.sel, s.item);
        if (!g) return null;
        x0 = g.x0; x1 = g.x1; y0 = g.y0 - near(m?.gapBelow); y1 = g.y1 + near(m?.gapAbove);
    } else if (s.divider >= 0) {
        const d = (s.dividers as Parameters<PartGeometry['dividerRect']>[0][] | undefined)?.[s.divider];
        if (!d) return null;
        const r = geometry.dividerRect(d), m = geometry.dividerMeasurements(s.divider);
        const stock = wardrobePanelThickness(s);
        const left = stock + geometry.widths().slice(0, d.i).reduce((a, b) => a + b + stock, 0), floor = geometry.interiorFloor();
        x0 = left + r.x0; x1 = left + r.x1; y0 = floor + r.y0; y1 = floor + r.y1;
        if (d.orientation === 'horizontal') { y0 -= near(m?.before); y1 += near(m?.after); }
        else { x0 -= near(m?.before); x1 += near(m?.after); }
    } else return null;
    const w = Math.max(PART_MIN_CM, x1 - x0), h = Math.max(PART_MIN_CM, y1 - y0);
    // The middle across the cabinet's front, turned with it.
    const cx = (x0 + x1) / 2 - s.w / 2, cz = s.d / 2 - FRONT_DEPTH / 2, a = cabinet.angle * Math.PI / 180;
    return { x: cabinet.x + cx * Math.cos(a) + cz * Math.sin(a), z: cabinet.z - cx * Math.sin(a) + cz * Math.cos(a),
        y: (cabinet.y || 0) + (y0 + y1) / 2, w, h, d: FRONT_DEPTH };
}

/** On a phone a chosen shelf, divider or fitting is too small to set by hand in the view of the whole wardrobe: the
 * camera turns to face it and comes close, with its gaps in view. The close-up is a framed box, so it is fitted again
 * while the Size sheet opens, is dragged or closes. Choosing back up (to a bay or the wardrobe) returns to the view
 * from before, unless something else has already moved the camera. Taps, keys, undo and every other way a part is
 * chosen are covered alike: the choice is read once a frame, never while a gesture or a measurement edit runs. */
export function bindPartFraming({ dom, model, geometry, camera, cameraState, selectionState, interactionState, resources, lifetime, make }:
    Pick<MountEditorBindingsPorts, 'dom' | 'model' | 'geometry' | 'camera' | 'cameraState' | 'selectionState' | 'interactionState'
        | 'resources' | 'lifetime' | 'make'>) {
    let framed: string | null = null, home: CameraPose | null = null;
    const busy = () => {
        const app = dom.$('#app');
        return !!(interactionState.drag || interactionState.moveMode || interactionState.dividerGesture || interactionState.itemEdgeGesture
            || interactionState.wardrobeGesture || interactionState.rotationGesture)
            || app.dataset.scrubbing !== undefined || app.dataset.accordion !== undefined;
    };
    const frame = () => {
        // Make has a camera of its own.
        if (busy() || make?.active) return;
        const cabinet = dom.width <= 900 && model.scene.wardrobes.length && selectionState.viewMode === 'furniture'
            && !selectionState.shapeEditing ? model.activeCabinet() : null;
        const key = cabinet ? partKey(cabinet) : null;
        if (key === framed) return;
        if (key && cabinet) {
            const box = partWorkBox(cabinet, geometry);
            if (!box) return;
            if (!framed) home = camera.camNow();
            camera.frameBox(box, cabinet.angle * Math.PI / 180, PART_ELEVATION, 1.12);
            framed = cameraState.part = key;
            return;
        }
        const back = home;
        framed = cameraState.part = null; home = null;
        if (back && !cameraState.camGoal) { camera.camRelease(); camera.cameraFlyTo(back); }
    };
    resources.frameHooks.add(frame);
    lifetime.cleanup(() => { resources.frameHooks.delete(frame); cameraState.part = null; });
}
