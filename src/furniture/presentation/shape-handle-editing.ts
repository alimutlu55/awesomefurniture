import type { WardrobeShape } from '../../design/domain/wardrobe/shape/outline';
import type { DesignHistory } from '../../editing/application/history/design-edits';
import type { OpenEdit } from '../../editing/application/history/open-edit';
import type { EditorCabinet } from '../../editing/application/projects/editor-scene';
import type { Redraws } from '../../editing/application/redraws';
import type { ShapeEdits, ShapeFrame } from '../application/shape-edits';
import { plinthOf, wardrobePanelThickness } from '../domain/wardrobe/carcass';
import { friendlyProblem, partitionPositions, resolveShape, shapeProblems } from '../domain/wardrobe/shape/wardrobe-shape';
import { moveShapeHandle, profileAt, type ShapeSide } from '../domain/wardrobe/shape/shape-handle-edit';
import { AUTO_ALIGN_CM, alignTo, type Align } from '../../basics/domain/geometry/alignment';
import { lengthText, unitSuffix } from '../../kit/presentation/length-unit-state';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

export interface ShapeHandlePorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
    model: { activeCabinet(): EditorCabinet;
        scene?: import('../../editing/application/projects/editor-scene').EditorScene };
    sceneCommands: Pick<ShapeEdits, 'setShape' | 'shapeEditProblem' | 'growFrontShape'>;
    picking: { frontPoint(e: PointerEvent, side?: ShapeSide): { x: number; y: number } | null };
    history: Pick<DesignHistory, 'begin'>;
    redraws: Pick<Redraws, 'tell'>;
}
interface HandleDrag {
    index: number; side: ShapeSide; pointer: number; target: HTMLElement; edit: OpenEdit;
    start: { x: number; y: number }; original: WardrobeShape; last: WardrobeShape;
    frame: ShapeFrame; angle: number; dx: number; dy: number; moved: boolean;
    lockX: Align | null; lockY: Align | null;
    guides: { orient: 'h' | 'v'; pos: number; label: string }[];
    reason: string | null;
}
export function createShapeHandleEditing({ model, sceneCommands, picking, history, redraws, studioCtx }: ShapeHandlePorts) {
    requireStudioCtx(studioCtx, 'createShapeHandleEditing');
    let drag: HandleDrag | null = null;
    let focusedPoint: number | null = null, focusedSide: ShapeSide = 'front';
    const state = () => model.activeCabinet().state;
    const current = () => resolveShape(studioCtx, state());
    const editable = (shape: WardrobeShape): WardrobeShape => ({ ...shape, template: 'custom' });
    const round = (v: number) => Math.round(v * 10) / 10;
    const tolerance = () => AUTO_ALIGN_CM;
    const profileSide = () => drag?.side ?? focusedSide;
    const profile = () => profileAt(drag?.last ?? current(), profileSide());
    function frameFor(frame: ShapeFrame, angle: number, offset: number, w: number): ShapeFrame {
        const a = angle * Math.PI / 180;
        return { w, x: frame.x + offset * Math.cos(a), z: frame.z - offset * Math.sin(a) };
    }
    function heightTargets(shape: WardrobeShape, index: number): Align[] {
        const c = model.activeCabinet(), base = c.y || 0;
        return [...shape.top.flatMap((p, k) => k === index ? [] : [{ v: p.y, label: 'Level with break ' + (k + 1) }]),
            ...(model.scene?.wardrobes ?? []).filter(o => o.id !== c.id).map(o => ({ v: (o.y || 0) + o.state.h - base, label: 'Level with neighbour' })),
            ...(model.scene?.studio?.walls ?? []).map(w => ({ v: w.height - base, label: 'Level with wall' }))];
    }
    function positionTargets(shape: WardrobeShape, index: number): Align[] {
        const s = state(), w = s.w, stock = wardrobePanelThickness(studioCtx, s), out: Align[] = [{ v: w / 2, label: 'Centred' }];
        for (const x of partitionPositions(studioCtx, s)) out.push({ v: x, label: 'Aligned with partition' }, { v: x + stock, label: 'Aligned with partition' });
        shape.top.forEach((p, k) => { if (k !== index) out.push({ v: p.x, label: 'Aligned with break ' + (k + 1) }); });
        return out;
    }
    function beginHandleDrag(e: PointerEvent, index: number, target: HTMLElement, side: ShapeSide = 'front') {
        if (drag) return;
        const start = picking.frontPoint(e, side);
        if (!start) return;
        e.preventDefault(); e.stopPropagation();
        const cabinet = model.activeCabinet(), original = current();
        focusedSide = side;
        drag = { index, side, pointer: e.pointerId, target, edit: history.begin(), start: { x: start.x, y: start.y },
            original, last: original, frame: { w: cabinet.state.w, x: cabinet.x, z: cabinet.z }, angle: cabinet.angle,
            dx: 0, dy: 0, moved: false, lockX: null, lockY: null, guides: [], reason: null };
        try { target.setPointerCapture(e.pointerId); } catch { /* pointer already ended */ }
    }
    function moveHandleDrag(e: PointerEvent) {
        const g = drag;
        if (!g || e.pointerId !== g.pointer) return;
        const p = picking.frontPoint(e, g.side);
        if (!p) return;
        const cabinet = model.activeCabinet(), a = g.angle * Math.PI / 180;
        // The width drag shifts the group centre. Convert back to the initial frame
        // so repeated pointer events follow the finger without accumulating drift.
        const x = p.x + (cabinet.x - g.frame.x) * Math.cos(a) - (cabinet.z - g.frame.z) * Math.sin(a);
        const o = profileAt(g.original, g.side), point = o.top[g.index]!;
        const rawY = point.y + p.y - g.start.y, rawX = point.x + x - g.start.x;
        const alignY = alignTo(rawY, heightTargets(o, g.index), g.lockY, tolerance(), 1);
        const interior = g.index > 0 && g.index < o.top.length - 1;
        const alignX = interior ? alignTo(rawX, positionTargets(o, g.index), g.lockX, tolerance(), 1) : null;
        g.lockX = alignX; g.lockY = alignY;
        g.guides = [
            ...(alignY ? [{ orient: 'h' as const, pos: alignY.v, label: alignY.label }] : []),
            ...(alignX ? [{ orient: 'v' as const, pos: alignX.v, label: alignX.label }] : []),
        ];
        const dx = (alignX?.v ?? round(rawX)) - point.x, dy = (alignY?.v ?? round(rawY)) - point.y;
        if (!g.moved && Math.abs(dx) + Math.abs(dy) < .05) return;
        const candidate = (t: number) => {
            const atX = g.dx + (dx - g.dx) * t, atY = g.dy + (dy - g.dy) * t;
            const edit = moveShapeHandle(g.original, g.side, g.index, atX, atY, g.frame.w);
            const frame = frameFor(g.frame, g.angle, edit.offset, edit.w);
            const shape = g.side === 'front' ? sceneCommands.growFrontShape(edit.shape, g.original, frame) : edit.shape;
            return { shape: editable(shape), frame, dx: atX, dy: atY };
        };
        const want = candidate(1), problem = shapeProblems(want.shape, want.frame.w, wardrobePanelThickness(studioCtx, state()), plinthOf(state()))[0];
        g.reason = problem ? friendlyProblem(problem) : null;
        const valid = (t: number) => {
            const edit = candidate(t);
            return sceneCommands.shapeEditProblem(edit.shape, edit.frame) === null ? edit : null;
        };
        let next = valid(1);
        if (!next) {
            g.guides = [];
            let lo = 0, hi = 1;
            for (let n = 0; n < 14; n++) {
                const mid = (lo + hi) / 2, edit = valid(mid);
                if (edit) { lo = mid; next = edit; } else hi = mid;
            }
        }
        if (!next || (JSON.stringify(next.shape) === JSON.stringify(g.last) && next.frame.w === state().w)) {
            redraws.tell(); return;
        }
        if (sceneCommands.setShape(next.shape, false, false, next.frame)) {
            g.last = next.shape; g.dx = next.dx; g.dy = next.dy; g.moved = true;
            redraws.tell();
        }
    }
    function endHandleDrag(cancel = false) {
        if (!drag) return;
        const g = drag; drag = null;
        if (g.target.hasPointerCapture(g.pointer)) g.target.releasePointerCapture(g.pointer);
        const cabinet = model.activeCabinet(), final = cabinet.state.shape;
        const frame = { w: cabinet.state.w, x: cabinet.x, z: cabinet.z };
        if (cancel || !g.moved || !final) { g.edit.cancel(); return; }
        g.edit.restart();
        sceneCommands.setShape(final, false, true, frame);
        g.edit.keep();
    }
    function nudge(index: number, dx: number, dy: number, side: ShapeSide = 'front') {
        const cabinet = model.activeCabinet(), shape = current();
        if (!shape.top[index]) return;
        const oldWidth = state().w;
        const edit = moveShapeHandle(shape, side, index, dx, dy, oldWidth);
        const frame = frameFor({ w: state().w, x: cabinet.x, z: cabinet.z }, cabinet.angle, edit.offset, edit.w);
        const next = side === 'front' ? sceneCommands.growFrontShape(edit.shape, shape, frame) : edit.shape;
        focusedSide = side;
        if (!sceneCommands.setShape(editable(next), true, true, frame)) redraws.tell();
    }
    function setFocusedPoint(index: number | null, side: ShapeSide = 'front') {
        if (focusedPoint === index && focusedSide === side) return;
        focusedPoint = index; focusedSide = side; redraws.tell();
    }
    function dragRulers() {
        const index = drag?.index ?? focusedPoint, shape = profile();
        if (index === null || !shape.top[index]) return [];
        const p = shape.top[index]!, w = state().w, x = p.x - w / 2;
        const out: { a: { x: number; y: number }; b: { x: number; y: number }; text: string; axis: 'width' | 'height' }[] = [];
        if (index > 0 && index < shape.top.length - 1 && p.x > .5 && p.x < w - .5)
            out.push({ a: { x: -w / 2, y: p.y }, b: { x, y: p.y }, text: 'x ' + lengthText(p.x) + unitSuffix(), axis: 'width' });
        else out.push({ a: { x: -w / 2, y: p.y }, b: { x: w / 2, y: p.y }, text: 'W ' + lengthText(w) + unitSuffix(), axis: 'width' });
        out.push({ a: { x, y: 0 }, b: { x, y: p.y }, text: 'y ' + lengthText(p.y) + unitSuffix(), axis: 'height' });
        return out;
    }
    return { beginHandleDrag, moveHandleDrag, endHandleDrag, nudge, setFocusedPoint, dragRulers, profileSide,
        drag: () => drag, dragging: () => drag !== null, guides: () => drag?.guides ?? [], setScale: (_v: number) => { /* Snapping uses physical millimetres at every zoom. */ } };
}
