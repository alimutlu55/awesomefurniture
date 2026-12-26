import { roomHeight, wallBox, wallExtent, wallLine, type Studio, type StudioCeiling, type StudioOpening, type StudioWall } from '../../design/domain/studio/studio';
import { isWallUtility, openingNoun, wallUtilitySpec } from '../../design/domain/studio/wall-utilities';
import { plan } from '../../basics/domain/drawings/plan-point';
import { boxesOf, boxSolid, type Collidable, type Mover, type Solid } from './collidable';
import { ceilingPlanes, GROUNDED } from './ceiling-planes';
import { ceilingLowerProfile, sectionLowerProfile } from './surface-boundary';
import { ceilingFrame } from './studio-ceiling';
import type { Obstacle } from './studio-obstacles';

/**
 * The room itself as hard things: its walls, what is fitted to them, its ceiling what comes down from that, and its floor. What stands
 * in the room is a piece (layout/domain/pieces).
 */

/** A wall. No piece goes through it, not where it has a door, a window or an archway either. A front and a person pass its
 * doorways, a front as high as they are. */
export class Wall implements Collidable {
  readonly noun = 'wall';
  constructor(private readonly data: StudioWall) {}
  get key() { return { family: 'wall', id: this.data.id } as const; }

  solids(mover: Mover, studio: Studio | undefined): readonly Solid[] {
    if (!studio) return [];
    if (mover !== 'piece') return this.besideDoorways(studio, mover === 'front');
    const box = wallBox(studio, this.data);
    return box ? [boxSolid({ id: box.id, x: box.x, y: 0, z: box.z, angle: box.angle, state: { w: box.length, d: box.thickness, h: box.height } })] : [];
  }

  private besideDoorways(studio: Studio, overThem: boolean): Solid[] {
    const wall = this.data, line = wallLine(studio, wall), out: Solid[] = [];
    if (!line) return out;
    const { start, end } = wallExtent(studio, wall, line.length), half = wall.thickness / 2;
    const at = (t: number, n: number) => plan(line.a.x + line.ux * t + line.nx * n, line.a.z + line.uz * t + line.nz * n);
    const stretch = (from: number, to: number, bottom: number) => {
      if (to > from && wall.height > bottom) out.push({ points: [at(from, -half), at(to, -half), at(to, half), at(from, half)], bottom, top: wall.height,
        facing: { x: line.nx, z: line.nz }, row: wall.id, endsAtWall: true });
    };
    let from = start;
    for (const o of studio.openings.filter(o => o.wall === wall.id && isDoorway(o)).sort((a, b) => a.offset - b.offset)) {
      const left = o.offset - o.width / 2, right = o.offset + o.width / 2;
      stretch(from, Math.min(left, end), 0);
      if (overThem) stretch(Math.max(start, left), Math.min(right, end), o.sill + o.height);
      from = Math.max(from, right);
    }
    stretch(from, end, 0);
    return out;
  }
}
/** Open from the floor up. */
const isDoorway = (o: StudioOpening) => (o.kind === 'door' || o.kind === 'archway') && o.sill <= .05;

/** What is fitted to a wall's room side (wall-utilities.ts): a radiator is in the way of a front and of a person, a socket or
 * a pipe of neither. A piece is built round any of them (layout/domain/opening-cover.ts). */
export class WallUtility implements Collidable {
  constructor(private readonly data: StudioOpening) {}
  get key() { return { family: 'utility', id: this.data.id } as const; }
  get noun() { return openingNoun(this.data.kind); }

  solids(mover: Mover, studio: Studio | undefined): readonly Solid[] {
    const o = this.data, spec = wallUtilitySpec(o.kind), wall = studio?.walls.find(w => w.id === o.wall), line = wall && wallLine(studio!, wall);
    if (mover === 'piece' || !spec?.standsOut || !line) return [];
    const from = wall.thickness / 2, to = from + spec.depth, left = o.offset - o.width / 2, right = o.offset + o.width / 2;
    const at = (t: number, n: number) => plan(line.a.x + line.ux * t + line.nx * n, line.a.z + line.uz * t + line.nz * n);
    return [{ points: [at(left, from), at(right, from), at(right, to), at(left, to)], bottom: o.sill, top: o.sill + o.height, facing: { x: line.nx, z: line.nz }, endsAtWall: true }];
  }
}

/** Under and over everything, a piece that stands past the walls too. Millimetres. */
const EVERYWHERE = [{ x: -1e6, y: -1e6 }, { x: 1e6, y: -1e6 }, { x: 1e6, y: 1e6 }, { x: -1e6, y: 1e6 }];
/** The floor, under everything. A person walks on it. */
class RoomFloor implements Collidable {
  readonly key = { family: 'floor', id: 'room' } as const;
  readonly noun = 'floor';
  solids(mover: Mover): readonly Solid[] { return mover === 'person' ? [] : [{ points: EVERYWHERE, bottom: -Infinity, top: 0 }]; }
}

/** The room's own flat ceiling, over everything. */
class RoomCeiling implements Collidable {
  readonly key = { family: 'ceiling', id: 'room' } as const;
  readonly noun = 'ceiling';
  solids(mover: Mover, studio: Studio | undefined): readonly Solid[] {
    return mover === 'person' || !studio ? [] : [{ points: EVERYWHERE, bottom: roomHeight(studio), top: Infinity }];
  }
}

/** What comes down from the ceiling: a slope, a staircase, a landing, a beam, a boxing, a pillar down to the floor. */
export class CeilingShape implements Collidable {
  constructor(private readonly data: StudioCeiling) {}
  get key() { return { family: 'ceiling', id: this.data.id } as const; }
  get noun() { return [ceilingLowerProfile(this.data), sectionLowerProfile(this.data)].every(side => !side || standsUp(side)) ? 'pillar or boxing' : 'ceiling'; }

  solids(mover: Mover, studio: Studio | undefined): readonly Solid[] {
    // Nobody walks by what is over the room, down to the floor or not: only a front and a piece meet it.
    if (!studio || mover === 'person') return [];
    const under = ceilingPlanes(studio, this.data).map(({ footprint, heights, top }): Solid => {
      const bottom = Math.min(...heights);
      return { points: footprint.map(p => ({ x: p.x * 10, y: -p.z * 10 })), bottom, top, ...(Math.max(...heights) - bottom > 1e-6 ? { bottoms: heights } : {}) };
    });
    return mover === 'piece' ? [...under, ...this.onTheFloor(studio).map(box => boxSolid(box))] : under;
  }

  /** Its underside where that touches the floor, as boxes: along its wall and as deep as the shape reaches. */
  private onTheFloor(studio: Studio): Obstacle[] {
    const c = this.data, frame = ceilingFrame(studio, c), profile = ceilingLowerProfile(c), section = sectionLowerProfile(c);
    if (!frame) return [];
    const top = Math.max(...profile.map(p => p.y), ...(c.outline ?? []).map(p => p.y));
    /** Stretches of an underside that stand on the floor. */
    const grounded = (list: readonly { t: number; y: number }[]) => list.slice(0, -1).flatMap((a, k) => {
      const b = list[k + 1]!;
      return b.t - a.t < 1e-6 || Math.max(a.y, b.y) > GROUNDED ? [] : [{ from: a.t, to: b.t, k }];
    });
    const run = grounded(profile), cross = section ? grounded(section) : [{ ...(c.run === 'along' ? frame.across : frame.along), k: 0 }];
    // On the floor where both sides are: a box for each pair of stretches.
    return run.flatMap(r => cross.map(x => {
      const span = c.run === 'along' ? { s0: r.from, s1: r.to, d0: x.from, d1: x.to } : { s0: x.from, s1: x.to, d0: r.from, d1: r.to };
      const centre = frame.at((span.s0 + span.s1) / 2, (span.d0 + span.d1) / 2);
      return { id: `shape:${c.id}:${r.k}:${x.k}`, x: centre.x, y: 0, z: centre.z, angle: frame.line.angle,
        state: { w: span.s1 - span.s0, d: span.d1 - span.d0, h: top } };
    }));
  }
}

/** Whether an underside goes from its highest straight down to the floor: no ceiling to who stands before it. */
function standsUp(underside: readonly { readonly y: number }[]): boolean {
  const heights = underside.map(p => p.y), top = Math.max(...heights);
  return heights.some(y => y <= GROUNDED) && heights.every(y => y <= GROUNDED || y > top - .01);
}

/** What each part of the room itself is as hard things. The one place that knows where they are kept, with the pieces'
 * (layout/domain/pieces/room-things.ts): together they answer for every part a room has. */
export const FABRIC = {
  walls: studio => studio.walls.map(wall => new Wall(wall)),
  // Its outline: the floor within.
  corners: () => [new RoomFloor()],
  // A door, a window and an archway are their wall's own.
  openings: studio => studio.openings.flatMap(o => isWallUtility(o.kind) ? [new WallUtility(o)] : []),
  ceilings: studio => [new RoomCeiling(), ...(studio.ceilings ?? []).map(ceiling => new CeilingShape(ceiling))],
  // A thin strip along the foot of the walls, cut round what stands there: it is in nothing's way.
  skirting: () => [],
} as const satisfies { readonly [K in keyof Studio]?: (studio: Studio) => readonly Collidable[] };

/** Everything hard that the room itself is made of. */
export const roomFabric = (studio: Studio | undefined): Collidable[] => studio ? Object.values<(studio: Studio) => readonly Collidable[]>(FABRIC).flatMap(parts => parts(studio)) : [];
/** Every wall as the box a piece is kept out of, and every part of a shape that stands on the floor. */
export const wallObstacles = (studio: Studio): Obstacle[] => boxesOf(FABRIC.walls(studio), studio);
export const groundedShapes = (studio: Studio): Obstacle[] => boxesOf(FABRIC.ceilings(studio), studio);
