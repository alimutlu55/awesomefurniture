import type { PlacedPiece } from '../../../furniture/domain/placed-piece';
import { unitAxes } from '../../../basics/domain/geometry/turned';
import { pullOutReach } from '../../../furniture/domain/drawings/leaf-swing';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import type { cornerFaceWidths } from '../../../furniture/domain/boards/corner-widths';
import { type Front, piecefronts } from '../../../furniture/domain/drawings/fronts';
import { swungHere } from '../drawings/manufacturing-rules/swing';
import { nearestAhead } from '../drawings/walking-space';
import { bayExtents } from '../../../furniture/domain/strength/contents';
import { createWardrobeGeometry } from '../../../furniture/domain/geometry/wardrobe-geometry.js';
import { gapsAround, type PlacedBox } from '../../../room/domain/scene-gaps';
import type { Studio } from '../../../design/domain/studio/studio';
import { doorFit, doorThickness } from '../../../furniture/domain/wardrobe/door-fit';
import { hasTrait } from '../../../design/domain/wardrobe/fittings';
import { r1 } from '../../../room/domain/wall-place';

/**
 * The room a piece's fronts have to open in: what comes out of its face, each on its own stretch of it and at its own
 * height, and the clear floor before that stretch. One measure for every rule that asks (piece-facts.ts, read-room.ts).
 * Centimetres.
 */
type Span = readonly [number, number];
/** Something that comes out of a piece's face as it opens: a drawer or a pull-out, a door that falls open laid flat, or an
 * appliance's own door hung at its side. How a cabinet's own hinged door opens is the swing check's to say. */
export interface FrontOut { readonly what: 'drawer' | 'falls' | 'door'; readonly across: Span; readonly up: Span; readonly out: number;
  /** The floor it takes before the cabinet's face: `out` and the front itself, which stands before that face. */
  readonly needs: number }
/** The nearest thing before a stretch of a face, and how far it is: a piece or loose furniture by its box, else a wall. */
export interface Ahead { readonly has: number; readonly by: number | 'wall' }
/** Room in front of open shelves to reach in and take something out, cm. */
export const REACH = 40;
/** A front with less room than it needs, and what it has. */
export interface StoppedFront extends Ahead { readonly what: FrontOut['what']; readonly needs: number }

/** Under this two edges are one line, cm. */
const LINE = .5;
/** A front is measured this much inside its ends: what only touches them is beside it, cm. */
const INSIDE = 1;

const bodyOf = (p: PlacedPiece): PlacedBox => ({ id: p.id, x: p.x, y: p.y, z: p.z, angle: p.angle, w: p.design.w, d: p.design.d, h: p.design.h });

/** The clear floor before the stretch `across` of a piece's face, between the heights `up` off its own bottom. */
export function clearAhead(p: PlacedPiece, [from, to]: Span, [low, high]: Span, boxes: readonly PlacedBox[], studio: Studio | undefined): Ahead | null {
  const { u, v } = unitAxes(p.angle), by = (from + to) / 2 - p.design.w / 2, half = Math.max(.1, (to - from) / 2 - INSIDE);
  const body = bodyOf(p), face = { ...body, x: p.x + u.x * by, z: p.z + u.z * by, y: p.y + low, w: to - from, h: high - low };
  const wall = gapsAround(face, [], studio, ['front'])[0], front = { x: face.x + v.x * p.design.d / 2, z: face.z + v.z * p.design.d / 2 };
  let best: Ahead | null = wall ? { has: wall.distance, by: 'wall' } : null;
  for (const o of boxes) {
    const y = o.y ?? 0;
    if (o.id === p.id || y >= face.y + face.h - LINE || y + o.h <= face.y + LINE) continue;
    const { u: a, v: b } = unitAxes(o.angle);
    const shape = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([s, t]) => {
      const x = o.x + a.x * s * o.w / 2 + b.x * t * o.d / 2 - front.x, z = o.z + a.z * s * o.w / 2 + b.z * t * o.d / 2 - front.z;
      return { x: x * u.x + z * u.z, y: x * v.x + z * v.z };
    });
    // One that starts behind the face stands beside it, not before it.
    const at = nearestAhead(shape, half, -LINE);
    if (at && at.y > -LINE && (!best || at.y < best.has)) best = { has: Math.max(0, at.y), by: o.id };
  }
  return best && { ...best, has: r1(best.has) };
}

/** Everything that comes out of a piece's face. A drawer with no front of its own on the face (a chest's, one behind a door)
 * comes out of its bay. */
export function frontsOut(studioCtx: StudioContext, design: PlacedPiece['design'], faces?: ReturnType<typeof cornerFaceWidths>): FrontOut[] {
  const { fronts } = piecefronts(studioCtx, design, faces);
  const { standoff } = doorFit(studioCtx, design), proud = r1(Math.max(0, standoff + doorThickness(studioCtx, design) / 2));
  const top = (f: Front) => Number.isFinite(f.y1) ? f.y1 : design.h, open = faces?.some(s => s.covered) ? faces.filter(s => !s.covered && !s.strip) : null;
  const out = fronts.flatMap((f): FrontOut[] => {
    const what = f.opens === 'pull' ? 'drawer' : f.opens === 'down' ? 'falls' : f.opens === 'side' && !swungHere(f) ? 'door' : null;
    if (!what) return [];
    const comes = r1(what === 'drawer' ? pullOutReach(studioCtx, design, f.drawerBox !== false) : what === 'falls' ? top(f) - f.y0 : f.x1 - f.x0);
    return [{ what, across: [f.x0, f.x1], up: [f.y0, top(f)], out: comes, needs: r1(comes + proud) }];
  });
  if (!design.secs.slice(0, design.n).some(bay => bay.some(q => hasTrait(q.k, 'pullout')))) return out;
  const editing = { ...design, sel: 0, item: -1, divider: -1, space: null }, geometry = createWardrobeGeometry(studioCtx, () => editing);
  const extension = r1(pullOutReach(studioCtx, design, true));
  const inner = bayExtents(studioCtx, design).flatMap((bay, i) => (geometry.computeLayout(i) as readonly { readonly y0: number; readonly y1: number }[]).flatMap((q, j): FrontOut[] => {
    if (!hasTrait(design.secs[i]![j]!.k, 'pullout') || out.some(f => f.across[0] < bay.x1 - LINE && f.across[1] > bay.x0 + LINE && f.up[0] < q.y1 - LINE && f.up[1] > q.y0 + LINE)) return [];
    // Behind the row that turns at the corner it does not come out at all: the corner's own fault.
    if (open && !open.some(s => s.from <= bay.x0 + LINE && s.to >= bay.x1 - LINE)) return [];
    return [{ what: 'drawer', across: [bay.x0, bay.x1], up: [q.y0, q.y1], out: extension, needs: extension }];
  }));
  return [...out, ...inner];
}

const ORDER: readonly FrontOut['what'][] = ['drawer', 'falls', 'door'];
/** The front that has least of the room it needs, drawers first; null where every one opens. */
export function stoppedFront(fronts: readonly FrontOut[], ahead: (across: Span, up: Span) => Ahead | null): StoppedFront | null {
  const stopped = fronts.flatMap((f): StoppedFront[] => { const at = ahead(f.across, f.up); return at && f.needs > at.has + LINE ? [{ ...at, what: f.what, needs: f.needs }] : []; });
  return stopped.sort((a, b) => ORDER.indexOf(a.what) - ORDER.indexOf(b.what) || a.has - b.has || b.needs - a.needs)[0] ?? null;
}
