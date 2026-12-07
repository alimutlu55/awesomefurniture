import { Group } from 'three';
import type { Material, Object3D } from 'three';
import type { EditorState } from '../../application/projects/editor-scene';
import type { BoxBuilder } from './frame-geometry';
import { createDecorMaterial } from './cabinet-materials';
import { getDecor } from '../../domain/materials/decor-catalog';
import { resolveMaterials } from '../../domain/materials/configured-materials';
import { FRAME, frameFinish, infillRects, slidingDepth, slidingHeights, slidingLeaves, slidingOpenShift, slidingSetup, slidingSpan } from '../../domain/wardrobe/sliding-doors';

type Resources = Parameters<typeof createDecorMaterial>[0];

/** How deep a routed pull reads on a board leaf, and its size on the face, centimetres. */
const PULL = { w: 2.4, h: 24, inset: 4 } as const;

/**
 * Sliding doors in the 3D view (domain/wardrobe/sliding-doors.ts): the head track under the top and the bottom track on
 * the base across the run, and each leaf on its track: an aluminium frame in its finish round panels in their decors
 * (a mirror band, glass), or a board leaf with its pull routed in. Each leaf is a pivot that runs along x when the piece
 * is shown open (`userData.slideX`, cm, from `userData.restX`), as far as slidingOpenShift says it goes.
 */
export function renderSlidingDoors(design: EditorState, group: Object3D, box: BoxBuilder, resources: Resources, panel: Material): Object3D[] {
    const setup = slidingSetup(design), leaves = slidingLeaves(design), shift = slidingOpenShift(leaves);
    const { y0: leafBottom, y1: leafTop, floor, top } = slidingHeights(design, setup), { x0, x1 } = slidingSpan(design);
    const owned = ((group.userData.ownedMaterials ??= []) as Material[]);
    const own = new Map<string, Material>();
    // The fronts' own decor is the doors' material, as a hinged door has it; another (a glass, a mirror) its own.
    const front = resolveMaterials(design).frontDecorId;
    const decor = (id: string | undefined) => {
        if (!id || id === front) return panel;
        let m = own.get(id);
        if (!m) { m = createDecorMaterial(resources, getDecor(id)); own.set(id, m); owned.push(m); }
        return m;
    };
    const metal = resources.M(frameFinish(setup.finish).colour, { metalness: .55, roughness: .38 });
    owned.push(metal);
    const shade = resources.M('#141210', { roughness: .9 });
    owned.push(shade);
    // The tracks: as deep as the lanes they hold, from the front edge back; the gear's heights from sliding-doors.ts.
    const depth = slidingDepth(design), cx = (x0 + x1) / 2 - design.w / 2, run = x1 - x0, zTrack = design.d / 2 - depth / 2;
    // Faced in the fronts' decor and set 5 mm back from the carcass edge, as a fitted wardrobe hides its gear behind a
    // fascia: the head and bottom tracks read as part of the piece, not as metal bands across it.
    const back = .5;
    box(run, setup.system.head, depth - back, cx, top - setup.system.head / 2, zTrack - back / 2, panel, group);
    box(run, setup.system.floor, depth - back, cx, floor + setup.system.floor / 2, zTrack - back / 2, panel, group);
    const pivots: Object3D[] = [];
    leaves.forEach((leaf, k) => {
        const pivot = new Group(), w = leaf.x1 - leaf.x0, mid = (leaf.x0 + leaf.x1) / 2;
        pivot.position.set(mid - design.w / 2, 0, leaf.z - design.d / 2);
        const at = (x: number) => x - mid;
        if (leaf.build === 'aluminium') {
            // Two upright handle profiles, the top and bottom rails between them, a transom at each split.
            for (const x of [leaf.x0 + FRAME.stile / 2, leaf.x1 - FRAME.stile / 2]) box(FRAME.stile, leafTop - leafBottom, FRAME.depth, at(x), (leafBottom + leafTop) / 2, 0, metal, pivot);
            const across = w - 2 * FRAME.stile;
            box(across, FRAME.rail, FRAME.depth * .9, 0, leafBottom + FRAME.rail / 2, 0, metal, pivot);
            box(across, FRAME.rail, FRAME.depth * .9, 0, leafTop - FRAME.rail / 2, 0, metal, pivot);
            leaf.panels.slice(1).forEach(p => box(across, FRAME.transom, FRAME.depth * .8, 0, p.y0, 0, metal, pivot));
            // Each panel's infill in the opening it shows (the part in the channels is hidden by the frame).
            for (const r of infillRects(leaf)) {
                const glass = getDecor(r.decorId).category === 'glass_mirror', t = glass ? FRAME.infill.glass : FRAME.infill.board;
                const ry0 = r.y0 + FRAME.engage, ry1 = r.y1 - FRAME.engage, rx0 = r.x0 + FRAME.engage, rx1 = r.x1 - FRAME.engage;
                const face = box(rx1 - rx0, ry1 - ry0, t, at((rx0 + rx1) / 2), (ry0 + ry1) / 2, 0, decor(r.decorId), pivot);
                face.castShadow = face.receiveShadow = true;
            }
        } else {
            const face = box(w, leafTop - leafBottom, leaf.depth, 0, (leafBottom + leafTop) / 2, 0, decor(leaf.decorId), pivot);
            face.castShadow = face.receiveShadow = true;
            // The routed pull: a dark slot near the grip edge, flush with the face.
            const px = leaf.grip === 'left' ? leaf.x0 + PULL.inset : leaf.x1 - PULL.inset;
            box(PULL.w, PULL.h, .2, at(px), (leafBottom + leafTop) / 2, leaf.depth / 2 + .02, shade, pivot);
        }
        pivot.userData.sliding = leaf.index;
        pivot.userData.restX = pivot.position.x;
        pivot.userData.slideX = shift[k] ?? 0;
        if (design.open) pivot.position.x += pivot.userData.slideX;
        group.add(pivot);
        pivots.push(pivot);
    });
    return pivots;
}
