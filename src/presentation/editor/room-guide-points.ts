import type { Studio, StudioCeiling, StudioFixture, StudioOpening, StudioWall } from '../../domain/studio/studio';
import { wallFace, wallLine } from '../../domain/studio/studio';
import { surfaceProfile } from '../../domain/studio/surface-profile';
import { fixturePlace } from '../../domain/studio/fixtures/fixture-place';
import { outerEdgeHeight } from '../../domain/studio/ceiling-edge';
import type { RoomSelection } from '../viewport/studio-renderer';
import { heightTargets, neighbourPoints, type Standing } from './studio-align';

/** What the guides of a room's size field are measured between (room-smart-guides.ts): the edges of the chosen part on its
 * wall, which of them the field moves, and the points round it they can line up with. A point is `x` along the wall from
 * its corner `a` and `y` up from the floor, in centimetres. */

interface WallPoint { readonly x: number; readonly y: number }
/** The part of the room a person chose, with the wall it is on. */
export type PartOnWall = {
    readonly wall: StudioWall;
    readonly line: NonNullable<ReturnType<typeof wallLine>>;
    readonly face: NonNullable<ReturnType<typeof wallFace>>;
} & ({ readonly kind: 'wall' } | { readonly kind: 'opening'; readonly opening: StudioOpening }
    | { readonly kind: 'fixture'; readonly fixture: StudioFixture } | { readonly kind: 'ceiling'; readonly ceiling: StudioCeiling });
/** A part's edges: where they are along its wall (`xs`) and up it (`ys`); and `beside`, the neighbours it lines up with first
 * (`pointsAround` gives the rest). */
interface PartEdges { readonly xs: readonly number[]; readonly ys: readonly number[]; readonly beside: readonly WallPoint[] }

/** What was chosen, before its wall is looked up. Null for what is on no wall, or is gone. */
function chosen(room: Studio, { kind, id }: NonNullable<RoomSelection>) {
    if (kind === 'wall') return { part: { kind }, on: id };
    if (kind === 'opening') {
        const opening = room.openings.find(o => o.id === id);
        return opening ? { part: { kind, opening }, on: opening.wall } : null;
    }
    if (kind === 'fixture') {
        const fixture = room.fixtures?.find(o => o.id === id);
        return fixture ? { part: { kind, fixture }, on: fixture.wall } : null;
    }
    const ceiling = kind === 'ceiling' ? room.ceilings?.find(o => o.id === id) : undefined;
    return ceiling ? { part: { kind: 'ceiling' as const, ceiling }, on: ceiling.wall } : null;
}
/** The chosen part on its wall, or null when it, its wall or a corner of the wall is gone. */
export function partOnWall(room: Studio, selection: NonNullable<RoomSelection>): PartOnWall | null {
    const found = chosen(room, selection), wall = found && room.walls.find(w => w.id === found.on);
    const line = wall && wallLine(room, wall), face = wall && wallFace(room, wall);
    return found && wall && line && face ? { ...found.part, wall, line, face } : null;
}

/** An opening's sides and middle, its bottom and top; beside it, the other openings on its wall. */
function openingEdges(room: Studio, opening: StudioOpening): PartEdges {
    return { xs: [opening.offset - opening.width / 2, opening.offset, opening.offset + opening.width / 2], ys: [opening.sill, opening.sill + opening.height],
        beside: room.openings.filter(o => o.wall === opening.wall && o.id !== opening.id).flatMap(o => [{ x: o.offset - o.width / 2, y: o.sill },
            { x: o.offset, y: o.sill + o.height }, { x: o.offset + o.width / 2, y: o.sill + o.height }]) };
}
/** A fixture's sides and middle, the bottom and top of its body; beside it, the other fixtures and the openings on its wall. */
function fixtureEdges(room: Studio, fixture: StudioFixture): PartEdges | null {
    const place = fixturePlace(room, fixture);
    if (!place) return null;
    const others = otherFixtures(room, fixture).flatMap(o => {
        const extent = fixturePlace(room, o)?.extent, top = extent?.top ?? o.height;
        return [{ x: o.offset - o.width / 2, y: top }, { x: o.offset, y: extent?.bottom ?? 0 }, { x: o.offset + o.width / 2, y: top }];
    });
    const openings = room.openings.filter(o => o.wall === fixture.wall).flatMap(o => [{ x: o.offset, y: o.sill }, { x: o.offset, y: o.sill + o.height }]);
    return { xs: [fixture.offset - fixture.width / 2, fixture.offset, fixture.offset + fixture.width / 2], ys: [place.extent.bottom, place.extent.top], beside: [...others, ...openings] };
}
/** The other fixtures on a fixture's wall. */
export const otherFixtures = (room: Studio, fixture: StudioFixture): readonly StudioFixture[] =>
    (room.fixtures ?? []).filter(o => o.wall === fixture.wall && o.id !== fixture.id);

/** The corners of a wall's or a ceiling shape's outline, seen from the room; beside it, what its shape editor lines up with. */
function surfaceEdges(room: Studio, ref: { readonly kind: 'wall' | 'ceiling'; readonly id: string }, standing: readonly Standing[]): PartEdges | null {
    const profile = surfaceProfile(room, ref, 'front');
    return profile && { xs: profile.points.map(p => p.x), ys: profile.points.map(p => p.y), beside: neighbourPoints(room, profile, standing) };
}
/** The chosen part's edges, by what it is. */
export function partEdges(room: Studio, part: PartOnWall, standing: readonly Standing[]): PartEdges | null {
    if (part.kind === 'opening') return openingEdges(room, part.opening);
    if (part.kind === 'fixture') return fixtureEdges(room, part.fixture);
    return surfaceEdges(room, part.kind === 'ceiling' ? { kind: 'ceiling', id: part.ceiling.id } : { kind: 'wall', id: part.wall.id }, standing);
}

/** What else the part can line up with. An opening or a fixture: everything on and against its wall, but the opening itself.
 * A ceiling shape: the heights on the model it can match. A wall: the lengths and heights of the other walls. */
export function pointsAround(room: Studio, part: PartOnWall, standing: readonly Standing[]): readonly WallPoint[] {
    const { wall, face } = part;
    if (part.kind === 'ceiling') return heightTargets(room, part.ceiling, standing).map(t => ({ x: (face.start + face.end) / 2, y: t.v }));
    if (part.kind === 'wall') return room.walls.filter(w => w.id !== wall.id).map(w => ({ x: face.start + (wallFace(room, w)?.length ?? 0), y: w.height }));
    // An opening cannot line up with itself.
    const others = part.kind === 'opening' ? { ...room, openings: room.openings.filter(o => o.id !== part.opening.id) } : room;
    const profile = surfaceProfile(others, { kind: 'wall', id: wall.id }, 'front');
    return profile ? neighbourPoints(others, profile, standing) : [];
}

const ALONG_THE_WALL: readonly string[] = ['width', 'left', 'right', 'length', 'offset'];
/** The edges a field moves: along the wall (`x`) or up it (`y`), and where they are. An edge that stays where it is must not
 * win over the one being adjusted. */
export function movingEdges(part: PartOnWall, { xs, ys }: PartEdges, field: string): { readonly axis: 'x' | 'y'; readonly at: readonly number[] } {
    if (!ALONG_THE_WALL.includes(field)) return { axis: 'y', at: movingHeights(part, ys, field) };
    const left = Math.min(...xs), right = Math.max(...xs);
    return { axis: 'x', at: field === 'length' ? [right] : [left, (left + right) / 2, right] };
}
/** The heights a field moves: a part's top, its bottom, one corner of its outline or a shape's outer edge; every height it
 * has for any other field. */
function movingHeights(part: PartOnWall, ys: readonly number[], field: string): readonly number[] {
    const bottom = Math.min(...ys), top = Math.max(...ys), corner = Number(field.slice(1));
    if (field === 'height' && part.kind === 'wall') return [part.wall.height];
    if (field === 'height' && part.kind === 'opening') return [part.opening.sill + part.opening.height];
    if (field === 'height' && part.kind === 'fixture') return [top];
    if (field === 'outer' && part.kind === 'ceiling') return [outerEdgeHeight(part.ceiling)];
    if (/^p\d+$/.test(field) && part.kind === 'ceiling') return [part.ceiling.profile[corner]?.y ?? top];
    if (/^b\d+$/.test(field)) return [ys[corner] ?? top];
    if (field === 'sill') return [bottom];
    if (field === 'top') return [top];
    return ys;
}
