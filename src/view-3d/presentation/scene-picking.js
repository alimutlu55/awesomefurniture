import * as THREE from "three";
import { createBoardFocus } from '../../furniture/presentation/board-focus';
import { faceNormal, snapToFace } from '../../kit/presentation/measure-snap';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
/** An oblique ray may enter an empty opening before reaching an invisible
 * fitting volume. Such a volume cannot own selection or arm an item drag. */
export function fittingAtOpening(opening, fitting) {
    return !!opening && !!fitting && fitting.object.userData.wardrobe === opening.object.userData.wardrobe
        && fitting.object.userData.i === opening.object.userData.i
        // Roof-fitted boards use their physical, recessed mesh rather than a
        // front-plane volume. Their visible surface remains directly pickable.
        && (fitting.object.userData.divider !== undefined || !(fitting.distance > opening.distance + .1));
}
/** @typedef {{ x: number, y: number, z: number }} Point3 */
/** @param {import('./scene-picking.ports').CreateScenePickingPorts} ports */
export function createScenePicking({ studioCtx, dom, interactionState, renderState, resources, model }) {
    // Sheets and the software keyboard can change the canvas between events.
    // Picking must use its current bounds, including within the same frame.
    requireStudioCtx(studioCtx, 'createScenePicking');
    const { boardsUnder } = createBoardFocus({ studioCtx });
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
    /** The point under the pointer on the upright plane through `at` that faces `angle` degrees, or null. */
    function uprightPoint(e, at, angle) {
        aim(e);
        const turn = angle * Math.PI / 180, facing = new THREE.Vector3(Math.sin(turn), 0, Math.cos(turn));
        return interactionState.ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(facing, new THREE.Vector3(at.x, at.y, at.z)), new THREE.Vector3());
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
    /** Whether one of a piece's `fronts` stands before a point on its front now; `inset`: how far behind the front they may. */
    function standsBefore(cabinet, x, y, fronts, inset) {
        const group = renderState.wardrobeGroups.find(object => object.userData.wardrobe === cabinet.id);
        if (!group) return false;
        const depth = cabinet.state.d / 2;
        const distance = Math.max(cabinet.state.w, cabinet.state.d) + 10;
        group.updateWorldMatrix(true, true);
        const origin = group.localToWorld(new THREE.Vector3(x, y, depth + distance));
        const end = group.localToWorld(new THREE.Vector3(x, y, depth - inset));
        const ray = new THREE.Raycaster(origin, end.clone().sub(origin).normalize(), 0, end.distanceTo(origin));
        return ray.intersectObjects(fronts, true).some(hit => onShow(hit.object));
    }
    const frontsOf = cabinet => renderState.pivots.filter(pivot => pivot.userData.wardrobe === cabinet.id);
    /** Check whether a front that is not fully open (a door, a flap, a drop-down door: front-motion-state.ts
     * hasShutFronts) covers a point on the cabinet front at its current position. */
    const frontBlocks = (cabinet, x, y) => renderState.frontMotion.hasShutFronts(cabinet.id)
        && standsBefore(cabinet, x, y, frontsOf(cabinet).filter(pivot => pivot.userData.frontMotion.motion.kind !== 'slide'), 1);
    /** Whether a sliding leaf stands before that point, wherever it has slid to: on its tracks, inside the front. A gesture
     * is not refused for it (frontBlocks); what is drawn on the front (the Add pill) must not float over it. */
    const slidingCovers = (cabinet, x, y) => {
        const leaves = frontsOf(cabinet).filter(pivot => String(pivot.userData.leaf).startsWith('sliding:'));
        return leaves.length > 0 && standsBefore(cabinet, x, y, leaves, cabinet.state.d / 2);
    };
    /** The door leaf under the pointer, nearest first, with the wardrobe it hangs on and the bay it closes, or undefined. */
    function leafAt(e) {
        aim(e);
        let p = interactionState.ray.intersectObjects(renderState.pivots, true).find(h => onShow(h.object))?.object;
        while (p && p.userData.leaf === undefined) p = p.parent;
        let g = p;
        while (g && !renderState.wardrobeGroups.includes(g)) g = g.parent;
        return p && g ? { wardrobe: g.userData.wardrobe, bay: p.userData.bay ?? model.activeCabinet().chosen.bay, key: p.userData.leaf } : undefined;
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
    const from = new THREE.Vector3(), way = new THREE.Vector3();
    /** What is drawn and solid: not a selection volume, not a shadow. */
    const surface = h => onShow(h.object) && !h.object.userData.hit;
    const plain = v => ({ x: v.x, y: v.y, z: v.z });
    /** Where the pointer's neighbours are looked for (Measure): the four ways round it, at the reach of a corner and at
     * half of it, so a board's thin edge beside the finger is met too. */
    const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [.45, 0], [-.45, 0], [0, .45], [0, -.45]];
    /** Two holds this near each other on screen (px) are one to the eye: the one in front, which is the one seen, is taken. */
    const SAME = 5;
    /**
     * Measure: the point of the room under the pointer and which way its surface faces; null: no surface there. With a
     * `reach` (how near on screen a corner and an edge take the point, in pixels) it also gives the nearest corner and the
     * nearest point on an edge of the face under the pointer (measure-snap.ts); `wide` also offers those of the faces right
     * beside the pointer, so a finger on the floor by a plinth is offered the plinth's edge. A face beside the pointer
     * offers nothing that lies behind the surface under it: an edge that only looks near would give a length nobody meant.
     */
    function measureAt(e, reach = null, wide = false) {
        aim(e);
        const ray = interactionState.ray, met = () => ray.intersectObjects(resources.scene.children, true).find(h => surface(h) && h.face);
        const hit = met();
        if (!hit) return null;
        const facing = faceNormal(hit, ray.ray.direction);
        /** @type {(import('../../kit/presentation/measure-snap').EdgeSnap & { depth: number })[]} */
        const corners = [], edges = [];
        if (reach) {
            const r = getRect(), px = e.clientX - r.left, py = e.clientY - r.top, through = ray.ray.clone();
            const pixels = p => { const at = screenPoint(p); return Math.hypot(at.x - px, at.y - py); };
            const perPixel = hit.distance * Math.tan(resources.cam.fov * Math.PI / 360) * 2 / r.height, behind = hit.distance + Math.max(2, perPixel * reach.corner * 2.5);
            const offer = (h, beside = false) => {
                const found = snapToFace(h, through, pixels, reach);
                const keep = (holds, into) => {
                    for (const hold of holds) {
                        const depth = hold.point.distanceTo(through.origin);
                        if (!(beside && depth > behind)) into.push({ ...hold, depth });
                    }
                };
                keep(found.corners, corners); keep(found.edges, edges);
            };
            offer(hit);
            if (wide) for (const [dx, dy] of AROUND) {
                ray.setFromCamera(pointer.set((px + dx * reach.corner) / r.width * 2 - 1, -(py + dy * reach.corner) / r.height * 2 + 1), resources.cam);
                const beside = met();
                if (beside && (beside.object !== hit.object || beside.instanceId !== hit.instanceId || !beside.face.normal.equals(hit.face.normal))) offer(beside, true);
            }
        }
        // The nearest on screen; of those as near as makes no difference, the one in front.
        const pick = holds => {
            const least = Math.min(...holds.map(h => h.pixels)), best = holds.filter(h => h.pixels <= least + SAME).sort((a, b) => a.depth - b.depth)[0];
            return best ? { point: plain(best.point), pixels: best.pixels, edge: /** @type {[Point3, Point3]} */ ([plain(best.edge[0]), plain(best.edge[1])]) } : null;
        };
        return { point: plain(hit.point), normal: plain(facing), corner: pick(corners), edge: pick(edges) };
    }
    /** Where a point of the room is on screen (canvas pixels), and whether it is behind the eye. */
    function screenAt(point) {
        const r = getRect(), q = from.set(point.x, point.y, point.z).project(resources.cam);
        return { x: (q.x * .5 + .5) * r.width, y: (-q.y * .5 + .5) * r.height, behind: q.z > 1 };
    }
    /** Where a point of the chosen piece's front is on screen, in the pixels of the view the canvas stands in: `x` from its left
     * outer face, `y` from its floor, `inward` centimetres behind the front. */
    function frontScreen(x, y, inward = 0) {
        const { w, d } = model.activeCabinet().state, view = resources.cv.parentElement?.getBoundingClientRect() ?? getRect(), r = getRect();
        const p = screenAt(renderState.Gr.localToWorld(new THREE.Vector3(x - w / 2, y, d / 2 - inward)));
        return { x: p.x + r.left - view.left, y: p.y + r.top - view.top, behind: p.behind };
    }
    /** A line of the room on screen (canvas pixels), cut where it passes behind the eye; null: all of it is behind. */
    function screenLine(p, q) {
        const cam = resources.cam, near = -(cam.near + .01), r = getRect();
        from.set(p.x, p.y, p.z).applyMatrix4(cam.matrixWorldInverse); way.set(q.x, q.y, q.z).applyMatrix4(cam.matrixWorldInverse);
        const cutA = from.z > near, cutB = way.z > near;
        if (cutA && cutB) return null;
        if (cutA) from.lerp(way, (near - from.z) / (way.z - from.z));
        else if (cutB) way.lerp(from, (near - way.z) / (from.z - way.z));
        const shown = v => { v.applyMatrix4(cam.projectionMatrix); return { x: (v.x * .5 + .5) * r.width, y: (-v.y * .5 + .5) * r.height }; };
        return { a: shown(from), b: shown(way), cutA, cutB };
    }
    /** A picture of the view as it stands, copied into `into` (the magnifier crops it, measure-loupe.ts); gives how many of
     * its pixels make one of the screen's. The view is drawn afresh first: what it showed last is gone once it reached the
     * screen. Taken once as a drag begins: nothing in the room moves while a point is placed. */
    function viewCopy(into) {
        resources.draw?.();
        into.width = resources.cv.width; into.height = resources.cv.height;
        into.getContext('2d')?.drawImage(resources.cv, 0, 0);
        return resources.cv.width / getRect().width;
    }
    return { frontPoint, cast, hitAt, groundPoint, uprightPoint, screenPoint, surfaceAlong, pieceAt, pieceScreen, leafAt, frontBlocks, slidingCovers, measureAt, screenAt, frontScreen, screenLine, viewCopy };
}
