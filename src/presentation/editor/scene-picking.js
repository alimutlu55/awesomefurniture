import * as THREE from "three";
import { boardUnder } from './board-focus';
import { holdsShelves } from '../../domain/kitchen/cupboard-shelves';
/** An oblique ray may enter an empty opening before reaching an invisible
 * fitting volume. Such a volume cannot own selection or arm an item drag. */
export function fittingAtOpening(opening, fitting) {
    return !!opening && !!fitting && fitting.object.userData.wardrobe === opening.object.userData.wardrobe
        && fitting.object.userData.i === opening.object.userData.i
        // Roof-fitted boards use their physical, recessed mesh rather than a
        // front-plane volume. Their visible surface remains directly pickable.
        && (fitting.object.userData.divider !== undefined || !(fitting.distance > opening.distance + .1));
}
/** @param {import('./scene-picking.ports').CreateScenePickingPorts} ports */
export function createScenePicking({ dom, interactionState, renderState, resources, model }) {
    // Sheets and the software keyboard can change the canvas between events.
    // Picking must use its current bounds, including within the same frame.
    const getRect = () => resources.cv.getBoundingClientRect();
    function frontPoint(e, side = 'front') {
        const r = getRect();
        interactionState.ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: -(e.clientY - r.top) / r.height * 2 + 1 }, resources.cam);
        const depth = (side === 'rear' ? 1 : -1) * model.activeCabinet().state.d / 2;
        const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), depth).applyMatrix4(renderState.Gr.matrixWorld);
        const point = interactionState.ray.ray.intersectPlane(plane, new THREE.Vector3());
        return point ? renderState.Gr.worldToLocal(point) : null;
    }
    /** The nearest object of `arr` under the pointer. The volume of a fitting that holds shelves carries `board`: the shelf
     * it was taken on (drawnUnder).
     * @returns {(THREE.Intersection & { board?: ReturnType<typeof boardUnder> }) | undefined} */
    function cast(e, arr) {
        const r = getRect();
        interactionState.ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: -(e.clientY - r.top) / r.height * 2 + 1 }, resources.cam);
        // A wardrobe hidden because it blocks the view takes no clicks: they reach what is behind it. A fitting's volume
        // takes one only where the fitting is drawn (its front, box, rail and clothes, boards): empty space is no object.
        const hits = interactionState.ray.intersectObjects(arr).filter(h => shown(h.object) && drawnUnder(h)), first = hits[0];
        // Thin boards have a wider pointer target, which overlaps adjacent
        // fitting volumes at the same front plane. The board owns that overlap;
        // insertion order must not make it impossible to select or drag.
        return first && (hits.find(h => h.object.userData.divider !== undefined
            && h.object.userData.wardrobe === first.object.userData.wardrobe
            && Math.abs(h.distance - first.distance) < .0001) ?? first);
    }
    /** Whether a fitting's volume (`hit`) takes the pointer: only where the first thing seen of its piece is something its
     * renderer drew (`userData.parts`: a front, a box, a rail and its clothes, an appliance, a board) or a front it hangs
     * on the carcass (`frontOf`: a cover), or where a shelf or board is within a finger's reach of the front with nothing
     * standing before it (board-focus.ts boardUnder); never its empty space. A fitting that holds shelves (holdsShelves:
     * Shelves) draws nothing of its own but them, so it takes the pointer only on a shelf or board, within reach of the
     * front or else met where it is drawn (seen deep inside from above or below): `hit.board`. Any other object (a bay, a
     * board, a room part) is its own drawing. */
    function drawnUnder(hit) {
        const u = hit.object.userData, parts = u.parts;
        if (!parts) return true;
        const group = renderState.wardrobeGroups.find(g => g.userData.wardrobe === u.wardrobe) ?? parts.parent;
        const seen = group ? interactionState.ray.intersectObject(group, true).find(h => onShow(h.object) && !h.object.userData.highlight) : undefined;
        const drawn = seen && (within(seen.object, parts) || hungBy(seen.object, u)) ? seen : undefined;
        const piece = model.scene?.wardrobes.find(w => w.id === u.wardrobe), item = piece?.state.secs[u.i]?.[u.j];
        if (!item || !group) return !!drawn;
        const near = point => point ? boardUnder(piece.state, u.i, group.worldToLocal(point.clone())) : null;
        const reach = () => !seen || seen.distance >= hit.distance - .1 ? near(hit.point) : null;
        if (!holdsShelves(item.k)) return !!drawn || !!reach();
        hit.board = reach() ?? (drawn ? near(drawn.point) : null);
        return !!hit.board;
    }
    /** Whether `object` is part of a front fitting `u` hangs on the carcass (door-renderer.ts `frontOf`: a cover, a flap). */
    function hungBy(object, u) {
        for (let o = object; o; o = o.parent) if (o.userData.frontOf) return o.userData.frontOf[0] === u.i && o.userData.frontOf[1] === u.j;
        return false;
    }
    /** Whether `object` hangs from `parent`. */
    function within(object, parent) {
        for (let o = object; o; o = o.parent) if (o === parent) return true;
        return false;
    }
    /** Whether the object's top group (a wardrobe, or the room) is on show. */
    function shown(object) {
        let o = object;
        while (o.parent && o.parent.type !== 'Scene') o = o.parent;
        return o.visible;
    }
    function hitAt(e) {
        const h = cast(e, renderState.hits);
        return h ? h.object.userData.i : -1;
    }
    function groundPoint(e, height = 0) {
        const r = getRect();
        interactionState.ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: -(e.clientY - r.top) / r.height * 2 + 1 }, resources.cam);
        return interactionState.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -height), new THREE.Vector3());
    }
    /** Whether a mesh is drawn: it and everything it hangs from are visible, and it is not a shadow. */
    const onShow = o => {
        for (let q = o; q; q = q.parent) if (!q.visible) return false;
        return o.isMesh && o.material?.visible !== false && o.material?.opacity !== 0 && !o.userData.floorShadow;
    };
    /** The wardrobe or cabinet whose boards are under the pointer, its frame (sides, top, plinth) included, or undefined. */
    function pieceAt(e) {
        const r = getRect();
        interactionState.ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: -(e.clientY - r.top) / r.height * 2 + 1 }, resources.cam);
        let g = interactionState.ray.intersectObjects(renderState.wardrobeGroups, true).find(h => onShow(h.object))?.object;
        while (g && !renderState.wardrobeGroups.includes(g)) g = g.parent;
        return g?.userData.wardrobe;
    }
    /** Check whether a front that is not fully open (a door, a flap, a drop-down door: front-motion-state.ts
     * hasShutFronts) covers a point on the cabinet front at its current position. */
    function frontBlocks(cabinet, x, y) {
        const group = renderState.wardrobeGroups.find(object => object.userData.wardrobe === cabinet.id);
        if (!group || !renderState.frontMotion.hasShutFronts(cabinet.id)) return false;
        const doors = renderState.pivots.filter(pivot => pivot.userData.wardrobe === cabinet.id
            && pivot.userData.frontMotion.motion.kind !== 'slide');
        const depth = cabinet.state.d / 2;
        const distance = Math.max(cabinet.state.w, cabinet.state.d) + 10;
        group.updateWorldMatrix(true, true);
        const origin = group.localToWorld(new THREE.Vector3(x, y, depth + distance));
        const end = group.localToWorld(new THREE.Vector3(x, y, depth - 1));
        const ray = new THREE.Raycaster(origin, end.clone().sub(origin).normalize(), 0, end.distanceTo(origin));
        return ray.intersectObjects(doors, true).some(hit => onShow(hit.object));
    }
    /** The door leaf under the pointer, nearest first, with the wardrobe it hangs on and the bay it closes, or undefined. */
    function leafAt(e) {
        const r = getRect();
        interactionState.ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: -(e.clientY - r.top) / r.height * 2 + 1 }, resources.cam);
        let p = interactionState.ray.intersectObjects(renderState.pivots, true).find(h => onShow(h.object))?.object;
        while (p && p.userData.leaf === undefined) p = p.parent;
        let g = p;
        while (g && !renderState.wardrobeGroups.includes(g)) g = g.parent;
        return p && g ? { wardrobe: g.userData.wardrobe, bay: p.userData.bay ?? model.activeCabinet().state.sel, key: p.userData.leaf } : undefined;
    }
    /** The first surface on show (a wall, the floor, furniture) on the line from `origin` through `toward`, no further
     * than `far` centimetres, or null. Hit boxes and hidden parts are seen through. */
    function surfaceAlong(origin, toward, far) {
        const from = new THREE.Vector3(origin.x, origin.y, origin.z), ray = interactionState.ray;
        ray.set(from, new THREE.Vector3(toward.x, toward.y, toward.z).sub(from).normalize());
        ray.far = far;
        const hit = ray.intersectObjects(resources.scene.children, true).find(h => onShow(h.object));
        ray.far = Infinity;
        return hit ? hit.point.clone() : null;
    }
    function screenPoint(p) {
        const r = getRect(), q = p.clone().project(resources.cam);
        return { x: (q.x * .5 + .5) * r.width, y: (-q.y * .5 + .5) * r.height };
    }
    const pieceBox = new THREE.Box3(), partBox = new THREE.Box3(), middle = new THREE.Vector3();
    /** Where a wardrobe or cabinet's middle is on screen (canvas pixels), or null when it is not drawn. */
    function pieceScreen(id) {
        const g = renderState.wardrobeGroups.find(o => o.userData.wardrobe === id);
        if (!g) return null;
        // The boards on show only: hit boxes and hidden fitting volumes stand taller than the piece.
        pieceBox.makeEmpty();
        g.traverse(o => { if (onShow(o) && !o.userData.hit && o.geometry) pieceBox.union(partBox.setFromObject(o)); });
        return pieceBox.isEmpty() ? null : screenPoint(pieceBox.getCenter(middle));
    }
    return { frontPoint, cast, hitAt, groundPoint, screenPoint, surfaceAlong, pieceAt, pieceScreen, leafAt, frontBlocks };
}
