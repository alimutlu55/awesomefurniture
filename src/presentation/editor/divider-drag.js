import { INTERIOR_SNAP_CM, snapArmed, snapToleranceCm } from '../../domain/geometry/alignment';
/** @param {Pick<import('./editor-gestures.ports').CreateEditorGesturesPorts, 'dom' | 'resources' | 'model' | 'picking' | 'camera' | 'cameraState' | 'interactionState' | 'commands' | 'rendering' | 'history' | 'inspector'>} ports */
export function createDividerDrag({ dom, resources, model, picking, camera, cameraState, interactionState, commands, rendering, history, inspector }) {
    function beginDividerDrag(e, index, target = resources.cv) {
        const cabinet = model.activeCabinet();
        const d = cabinet.state.dividers?.[index], point = picking.frontPoint(e);
        if (!d || !point || picking.frontBlocks(cabinet, point.x, point.y)) return;
        target = resources.cv;
        camera.camRelease();
        cameraState.tgtY = cameraState.tgt.y;
        cameraState.vsT = cameraState.vs;
        cameraState.vzT = cameraState.vz;
        // A few screen pixels in centimetres on the board's plane: how close it must come to line up.
        const aside = picking.frontPoint({ clientX: e.clientX + 10, clientY: e.clientY });
        const cmPer10px = aside ? Math.hypot(aside.x - point.x, aside.y - point.y) : 0;
        const tolerance = snapToleranceCm(cmPer10px > 0 ? 10 / cmPer10px : 0, e.pointerType === 'touch', INTERIOR_SNAP_CM);
        interactionState.dividerGesture = { index, point, original: { ...d }, snapshot: model.snapshot(), pointer: e.pointerId, target, pressX: e.clientX, pressY: e.clientY, moved: false,
            tolerance, lock: null, guide: null };
        target.setPointerCapture(e.pointerId);
    }
    /** A Shelves fitting's shelf (board-focus.ts ShelfItemRef) dragged up or down as the gesture a divider's is: it goes
     * as far as the shelves and boards round it let it (cupboard-shelves.ts), one undo step when it is let go.
     * @param {PointerEvent} e @param {{ bay: number, item: number, shelf: number, y0: number, y1: number }} shelf @param {(ref: { bay: number, item: number, shelf: number }) => void} chosen */
    function beginShelfDrag(e, shelf, chosen) {
        const point = picking.frontPoint(e);
        if (!point) return false;
        camera.camRelease();
        interactionState.dividerGesture = { index: -1, shelf: { bay: shelf.bay, item: shelf.item, shelf: shelf.shelf }, from: (shelf.y0 + shelf.y1) / 2, chosen,
            point, original: null, snapshot: model.snapshot(), pointer: e.pointerId, target: resources.cv, pressX: e.clientX, pressY: e.clientY, moved: false, tolerance: 0, lock: null, guide: null };
        resources.cv.setPointerCapture(e.pointerId);
        return true;
    }
    function moveDividerDrag(e) {
        const g = interactionState.dividerGesture;
        if (!g || e.pointerId !== g.pointer) {
            return;
        }
        if (!g.moved && Math.hypot(e.clientX - g.pressX, e.clientY - g.pressY) < 4) {
            return;
        }
        g.moved = true;
        if (g.shelf) {
            const point = picking.frontPoint(e);
            if (!point) return;
            // Each step starts from the design as it was pressed, so the shelf follows the pointer, not its last place.
            model.restore(g.snapshot);
            const next = commands.moveShelfTo(g.shelf, g.from + point.y - g.point.y);
            if (next) g.chosen(next);
            rendering.build();
            return;
        }
        // While it moves, its gaps read clearly and nothing else on the model competes with them.
        const labels = dom.$?.('#labels');
        if (labels) labels.dataset.assist = 'divider';
        const point = picking.frontPoint(e);
        if (!point) {
            return;
        }
        const hor = g.original.orientation === 'horizontal';
        const raw = (hor ? g.original.y : g.original.x) + (hor ? point.y - g.point.y : point.x - g.point.x);
        const { moved, line, guide } = commands.alignDividerTo(g.index, raw, { tolerance: g.tolerance, lock: g.lock,
            free: e.shiftKey || !snapArmed(g, raw - (hor ? g.original.y : g.original.x), g.tolerance) });
        g.lock = line;
        g.guide = guide;
        // Shelves and fittings attached to it moved too: the wardrobe is redrawn, else just the board.
        if (moved === 'all') rendering.build();
        else if (moved) rendering.refreshDividerVisual(g.index);
    }
    function finishDividerDrag(cancel = false) {
        const g = interactionState.dividerGesture;
        if (!g) {
            return;
        }
        interactionState.dividerGesture = null;
        const labels = dom.$?.('#labels');
        if (labels) delete labels.dataset.assist;
        if (cancel) {
            model.restore(g.snapshot);
        }
        else if (model.snapshot() !== g.snapshot) {
            history.checkpoint(g.snapshot);
            inspector.histUI();
        }
        if (g.target.hasPointerCapture(g.pointer)) {
            g.target.releasePointerCapture(g.pointer);
        }
        inspector.update(true);
        if (!g.moved && !cancel && !g.shelf) {
            inspector.showPop(null, '#pop4');
        }
    }
    return { beginDividerDrag, beginShelfDrag, moveDividerDrag, finishDividerDrag };
}
