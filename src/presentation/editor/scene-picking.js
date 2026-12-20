import * as THREE from "three";
import { boardsUnder } from './board-focus';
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
    const pointer = new THREE.Vector2();
    /** Points the picking ray through the pointer. */
    function aim(e) {
        const r = getRect();
        interactionState.ray.setFromCamera(pointer.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), resources.cam);
    }
    function frontPoint(e, side = 'front') {
        aim(e);
        const depth = (side === 'rear' ? 1 : -1) * model.activeCabinet().state.d / 2;
        const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), depth).applyMatrix4(renderState.Gr.matrixWorld);
        const point = interactionState.ray.ray.intersectPlane(plane, new THREE.Vector3());
        return point ? renderState.Gr.worldToLocal(point) : null;
    }
    /** The nearest object of `arr` under the pointer. The volume of a fitting that holds shelves carries `board`: the shelf
     * it was taken on (drawnUnder).
     * @returns {(THREE.Intersection & { board?: ReturnType<ReturnType<typeof boardsUnder>> }) | undefined} */
    function cast(e, arr) {
        aim(e);
        // A wardrobe hidden because it blocks the view takes no clicks: they reach what is behind it. A fitting's volume
        // takes one only where the fitting is drawn (drawnUnder): empty space is no object. What is seen of each piece is
        // looked up once, for all its volumes, and the nearest volume taken ends the search.
        const hits = interactionState.ray.intersectObjects(arr).filter(h => shown(h.object)), seen = new Map();
        const at = hits.findIndex(h => drawnUnder(h, seen)), first = hits[at];
        // Thin boards have a wider pointer target, which overlaps adjacent
        // fitting volumes at the same front plane. The board owns that overlap;
        // insertion order must not make it impossible to select or drag.
        return first && (hits.slice(at).find(h => h.object.userData.divider !== undefined
            && h.object.userData.wardrobe === first.object.userData.wardrobe
            && Math.abs(h.distance - first.distance) < .0001) ?? first);
    }
    /** Whether a fitting's volume (`hit`) takes the pointer: only where something drawn for that fitting is the first thing
     * seen there, wherever it is drawn (`fittingOf`, set by each renderer: its front, box, rail and clothes, an appliance,
     * a board, a front it hangs on the carcass, a basin in a run's worktop), or where a shelf or board is within a finger's
     * reach of the front with nothing standing before it (board-focus.ts boardUnder); never its empty space. A fitting that
     * holds shelves (holdsShelves: Shelves) draws nothing of its own but them, so it takes the pointer only on a shelf or
     * board, within reach of the front or else met where it is drawn (seen deep inside from above or below): `hit.board`.
     * Any other object (a bay, a board, a room part) is its own drawing.
     * Only the fitting's own drawing is cast against; what could stand before it is the piece's parts that are no
     * fitting's (its carcass, doors, the worktop pieces share), cast once per piece for the ray and kept in `seen`. */
    function drawnUnder(hit, seen) {
        const u = hit.object.userData;
        if (!u.parts) return true;
        const group = renderState.wardrobeGroups.find(g => g.userData.wardrobe === u.wardrobe) ?? u.parts.parent;
        if (!group) return false;
        if (!seen.has(group)) seen.set(group, sightOf(group));
        const sight = seen.get(group), ray = interactionState.ray;
        const before = sight.blockers.find(h => !drawnFor(h.object, u));
        const piece = model.scene?.wardrobes.find(w => w.id === u.wardrobe), item = piece?.state.secs[u.i]?.[u.j];
        // Something it draws in front of whatever else stands there.
        const drawn = meetDrawing([u.parts, ...sight.tagged.filter(o => drawnFor(o, u))], before ? before.distance + .05 : Infinity, false);
        if (!item) return !!drawn;
        const find = finderFor(piece, u.i), near = point => point ? find(group.worldToLocal(point.clone())) : null;
        const reach = () => !before || before.distance >= hit.distance - .1 ? near(hit.point) : null;
        return !!drawn || !!reach();
    }
    /** The boards of a piece's bay, read once until the piece is rebuilt (board-focus.ts boardsUnder). */
    const finders = new Map();
    function finderFor(piece, bay) {
        const key = piece.id + ':' + bay, kept = finders.get(key);
        if (kept && kept.state === piece.state && kept.stamp === renderState.buildStamp) return kept.find;
        const find = boardsUnder(piece.state, bay);
        finders.set(key, { state: piece.state, stamp: renderState.buildStamp, find });
        return find;
    }
    /** Where the ray meets a mesh on show under `roots` nearer than `limit`: the first one found, or with `nearest` the
     * nearest. Mesh by mesh, so a drawing with many parts (clothes on a rail) stops at the first it meets; a finely
     * modelled mesh (a garment, thousands of triangles) is met by its box, which is enough to tell what is tapped. */
    function meetDrawing(roots, limit, nearest) {
        const ray = interactionState.ray, out = [], stack = [...roots];
        let best;
        while (stack.length) {
            const o = stack.pop();
            if (!o.visible) continue;
            for (const c of o.children) stack.push(c);
            if (!o.isMesh || o.userData.highlight || !onShow(o)) continue;
            out.length = 0;
            if (triangles(o.geometry) > FINE) meetBox(o, out);
            else o.raycast(ray, out);
            for (const h of out) if (h.distance < limit && (!best || h.distance < best.distance)) best = h;
            if (best && !nearest) return best;
        }
        return best;
    }
    const FINE = 500, box = new THREE.Box3(), met = new THREE.Vector3();
    const triangles = g => (g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3;
    /** The ray against a mesh's bounding box, as an intersection in `out`. */
    function meetBox(o, out) {
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        const p = interactionState.ray.ray.intersectBox(box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld), met);
        if (p) out.push({ distance: interactionState.ray.ray.origin.distanceTo(p), point: p.clone(), object: o });
    }
    /** What the ray meets of a piece outside its fittings' own groups and pointer volumes: its carcass, doors and the parts
     * pieces share (a run's worktop), nearest first (`blockers`); and the drawings made for a fitting outside its group
     * (`tagged`: a front it hangs, a basin in the worktop). */
    function sightOf(group) {
        const shared = renderState.sharedGroups ?? [], tagged = [], rest = [];
        const own = new Set(group.children.flatMap(o => o.userData.parts ? [o.userData.parts] : []));
        for (const o of group.children) {
            if (own.has(o) || o.userData.parts) continue;
            if (o.userData.fittingOf) tagged.push(o);
            if (!o.userData.highlight && o.visible) rest.push(o);
        }
        for (const g of shared) g.traverse(o => { if (o.userData.fittingOf) tagged.push(o); });
        const blockers = interactionState.ray.intersectObjects([...rest, ...shared], true).filter(h => onShow(h.object) && !h.object.userData.highlight);
        return { blockers, tagged };
    }
    /** Whether `object` is drawn for the fitting whose volume's data is `u`: the nearest `fittingOf` it hangs from names
     * that fitting (and its piece, where it is drawn outside the piece's group). */
    function drawnFor(object, u) {
        for (let o = object; o; o = o.parent) {
            const of = o.userData.fittingOf;
            if (of) return of.i === u.i && of.j === u.j && (of.piece === undefined || of.piece === u.wardrobe);
        }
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
        aim(e);
        return interactionState.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -height), new THREE.Vector3());
    }
    /** Whether a mesh is drawn: it and everything it hangs from are visible, and it is not a shadow. */
    const onShow = o => {
        for (let q = o; q; q = q.parent) if (!q.visible) return false;
        return o.isMesh && o.material?.visible !== false && o.material?.opacity !== 0 && !o.userData.floorShadow;
    };
    /** The wardrobe or cabinet whose boards are under the pointer, its frame (sides, top, plinth) included, or undefined. */
    function pieceAt(e) {
        aim(e);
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
        aim(e);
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
    const probe = new THREE.Raycaster(), from = new THREE.Vector3(), way = new THREE.Vector3(), tried = new THREE.Vector3();
    /** What is drawn and solid: not a selection volume, not a shadow. */
    const surface = h => onShow(h.object) && !h.object.userData.hit;
    /** The visible surface under the pointer (Measure): where it is and which way it faces, in the room. Null: none. */
    function surfaceAt(e, snap = 0) {
        aim(e);
        const hit = interactionState.ray.intersectObjects(resources.scene.children, true).find(h => surface(h) && h.face);
        if (!hit) return null;
        const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
        if (normal.dot(interactionState.ray.ray.direction) > 0) normal.negate();
        // An edge or a corner of the part under the pointer, within `snap` pixels of it, takes the point: a measure
        // starts and ends on the board's own edges. Read in the part's own box, so a turned piece snaps true.
        const point = hit.point.clone(), part = /** @type {any} */ (hit.object), geometry = part.geometry;
        let snapped = false;
        if (snap && geometry && !part.isInstancedMesh) {
            if (!geometry.boundingBox) geometry.computeBoundingBox();
            const box = geometry.boundingBox, local = hit.object.worldToLocal(point.clone()), r = getRect(), px = e.clientX - r.left, py = e.clientY - r.top;
            for (const axis of ['x', 'y', 'z']) for (const edge of [box.min[axis], box.max[axis]]) {
                if (Math.abs(local[axis] - edge) < 1e-4) continue;
                tried.copy(local)[axis] = edge;
                const at = screenPoint(hit.object.localToWorld(tried));
                if (Math.hypot(at.x - px, at.y - py) > snap) continue;
                local[axis] = edge; snapped = true;
                break;
            }
            if (snapped) hit.object.localToWorld(point.copy(local));
        }
        return { point: { x: point.x, y: point.y, z: point.z }, normal: { x: normal.x, y: normal.y, z: normal.z }, snapped };
    }
    /** How far the nearest visible surface is from a point along a direction, within `reach`; null: nothing there. */
    function reachFrom(origin, direction, reach) {
        probe.set(from.set(origin.x, origin.y, origin.z), way.set(direction.x, direction.y, direction.z).normalize());
        probe.far = reach;
        return probe.intersectObjects(resources.scene.children, true).find(surface)?.distance ?? null;
    }
    /** Where a point of the room is on screen (canvas pixels). */
    const screenAt = point => screenPoint(from.set(point.x, point.y, point.z));
    return { frontPoint, cast, hitAt, groundPoint, screenPoint, surfaceAlong, pieceAt, pieceScreen, leafAt, frontBlocks, surfaceAt, reachFrom, screenAt };
}
