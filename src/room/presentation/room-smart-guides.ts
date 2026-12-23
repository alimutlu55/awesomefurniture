import type { Studio, StudioCeiling, StudioFixture } from '../../design/domain/studio/studio';
import { ceilingFrame } from '../domain/studio-ceiling';
import { fixturePlace } from '../domain/fixtures/fixture-place';
import type { RoomSelection } from '../../view-3d/presentation/studio-renderer';
import { movingEdges, otherFixtures, partEdges, partOnWall, pointsAround, type PartOnWall } from './room-guide-points';
import { depthTargets, type Standing } from './studio-align';
import { axisGuide, type GuideFrame, type SmartGuide } from '../../kit/presentation/smart-guides';

/** Size fields use the same scene references as dragging, without changing the requested numeric value. */
export function roomSmartGuides(room: Studio, selection: RoomSelection, field: string, standing: readonly Standing[] = []): SmartGuide[] {
    const part = selection && partOnWall(room, selection), edges = part && partEdges(room, part, standing);
    if (!part || !edges) return [];
    const { xs, ys } = edges, outwards = outwardGuides(room, part, ys, field, standing);
    if (outwards) return outwards;
    if (!xs.length || !ys.length) return [];
    const own = wallTargets(room, part), targets = [...own, ...edges.beside, ...pointsAround(room, part, standing)], frame = faceFrame(part);
    const { axis, at } = movingEdges(part, edges, field), across = axis === 'x' ? ys : xs, span = [Math.min(...across), Math.max(...across)] as const;
    const [ofWall, neighbour] = axis === 'x' ? ['Aligned with wall', 'Aligned with neighbour'] : ['Aligned with room level', 'Height aligned'];
    return targets.flatMap((p, i) => at.map((v, k) => axisGuide(`room:${axis}:${i}:${k}`, i < own.length ? ofWall : neighbour, axis, v, p[axis], span, frame)));
}

/** The wall's own points: its start on the floor, its end at the top, and its middle. For a wall being sized the top is the
 * highest of the other walls'. */
function wallTargets(room: Studio, { kind, wall, face }: PartOnWall) {
    const top = kind === 'wall' ? Math.max(0, ...room.walls.filter(w => w.id !== wall.id).map(w => w.height)) : wall.height;
    return [{ x: face.start, y: 0 }, { x: face.end, y: top }, { x: (face.start + face.end) / 2, y: top / 2 }];
}
/** Guides on the wall's room face are drawn just in front of it. */
function faceFrame({ wall, line }: PartOnWall): GuideFrame {
    return (x, y) => ({ x: line.a.x + x * line.ux + (wall.thickness / 2 + 1) * line.nx, y, z: line.a.z + x * line.uz + (wall.thickness / 2 + 1) * line.nz });
}

/** The guides of a field that changes how far the part comes out from its wall: a fixture's or a shape's depth, a wall's
 * thickness. Null for a field that moves an edge on the wall's face. */
function outwardGuides(room: Studio, part: PartOnWall, ys: readonly number[], field: string, standing: readonly Standing[]): SmartGuide[] | null {
    if (field === 'depth' && part.kind === 'fixture') return fixtureDepthGuides(room, part.fixture, part.line);
    if (field === 'depth' && part.kind === 'ceiling') return shapeDepthGuides(room, part.ceiling, ys, standing);
    if (field === 'thickness' && part.kind === 'wall') return thicknessGuides(room, part);
    return null;
}
/** A fixture's front, beside the fronts of the others on its wall. */
function fixtureDepthGuides(room: Studio, fixture: StudioFixture, line: PartOnWall['line']): SmartGuide[] {
    const front = (f: StudioFixture) => (fixturePlace(room, f)?.back ?? 0) + f.depth, own = front(fixture);
    const frame: GuideFrame = (x, y) => ({ x: line.a.x + fixture.offset * line.ux + x * line.nx, y, z: line.a.z + fixture.offset * line.uz + x * line.nz });
    return otherFixtures(room, fixture).map(o => axisGuide(`fixture:${o.id}:depth`, 'Fronts aligned', 'x', own, front(o), [0, Math.max(fixture.height, o.height)], frame));
}
/** How far a ceiling shape comes into the room, to the other shapes, the walls and the wardrobes in front of it. */
function shapeDepthGuides(room: Studio, ceiling: StudioCeiling, ys: readonly number[], standing: readonly Standing[]): SmartGuide[] {
    const fr = ceilingFrame(room, ceiling);
    if (!fr) return [];
    const frame: GuideFrame = (x, y) => ({ ...fr.at((fr.along.from + fr.along.to) / 2, x), y });
    return depthTargets(room, ceiling, standing).map((t, i) => axisGuide(`ceiling:depth:${i}`, t.label, 'x', ceiling.depth, t.v, [Math.min(...ys), Math.max(...ys)], frame));
}
/** A wall's thickness, beside the other walls'. */
function thicknessGuides(room: Studio, { wall, line }: PartOnWall): SmartGuide[] {
    const frame: GuideFrame = (x, y) => ({ x: line.a.x + x * line.nx, y, z: line.a.z + x * line.nz });
    return room.walls.filter(w => w.id !== wall.id).map(w => axisGuide(`wall:${w.id}:thickness`, 'Same wall thickness', 'x', wall.thickness, w.thickness, [0, wall.height], frame));
}
