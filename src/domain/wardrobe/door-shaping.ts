import { fittingsShowFronts } from '../furniture/furniture';
/**
 * Shaping a cabinet's doors one by one: a door joined with its neighbour over a fixed shelf or a partition, separated
 * back into one door per opening, taken off, or hung on an open space. Each returns the fronts as they become (or why
 * the change cannot be made); the commands write them as one undo step.
 */
import type { EditorDesign } from './editor-design';
import { getDecor } from '../materials/decor-catalog';
import { resolveMaterials } from '../materials/configured-materials';
import { DOOR_LIMITS, autoLeafCount, doorSpaces, cabinetDoors, doorFit, doorJoinAcross, type CabinetDoor, type DoorArea, type DoorOpening } from './door-layout';
import { groupOf, neighbourOpening, type DoorSide } from './door-groups';

import { fitting, hasTrait, ownsFront } from './fittings';
import { kitchenItemFrontRects } from '../kitchen/owned-fronts';
import { coverProblem } from './door-contents';
import { MAX_LEAVES, leafKey, parseLeafKey, resolveFronts, type DesignFronts, type DoorJoin, type LeafSettings } from './front-styles';
import { HINGE_LEAST_EDGE } from './hinges';
import { interiorOf, type InteriorBay } from '../interior/interior';

import type { StudioContext } from '../catalog/studio-context';
type Design = EditorDesign;
type Leaves = Record<string, LeafSettings>;
export type DoorShapeResult = { readonly fronts: DesignFronts; readonly doors: Design['doors']; readonly key: string } | { readonly reason: string };

/** The door a key (bay.row or bay.row.leaf) names, among a cabinet's doors, open ones included. */
export function doorAt(studioCtx: StudioContext, design: Design, widths: readonly number[], key: string): CabinetDoor | undefined {
    const at = parseLeafKey(key);
    return at ? groupOf(cabinetDoors(studioCtx, design, widths), at.bay, at.row) : undefined;
}

/** The door on `side` of `door` that it can be joined with: every opening along that edge has its neighbour in the same
 * door, and that door is exactly as wide (above, below) or as tall (beside), so the two make one rectangle. */
function besideDoor(studioCtx: StudioContext, design: Design, widths: readonly number[], door: CabinetDoor, side: DoorSide): CabinetDoor | undefined {
    const openings = doorSpaces(studioCtx, design, widths), doors = cabinetDoors(studioCtx, design, widths), across = doorJoinAcross(studioCtx, design);
    const edge = door.openings.filter(o => !door.openings.includes(neighbourOpening(door.openings, o, side, across) as DoorOpening));
    const others = edge.map(o => neighbourOpening(openings, o, side, across));
    if (!others.length || others.some(o => !o)) return undefined;
    const found = others.map(o => groupOf(doors, o!.bay, o!.row));
    const other = found[0];
    if (!other || found.some(g => g !== other)) return undefined;
    const vertical = side === 'up' || side === 'down', same = (a: number, b: number) => a === b || Math.abs(a - b) < .05;
    return vertical ? same(other.x0, door.x0) && same(other.x1, door.x1) ? other : undefined
        : same(other.y0, door.y0) && same(other.y1, door.y1) ? other : undefined;
}

/** Why `door` cannot be joined on `side`, or nothing when it can. */
export function joinProblem(studioCtx: StudioContext, design: Design, widths: readonly number[], door: CabinetDoor, side: DoorSide): string | undefined {
    const other = besideDoor(studioCtx, design, widths, door, side);
    if (!other) return side === 'up' || side === 'down' ? `No door of the same width ${side === 'up' ? 'above' : 'below'} to join.`
        : `No door of the same height to the ${side} to join.`;
    return sizeProblem(studioCtx, design, [door, other]);
}

/** How tall one door over these areas is. An area reaching the top (`y1` infinite) is taken to the cabinet's height. */
const heightOver = (design: Design, areas: readonly DoorArea[]) => {
    const top = Math.max(...areas.map(a => a.y1));
    return (Number.isFinite(top) ? top : design.h) - Math.min(...areas.map(a => a.y0));
};
/** Why one door over these areas would not hang true (too tall to carry, or too wide for a pair), or nothing. */
export function sagProblem(studioCtx: StudioContext, design: Design, areas: readonly DoorArea[]): string | undefined {
    const reveal = doorFit(studioCtx, design).reveal, w = Math.max(...areas.map(a => a.x1)) - Math.min(...areas.map(a => a.x0)), h = heightOver(design, areas);
    if (h > DOOR_LIMITS.height + 1e-9) return `A door ${Math.round(h)} cm tall would sag: the most a hinged door hangs is ${DOOR_LIMITS.height} cm.`;
    if ((w - (MAX_LEAVES - 1) * reveal) / MAX_LEAVES > DOOR_LIMITS.width + 1e-9)
        return `A door ${Math.round(w)} cm wide needs more than ${MAX_LEAVES} leaves of at most ${DOOR_LIMITS.width} cm: put a partition in it.`;
    return undefined;
}
/** Why one door over these areas is too short to hang: its hinge edge has no room for two hinges (hinges.ts
 * HINGE_LEAST_EDGE), or nothing. */
export function shortProblem(design: Design, areas: readonly DoorArea[]): string | undefined {
    const h = heightOver(design, areas);
    return h < HINGE_LEAST_EDGE - 1e-9 ? `A door ${Math.round(h * 10) / 10} cm tall is too short for its two hinges: the least is ${HINGE_LEAST_EDGE} cm.` : undefined;
}
/** Why one door over these areas cannot be hung for its size, or nothing. */
export const sizeProblem = (studioCtx: StudioContext, design: Design, areas: readonly DoorArea[]): string | undefined => sagProblem(studioCtx, design, areas) ?? shortProblem(design, areas);
/** Why these spaces take no door at all, whatever is hung elsewhere: a drawer's own front closes them already
 * (door-contents.ts), or a door there would be too short for its hinges. Nothing when they take one. */
export const noDoorProblem = (studioCtx: StudioContext, design: Design, widths: readonly number[], spaces: readonly DoorOpening[], built?: readonly InteriorBay[]): string | undefined =>
    coverProblem(studioCtx, design, widths, spaces, built) ?? sizeProblem(studioCtx, design, spaces);

/** The sides `key`'s door can be joined on now. */
export const joinableSides = (studioCtx: StudioContext, design: Design, widths: readonly number[], key: string): DoorSide[] => {
    const door = doorAt(studioCtx, design, widths, key);
    return door && door.of > 0 ? (['up', 'down', 'left', 'right'] as const).filter(side => !joinProblem(studioCtx, design, widths, door, side)) : [];
};

/** The settings a door's look keeps when its openings change: hinge kind and decor, never its leaf count or joins. */
export const look = ({ hingeKind, decor }: LeafSettings): LeafSettings => ({ ...(hingeKind ? { hingeKind } : {}), ...(decor ? { decor } : {}) });
/** A door's own settings: its first opening's, with a single leaf's own (hinge side, hinge, decor) over them. */
const settingsOf = (leaves: Leaves, door: CabinetDoor): LeafSettings => {
    const own = leaves[leafKey(door.bay, door.row)] ?? {}, leaf = door.of === 1 ? leaves[leafKey(door.bay, door.row, 0)] ?? {} : {};
    return { ...own, ...leaf, ...(own.leaves === undefined ? {} : { leaves: own.leaves }) };
};
/** Drops the per-leaf settings of the doors named by these openings: their leaves are cut anew. */
const dropLeaves = (leaves: Leaves, openings: readonly DoorOpening[]) => {
    for (const o of openings) for (let n = 0; n < MAX_LEAVES; n++) delete leaves[leafKey(o.bay, o.row, n)];
};
const result = (design: Design, leaves: Leaves, key: string, extra: Partial<DesignFronts> = {}, doors = design.doors): DoorShapeResult =>
    ({ fronts: { ...design.fronts, ...extra, leaves }, doors, key });

/** `key`'s door and the one on its `side` as one door over all their openings. It keeps the chosen door's look; its
 * leaves are counted anew for its width when it had a count of its own (or spaces start open). */
export function joinDoors(studioCtx: StudioContext, design: Design, widths: readonly number[], key: string, side: DoorSide): DoorShapeResult {
    const door = doorAt(studioCtx, design, widths, key);
    if (!door || door.of === 0) return { reason: 'Choose a door to join.' };
    const problem = joinProblem(studioCtx, design, widths, door, side);
    if (problem) return { reason: problem };
    const other = besideDoor(studioCtx, design, widths, door, side)!, fronts = resolveFronts(studioCtx, design), leaves: Leaves = { ...fronts.leaves };
    const [low, high] = side === 'up' || side === 'right' ? [door, other] : [other, door], saved: DoorJoin = side === 'up' || side === 'down' ? 'up' : 'right';
    const dir: DoorSide = saved === 'up' ? 'up' : 'right', across = doorJoinAcross(studioCtx, design);
    for (const o of low.openings) {
        const n = neighbourOpening(high.openings, o, dir, across);
        if (!n) continue;
        const k = leafKey(o.bay, o.row), join = leaves[k]?.join ?? [];
        leaves[k] = { ...leaves[k], join: join.includes(saved) ? join : [...join, saved] };
    }
    const mine = settingsOf(leaves, door), counted = mine.leaves !== undefined || fronts.openByDefault;
    for (const d of [door, other]) {
        const k = leafKey(d.bay, d.row), { join } = leaves[k] ?? {};
        leaves[k] = join ? { join } : {};
    }
    dropLeaves(leaves, [door, other]);
    const lead = [door, other].sort((a, b) => a.bay - b.bay || a.row - b.row)[0]!, k = leafKey(lead.bay, lead.row);
    const width = Math.max(door.x1, other.x1) - Math.min(door.x0, other.x0);
    const count = counted ? Math.min(MAX_LEAVES, Math.max(door.of, autoLeafCount(width, doorFit(studioCtx, design).reveal))) : undefined;
    leaves[k] = { ...leaves[k], ...look(mine), ...(count === undefined ? {} : { leaves: count }), ...(door.of === 1 && mine.hinge ? { hinge: mine.hinge } : {}) };
    return result(design, leaves, leafKey(lead.bay, lead.row, 0));
}

/** `key`'s door back as one door per opening it covered, each in its look and hung with the leaves its width needs. */
export function separateDoor(studioCtx: StudioContext, design: Design, widths: readonly number[], key: string): DoorShapeResult {
    const door = doorAt(studioCtx, design, widths, key);
    if (!door || door.openings.length < 2) return { reason: 'This door covers one space only.' };
    const fronts = resolveFronts(studioCtx, design), leaves: Leaves = { ...fronts.leaves }, mine = settingsOf(leaves, door);
    const counted = mine.leaves !== undefined || fronts.openByDefault, reveal = doorFit(studioCtx, design).reveal, built = interiorOf(studioCtx, design);
    dropLeaves(leaves, [door]);
    for (const o of door.openings) {
        const k = leafKey(o.bay, o.row), { join: _join, leaves: _count, ...own } = leaves[k] ?? {};
        // A space that takes no door of its own (a drawer's front closes it, or too short to hinge) is left open.
        const open = !!noDoorProblem(studioCtx, design, widths, [o], built);
        leaves[k] = { ...own, ...look(mine), ...(open ? { leaves: 0 } : counted ? { leaves: autoLeafCount(o.x1 - o.x0, reveal) } : {}) };
    }
    return result(design, leaves, leafKey(door.bay, door.row, 0));
}

/** No door on `key`'s door's openings: each left open. When no door is left anywhere the cabinet has none. */
export function removeDoor(studioCtx: StudioContext, design: Design, widths: readonly number[], key: string): DoorShapeResult {
    const door = doorAt(studioCtx, design, widths, key);
    if (!door || door.of === 0) return { reason: 'There is no door here.' };
    const leaves: Leaves = { ...resolveFronts(studioCtx, design).leaves };
    dropLeaves(leaves, [door]);
    for (const o of door.openings) {
        const k = leafKey(o.bay, o.row), { join: _join, ...own } = leaves[k] ?? {};
        leaves[k] = { ...own, leaves: 0 };
    }
    const next = { ...design, fronts: { ...design.fronts, leaves } }, left = cabinetDoors(studioCtx, next, widths).some(d => d.of > 0);
    return result(design, leaves, leafKey(door.bay, door.row), {}, left ? design.doors : 'none');
}

/** The doors a cabinet hangs once it has any: its own, or for one without, glass when its front decor is. */
export const doorsHung = (studioCtx: StudioContext, design: Design): Design['doors'] => design.doors !== 'none' ? design.doors
    : getDecor(studioCtx, resolveMaterials(design).frontDecorId).category === 'glass_mirror' ? 'glass' : 'hinged';

/** A door on the open space `key` names (bay.row), with the leaves its width needs. A cabinet without doors gets them
 * here, glass when its front decor is, and from then on only where they are put. */
export function addDoor(studioCtx: StudioContext, design: Design, widths: readonly number[], key: string): DoorShapeResult {
    const doors = doorsHung(studioCtx, design);
    const opening = design.doors === 'none' ? doorAt(studioCtx, { ...design, doors }, widths, key) : doorAt(studioCtx, design, widths, key);
    if (!opening) return { reason: 'There is no space here for a door.' };
    if (design.doors !== 'none' && opening.of > 0) return { reason: 'This space has a door already.' };
    const problem = noDoorProblem(studioCtx, design, widths, opening.openings);
    if (problem) return { reason: problem };
    const leaves: Leaves = { ...resolveFronts(studioCtx, design).leaves }, k = leafKey(opening.bay, opening.row);
    const extra: Partial<DesignFronts> = resolveFronts(studioCtx, design).openByDefault ? {} : { openByDefault: true };
    if (design.doors === 'none') {
        // A cabinet without doors gets this one only: counts left from doors it had before are let go.
        for (const [dk, set] of Object.entries(leaves)) { const { leaves: _count, ...own } = set; leaves[dk] = own; }
    } else if (extra.openByDefault) {
        // Spaces that had doors only by default keep them: they are written down before spaces start open.
        for (const d of cabinetDoors(studioCtx, design, widths)) {
            const dk = leafKey(d.bay, d.row);
            if (leaves[dk]?.leaves === undefined) leaves[dk] = { ...leaves[dk], leaves: d.of };
        }
    }
    leaves[k] = { ...leaves[k], leaves: autoLeafCount(opening.x1 - opening.x0, doorFit(studioCtx, design).reveal) };
    return result(design, leaves, leafKey(opening.bay, opening.row, 0), extra, doors);
}

/** Why no door goes where the point (x from the piece's left face, y from the floor; centimetres) is on a kitchen unit's
 * front: a fitting there shows its own front (fittings.ts ownsFront), so it is no door space. Nothing when no such front
 * is there. Drawers in the words door-contents.ts uses for a wardrobe's drawers alone. */
export function ownedFrontProblem(studioCtx: StudioContext, design: Design, x: number, y: number): string | undefined {
    if (!fittingsShowFronts(design)) return undefined;
    const at = kitchenItemFrontRects(studioCtx, design).filter(r => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1)
        .map(r => design.secs[r.bay]?.[r.index]).find(it => it && ownsFront(it.k));
    if (!at) return undefined;
    const def = fitting(at.k)!;
    if (hasTrait(at.k, 'pullout') && !hasTrait(at.k, 'appliance')) {
        const drawers = (design.secs.flat().filter(it => hasTrait(it.k, 'pullout') && ownsFront(it.k)).length);
        return drawers > 1 ? 'Drawers alone take no door: their own fronts close the space.' : `A ${def.name.toLowerCase()} alone takes no door: its own front closes the space.`;
    }
    return `${def.name} shows its own front: no door goes over it.`;
}

/** The open spaces a door can be put on: those without one that take one (noDoorProblem). A space a drawer's own front
 * closes is not among them: it is closed, not open. */
export function openDoorSpaces(studioCtx: StudioContext, design: Design, widths: readonly number[]): CabinetDoor[] {
    const built = interiorOf(studioCtx, design);
    return cabinetDoors(studioCtx, design, widths).filter(d => (design.doors === 'none' || d.of === 0) && !noDoorProblem(studioCtx, design, widths, d.openings, built));
}

/** The fronts of a piece without doors as it gets them on every space in one go (the Hinged and Glass buttons): each
 * space hangs the leaves its width needs, as it always has, but a space that takes no door (noDoorProblem) is left
 * open and written down so. Joins the piece kept from doors it had before stay. */
export function doorsEverywhere(studioCtx: StudioContext, design: Design, widths: readonly number[]): DesignFronts {
    const { openByDefault: _open, leaves: before = {}, ...fronts } = design.fronts ?? {};
    const leaves: Leaves = Object.fromEntries(Object.entries(before).map(([k, { leaves: _count, ...own }]) => [k, own]));
    const hung = { ...design, doors: doorsHung(studioCtx, design), fronts: { ...fronts, leaves } }, built = interiorOf(studioCtx, design);
    for (const door of cabinetDoors(studioCtx, hung, widths)) {
        if (noDoorProblem(studioCtx, design, widths, door.openings, built)) leaves[leafKey(door.bay, door.row)] = { ...leaves[leafKey(door.bay, door.row)], leaves: 0 };
    }
    return { ...fronts, leaves };
}
