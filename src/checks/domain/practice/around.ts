import type { DrawingInput } from '../../../furniture/domain/placed-piece';
import { unitAxes } from '../../../basics/domain/geometry/turned';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { placedOnce } from '../../../layout/domain/room-pieces';
import { pieceKind } from '../../../furniture/domain/piece-kind';
import { footprintsOverlap, gapsAround, type GapSide, type PlacedBox } from '../../../room/domain/scene-gaps';
import { type Studio, wallFace, wallLine } from '../../../design/domain/studio/studio';
import { reachedBox } from './read-room';
import { roomSolids } from './room-solids';
import { r1 } from '../../../room/domain/wall-place';

/**
 * What is round one thing of a room, told where the thing itself is told: beside it, in front of it, over and under it,
 * and the doors and windows it stands before. The same for a piece of furniture, a fixture, loose furniture and a door or
 * window: each is a box in the room, and its neighbours are the boxes and walls next to it.
 */
type Ref = Readonly<Partial<Record<'piece' | 'fixture' | 'furnishing' | 'opening', number>>>;
/** The nearest thing on one side, by the number an action names it with, and how far off it is (cm). */
export type Neighbour = Ref & { readonly what: string; readonly away: number };
/** One over, under, behind or before it: `across` is the stretch of it that one takes, from its left side. */
export type Over = Neighbour & { readonly across: readonly [number, number] };
export interface Around {
  readonly left: Neighbour | null; readonly right: Neighbour | null; readonly back: Neighbour | null; readonly front: Neighbour | null;
  readonly above: readonly Over[]; readonly under: readonly Over[];
  /** Doors and windows a piece stands before; what stands before a door or window. */
  readonly behind?: readonly Omit<Over, 'away'>[]; readonly before?: readonly Omit<Over, 'away'>[];
}
interface Thing { readonly ref: Ref; readonly what: string; readonly box: PlacedBox; /** The part that opens into the room, past a corner. */ readonly opens?: PlacedBox | null }

const TOUCH = .5;
/** A door or window as a box: this deep from the wall's face, enough to be before whatever stands there, a sink let into the
 * middle of its worktop too. */
const PANE = 10;
const top = (b: PlacedBox) => (b.y ?? 0) + b.h;

function thingsOf(studioCtx: StudioContext, { pieces, studio }: DrawingInput): Thing[] {
  const all = placedOnce(studioCtx, { pieces, ...(studio ? { studio } : {}) }), number = new Map(pieces.map((p, i) => [p.id, i + 1])), things: Thing[] = [];
  let id = -1;
  for (const p of all) {
    if (p.attachedTo !== undefined) continue;
    const box = { id: p.id, x: p.x, y: p.y, z: p.z, angle: p.angle, w: p.design.w, d: p.design.d, h: p.design.h };
    things.push({ ref: { piece: number.get(p.id) ?? 0 }, what: p.fixture ?? pieceKind(p.design), box, opens: p.fixture ? null : reachedBox(studioCtx, p, all) });
  }
  for (const { ref, what, ...box } of studio ? roomSolids(studioCtx, studio) : []) things.push({ ref, what, box: { id: id--, ...box } });
  for (const o of studio?.openings ?? []) {
    const w = studio!.walls.find(q => q.id === o.wall), line = w && wallLine(studio!, w);
    if (!w || !line || !wallFace(studio!, w)) continue;
    const pane = (depth: number): PlacedBox => {
      const off = w.thickness / 2 + depth / 2;
      return { id, x: line.a.x + line.ux * o.offset + line.nx * off, z: line.a.z + line.uz * o.offset + line.nz * off, y: o.sill, angle: line.angle, w: o.width, d: depth, h: o.height };
    };
    // What is in front of it is measured from the wall itself.
    things.push({ ref: { opening: Number(o.id.slice(1)) || 0 }, what: o.kind, box: pane(PANE), opens: pane(.1) });
    id--;
  }
  return things;
}

/** The stretch of `box` another takes, seen from its front, from its left side. */
function acrossOf(box: PlacedBox, other: PlacedBox): readonly [number, number] {
  const { u } = unitAxes(box.angle), o = unitAxes(other.angle), mid = (other.x - box.x) * u.x + (other.z - box.z) * u.z + box.w / 2;
  const half = Math.abs(o.u.x * u.x + o.u.z * u.z) * other.w / 2 + Math.abs(o.v.x * u.x + o.v.z * u.z) * other.d / 2;
  return [r1(Math.max(0, mid - half)), r1(Math.min(box.w, mid + half))];
}

function around(thing: Thing, things: readonly Thing[], studio: Studio | undefined): Around {
  const { box } = thing, pane = thing.ref.opening !== undefined, solid = things.filter(t => t !== thing && t.ref.opening === undefined), boxes = solid.map(t => t.box);
  const beside = (side: GapSide, from: PlacedBox | null): Neighbour | null => {
    const gap = from && gapsAround(from, boxes, studio, [side])[0], other = gap?.other === undefined ? undefined : solid.find(t => t.box.id === gap.other);
    return gap ? { ...(other?.ref ?? {}), what: other?.what ?? (gap.target === 'wall-end' ? 'end of the wall' : gap.target), away: r1(gap.distance) } : null;
  };
  const near = things.filter(t => t !== thing && footprintsOverlap(box, t.box)).map(t => ({ ...t, across: acrossOf(box, t.box) }));
  const said = (t: (typeof near)[number], away: number): Over => ({ ...t.ref, what: t.what, away: r1(Math.max(0, away)), across: t.across });
  const above = near.filter(t => (t.box.y ?? 0) >= top(box) - TOUCH).sort((a, b) => (a.box.y ?? 0) - (b.box.y ?? 0)).map(t => said(t, (t.box.y ?? 0) - top(box)));
  const under = near.filter(t => top(t.box) <= (box.y ?? 0) + TOUCH).sort((a, b) => top(b.box) - top(a.box)).map(t => said(t, (box.y ?? 0) - top(t.box)));
  const level = near.filter(t => (t.box.y ?? 0) < top(box) - TOUCH && top(t.box) > (box.y ?? 0) + TOUCH && (t.ref.opening !== undefined) !== pane).map(({ ref, what, across }) => ({ ...ref, what, across }));
  return {
    left: beside('left', box), right: beside('right', box), back: pane ? null : beside('back', box), front: beside('front', thing.opens === undefined ? box : thing.opens), above, under,
    ...(level.length ? { [pane ? 'before' : 'behind']: level } : {}),
  };
}

/** What is round each thing of a room, asked by the number an action names it with. */
export function surroundings(studioCtx: StudioContext, input: DrawingInput): (ref: Ref) => Around | null {
  const things = thingsOf(studioCtx, input);
  return ref => {
    const thing = things.find(t => (Object.keys(ref) as (keyof Ref)[]).every(part => t.ref[part] === ref[part]));
    return thing ? around(thing, things, input.studio) : null;
  };
}
