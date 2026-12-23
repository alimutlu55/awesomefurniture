/**
 * What a door closes. Every opening of a piece is closed once: by a door, or by the fronts of the drawers that fill it.
 * A door is hung on a compartment, where something needs closing: room to reach into (shelves, a rail, a basket, free
 * room worth using). Drawers in such a compartment stand behind its door (inner drawers). A space that holds drawers
 * alone, one or several, is closed by their own fronts already, so a door there would be a second front on one opening:
 * none is offered, laid out or drawn over it (door-shaping.ts, door-plans.ts), and one a design already has is a finding
 * (manufacturing-rules/door-cover.ts). Which drawers stand behind a door is read here too, drawer by drawer
 * (`frontsBehindDoors`), never for the piece as a whole. Read from the piece as built (interior.ts), never from the
 * saved stack.
 */
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { interiorFloorOf, wardrobePanelThickness, wardrobeShelfThickness } from './carcass';
import { cabinetDoors } from './door-layout';
import { type DoorArea } from './door-leaf';
import { FITTINGS, fitting, hasTrait } from '../../../design/domain/wardrobe/fittings';
import { fittingMinHeightOf } from './fitting-size-values';
import { purposeDef } from '../../../design/domain/wardrobe/purposes';
import { leafKey } from './front-styles';
import { slides } from './sliding-doors';
import { openFloorsOf } from './open-floor';
import type { StorageLoad } from '../../../design/domain/wardrobe/storage-load';
import { interiorOf, type InteriorBay, type Rect } from '../interior/interior';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
type Design = EditorDesign;
/** A door opening, or one of the openings a door covers: its bay and its bounds on the front (door-layout.ts). */
type Space = DoorArea & { readonly bay: number };

export interface DoorContents {
    /** The fittings in it that close their own part of the front (a drawer's front): [bay, index in the bay], each once. */
    readonly ownFronts: readonly (readonly [number, number])[];
    /** The fittings in it with a body and no front of their own (a rail, a basket, a trouser pull-out). */
    readonly others: number;
    /** The fittings in it that come out past the door: a drawer, a basket, a trouser rack, a shoe tray. */
    readonly pullouts: readonly (readonly [number, number])[];
    /** Whether it has room to reach into: a space put to a use, or free room a use would fit in. */
    readonly room: boolean;
}

const holds = (load: StorageLoad | undefined) => !!load && ('kgPerMetre' in load ? load.kgPerMetre > 0 : load.kgPerM2 > 0);
/** Whether a use of a room keeps things there (folded clothes, boxes, shoes): every opening kind but free space. */
const keepsThings = (kind: string) => hasTrait(kind, 'opening') && holds(purposeDef(fitting(kind)?.purpose)?.load);
/** The least clear height that is room worth a door: the lowest height set for the piece among the uses that keep
 * things, less the board such a use brings. Free room lower than this is a gap, not a compartment. Centimetres. */
export const leastRoom = (studioCtx: StudioContext, design: Design): number =>
    Math.min(...FITTINGS.filter(f => keepsThings(f.key)).map(f => fittingMinHeightOf(design, f.key))) - wardrobeShelfThickness(studioCtx, design);

/** What the spaces of one door hold, from the piece as built. `built` may be passed when several doors are read. */
export function doorContents(studioCtx: StudioContext, design: Design, widths: readonly number[], spaces: readonly Space[], built: readonly InteriorBay[] = interiorOf(studioCtx, design)): DoorContents {
    const stock = wardrobePanelThickness(studioCtx, design), least = leastRoom(studioCtx, design), ownFronts: [number, number][] = [], pullouts: [number, number][] = [];
    let others = 0, room = false;
    for (const bay of new Set(spaces.map(s => s.bay))) {
        const inside = built[bay];
        if (!inside) continue;
        // A bay's inside is measured from its left inside face; a door's bounds from the piece's left outer face.
        const left = widths.slice(0, bay).reduce((x, w) => x + w + stock, stock), mine = spaces.filter(s => s.bay === bay);
        const within = (q: Rect) => { const x = left + (q.x0 + q.x1) / 2, y = (q.y0 + q.y1) / 2; return mine.some(s => x > s.x0 && x < s.x1 && y > s.y0 && y < s.y1); };
        for (const p of inside.products) {
            if (!within(p)) continue;
            if (hasTrait(p.kind, 'pullout')) pullouts.push([bay, p.item]);
            if (fitting(p.kind)?.innerFront) ownFronts.push([bay, p.item]); else others++;
        }
        room ||= inside.openings.some(q => within(q) && (q.uses.some(u => keepsThings(u.kind)) || q.hMin >= least - .01));
    }
    return { ownFronts, others, pullouts, room };
}

/** Whether these spaces are closed already: drawers alone, by their own fronts, and nothing else to close. */
export const closedByOwnFront = (contents: DoorContents) => contents.ownFronts.length > 0 && contents.others === 0 && !contents.room;

/** Why no door goes over these spaces for what they hold, or nothing when one does. */
export function coverProblem(studioCtx: StudioContext, design: Design, widths: readonly number[], spaces: readonly Space[], built?: readonly InteriorBay[]): string | undefined {
    const open = openFloorsOf(design), foot = interiorFloorOf(studioCtx, design) + .05;
    if (open.size && spaces.some(s => open.has(s.bay) && s.y0 < foot)) return 'A section open to the floor takes no door: there is no floor board to close on.';
    const contents = doorContents(studioCtx, design, widths, spaces, built), [at, more] = contents.ownFronts;
    if (!closedByOwnFront(contents) || !at) return undefined;
    const name = (fitting(design.secs[at[0]]?.[at[1]]?.k)?.name ?? 'Drawer').toLowerCase();
    return more ? 'Drawers alone take no door: their own fronts close the space.' : `A ${name} alone takes no door: its own front closes the space.`;
}

/** Why a front over these spaces has to open: something behind it comes out, which nothing but an open door lets by.
 * Nothing when a panel that stays shut would do. */
export function stayShutProblem(studioCtx: StudioContext, design: Design, widths: readonly number[], spaces: readonly Space[]): string | undefined {
    const [at] = doorContents(studioCtx, design, widths, spaces).pullouts, name = at && fitting(design.secs[at[0]]?.[at[1]]?.k)?.name.toLowerCase();
    return name && `the ${name} behind it could not come out`;
}

/**
 * The fittings with a front of their own (drawers) that stand behind a door, each as `bay.index` with the door over it
 * (`bay.row`): those a hung door covers, or all of them behind sliding doors, which run across the whole front (no one door). A drawer in a space with no door is on
 * show, whatever doors the rest of the piece has: it keeps its handle and its style. A kitchen unit's own fronts never
 * stand behind its doors: its door spaces leave them out (door-layout.ts doorSpaces).
 */
export function frontsBehindDoors(studioCtx: StudioContext, design: Design, widths: readonly number[], built?: readonly InteriorBay[]): ReadonlyMap<string, string | undefined> {
    const behind = new Map<string, string | undefined>();
    if (design.doors === 'none') return behind;
    if (slides(design)) {
        design.secs.forEach((items, bay) => items.forEach((item, index) => { if (fitting(item.k)?.innerFront) behind.set(bay + '.' + index, undefined); }));
        return behind;
    }
    const doors = cabinetDoors(studioCtx, design, widths).filter(door => door.of > 0);
    if (!doors.length) return behind;
    const inside = built ?? interiorOf(studioCtx, design);
    for (const door of doors) for (const [bay, index] of doorContents(studioCtx, design, widths, door.openings, inside).ownFronts) behind.set(bay + '.' + index, leafKey(door.bay, door.row));
    return behind;
}
