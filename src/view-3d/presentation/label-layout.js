import { sizeCanvasHandle } from './canvas-handle-sizing';
import { scrubberBottom } from './dimension-scrubber-label';
import { shapeHandleVisible } from './shape-handle-visibility';
import { deconflictLabels } from './label-deconflict';

/** Where the 3D view is on the page. Read anew each time: a sheet over the page changes it without a resize. */
export const canvasBox = cv => cv?.getBoundingClientRect?.() ?? { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };

/** A label's size on the page. Read anew each time: its style follows the window, the focus and typing in it. */
export const labelSize = ({ el, canvasScale = 1 }) => ({ w: (el.offsetWidth || 30) * canvasScale, h: (el.offsetHeight || 18) * canvasScale });

const SPACE = 6, NOTE_CLASSES = ['shape-measure', 'shape-guide', 'shape-coord', 'shape-reason'];
const has = (l, name) => l.el.classList.contains(name);
const show = (l, display) => { if (l.el.style.display !== display) l.el.style.display = display; };
const move = (l, { x, y }, scale = '') => {
    const next = `translate(-50%,-50%) translate(${x}px,${y}px)${scale}`;
    if (l.el.style.transform !== next) l.el.style.transform = next;
};
/** Which labels find their place first: a handle, then the line of the highest reach. */
const rank = l => (has(l, 'shape-handle') ? 2 : 0) + (has(l, 'reach-dimension') ? 1 : 0);

/** The words of the highest reach, at the end `at` of its line: past that end on the page, past its start `from` where the view has
 * no room there, and over the line where it has room at neither. */
function besideReach(at, from, { w, h }, view) {
    let dx = at.x - from.x, dy = at.y - from.y;
    const length = Math.hypot(dx, dy);
    if (length < 1) { dx = 1; dy = 0; } else { dx /= length; dy /= length; }
    const gap = 8, t = Math.min(Math.abs(dx) > .001 ? (w / 2 + gap) / Math.abs(dx) : Infinity, Math.abs(dy) > .001 ? (h / 2 + gap) / Math.abs(dy) : Infinity);
    const past = { x: at.x + dx * t, y: at.y + dy * t }, before = { x: from.x - dx * t, y: from.y - dy * t };
    return [past, before].find(({ x }) => view.holds(x, w)) ?? { x: view.within(past.x, w), y: past.y - h / 2 };
}
/** A size in the view and under the sizes already there. */
function clearOfSizes({ x, y }, { w, h }, view, bottom, placed) {
    const spot = { x: view.within(x, w), y: Math.max(h / 2 + SPACE, Math.min(view.height - h / 2 - bottom, y)), w, h };
    for (let n = 0; n < 8 && placed.some(q => Math.abs(spot.x - q.x) < (w + q.w) / 2 + 4 && Math.abs(spot.y - q.y) < (h + q.h) / 2 + 3); n++) spot.y += h + 5;
    placed.push(spot);
    return spot;
}
/** A note on a shape clear of its handles and its other notes: here, or one or two steps along; here where nothing is free. */
function clearOfHandles(l, { x, y }, { w, h }, view, placed) {
    const step = l.ruler?.axis === 'height' ? [w + 4, 0] : [0, -(h + 4)];
    const free = spot => placed.every(q => Math.abs(spot.x - q.x) >= (w + q.w) / 2 + 3 || Math.abs(spot.y - q.y) >= (h + q.h) / 2 + 3);
    const spot = [0, 1, 2].map(n => ({ x: x + step[0] * n, y: y + step[1] * n }))
        .find(at => free(at) && view.holds(at.x, w) && at.y - h / 2 >= SPACE && at.y + h / 2 <= view.height - 56) ?? { x, y };
    placed.push({ ...spot, w, h });
    return spot;
}
/** A handle clear of the piece it belongs to, however small the piece is drawn: at least its own half and a little from the
 * piece's nearest point `from`, on the side it already is. */
function clearOfPiece({ x, y }, from, { w, h }) {
    const length = Math.hypot(x - from.x, y - from.y), clear = Math.max(w, h) / 2 + 6;
    if (length >= clear) return { x, y };
    const dx = length < 1 ? 0 : (x - from.x) / length, dy = length < 1 ? 1 : (y - from.y) / length;
    return { x: from.x + dx * clear, y: from.y + dy * clear };
}

export function createLabelLayout({
    dom, renderState, resources, shapeInspector,
    drawScreenRuler, finishScreenRuler, overlay, inspector, updateItemResizeHandles,
    updateMoveIcons
}) {
    const { $, document } = dom;

    /** A point of the scene on the page, in the view `r`; `z` as the camera sees it. */
    function onPage(point, owner, r) {
        const q = renderState.pv.copy(point);
        owner?.localToWorld(q);
        q.project(resources.cam);
        return { x: (q.x * .5 + .5) * r.width, y: (-q.y * .5 + .5) * r.height, z: q.z };
    }
    /** The box on the page around points in the scene. */
    function clientBox(points, r) {
        const seen = points.map(p => onPage(p, null, r)), xs = seen.map(q => r.left + q.x), ys = seen.map(q => r.top + q.y);
        return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
    }
    const visible = (l, at) => l.visible !== false && at.z >= -1 && at.z <= 1 && l.owner?.visible !== false
        && shapeHandleVisible(l.el, l.owner, resources.cam, shapeInspector.drag()) && (!has(l, 'hover-dim') || l.el.dataset.active === 'true');
    /** The bar's box: its top is its name line's (toolbar-head.ts), which stands over the row the toolbar's own box is. */
    function toolbarBox(r) {
        const bar = $('#toolbar'), row = bar?.getBoundingClientRect(), head = bar?.querySelector?.('.contextual-head')?.getBoundingClientRect();
        return !row ? { top: r.height, height: 0 } : head?.height ? { top: Math.min(row.top, head.top), height: Math.max(row.bottom, head.bottom) - Math.min(row.top, head.top) } : row;
    }
    /** What stands in the view before the sizes find their place: the tools on it, and the handles of a fitting. */
    function standing(r) {
        const handles = renderState.itemEdgeHandles?.length ? renderState.itemEdgeHandles : [...document.querySelectorAll('.item-resize-handle')];
        return renderState.labs.filter(l => l.el.matches('.wardrobe-actions,.ground-rotate,.wardrobe-name')).map(l => ({ ...onPage(l.p, l.owner, r), ...labelSize(l) }))
            .concat(handles.filter(el => !el.hidden).map(el => {
                const b = el.getBoundingClientRect();
                return { x: b.left - r.left + b.width / 2, y: b.top - r.top + b.height / 2, w: b.width, h: b.height };
            }));
    }
    /** Where a label goes from the point `at` it belongs to, null where it has no place in the view. */
    function spotOf(l, at, size, { view, r, bottomOf, sizes, handles }) {
        if (l.reachFrom) return besideReach(at, onPage(l.reachFrom, l.owner, r), size, view);
        let spot = at;
        if (l.ruler) {
            spot = drawScreenRuler(l, r, size.w, size.h, { left: view.left, right: view.right, bottom: r.height - bottomOf(l) });
            if (!spot.visible) return null;
        } else if (has(l, 'dim') && !has(l, 'space-ruler') && !has(l, 'clearance')) spot = clearOfSizes(spot, size, view, bottomOf(l), sizes);
        if (has(l, 'shape-handle')) handles.push({ x: spot.x, y: spot.y, ...size });
        else if (NOTE_CLASSES.some(name => has(l, name))) spot = clearOfHandles(l, spot, size, view, handles);
        return l.standOff ? clearOfPiece(spot, onPage(l.standOff, l.owner, r), size) : spot;
    }

    let stood = '';
    /** Puts every label in its place. Answers whether one stands elsewhere than the last time: they keep clear of what is on the
     * page, and that may be moving. */
    return function positionLabels() {
        resources.cam.updateMatrixWorld(true);
        inspector.updateItemBar();
        overlay?.orient();
        const r = canvasBox(resources.cv), left = SPACE, right = r.width - SPACE;
        new Set(renderState.labs.map(l => l.owner).filter(Boolean)).forEach(owner => owner.updateWorldMatrix(true, false));
        renderState.labs.forEach(l => { sizeCanvasHandle(l, resources.cam, r); });
        updateItemResizeHandles();
        updateMoveIcons();
        let bar = null;
        const around = { r, sizes: standing(r), handles: [], bottomOf: l => scrubberBottom(l.el, r, () => bar ??= toolbarBox(r)), view: {
            left, right, height: r.height, holds: (x, w) => x - w / 2 >= left && x + w / 2 <= right, within: (x, w) => Math.max(left + w / 2, Math.min(right - w / 2, x)) } };
        // TRIAL: every label is shown or hidden, then all are measured, then all are moved: the page is laid out once, not once for each.
        const placing = renderState.labs.sort((a, b) => rank(b) - rank(a)).map(l => {
            const at = onPage(l.p, l.owner, r), seen = visible(l, at);
            show(l, !seen ? 'none' : has(l, 'wardrobe-actions') ? 'flex' : 'block');
            return { l, at, seen };
        }), sizes = globalThis.__trial?.step === false ? null : new Map(placing.filter(({ seen }) => seen).map(({ l }) => [l, labelSize(l)]));
        placing.forEach(({ l, at, seen }) => {
            if (!seen) { if (l.rulerNode) l.rulerNode.style.display = 'none'; return; }
            const spot = spotOf(l, at, sizes?.get(l) ?? labelSize(l), around);
            if (!spot) { l.el.style.display = 'none'; return; }
            if (l.rulerLayout) { l.rulerLayout.x = spot.x; l.rulerLayout.y = spot.y; }
            move(l, spot, l.canvasScale === undefined ? '' : ` scale(${l.canvasScale})`);
        });
        const shifts = deconflictLabels($('#labels'), r, new Map(renderState.labs.filter(l => l.clearOf && l.visible !== false).map(l => [l.el, clientBox(l.clearOf, r)])));
        renderState.labs.forEach(l => {
            if (l.ruler) finishScreenRuler(l, shifts?.get(l.el));
        });
        const stand = renderState.labs.map(({ el: { style } }) => style.display + style.transform).join(), moved = stand !== stood;
        stood = stand;
        return moved;
    };
}
