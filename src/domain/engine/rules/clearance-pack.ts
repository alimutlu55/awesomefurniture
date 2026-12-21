import type { Motion } from '../../make/front-motions';
import { piecePoint, pieceAxes } from '../../pieces/piece-motion';
import type { Studio } from '../../studio/studio';
import { furnishingKind } from '../../studio/furnishings/furnishing-kinds';
import { furnishingSolid, isFlat } from '../../studio/furnishings/furnishing-place';
import { fixtureKind } from '../../studio/fixtures/fixture-kinds';
import { fixturePlace } from '../../studio/fixtures/fixture-place';
import type { Obstacle } from '../../studio/studio-obstacles';
import type { BuildModel, BuiltPiece } from '../build-model';
import { type EngineFinding, type RulePack, showPiece } from './engine-rules';

/**
 * Room clearances: whether what stands in the room (a bed, a desk and its chair, an armchair, a toilet, a basin) leaves
 * every front of every piece free to open, and open shelves free to reach. A door needs the quarter circle its leaf
 * sweeps, a drop-down door (an oven's, a dishwasher's) its height laid flat, a drawer or pull-out the depth it comes out;
 * a piece with no front that moves needs REACH in front of it. A blocked front is a warning: the piece is built as
 * designed, but it cannot be used where it stands until the furnishing moves.
 */

/** Room in front of open shelves to reach in and take something out, centimetres. */
export const REACH = 40;
/** Less overlap than this (a furnishing that grazes the corner of a sweep) is not counted, centimetres. */
const GRAZE = 2;
/** Points sampled across an obstacle's footprint, along each side, to test against a door's sweep. */
const SAMPLES = 9;

interface Thing { readonly id: string; readonly name: string; readonly solid: Obstacle }

/** What stands in the room and can be in a front's way: furnishings that stand up (not a rug) and fixtures. */
function thingsIn(studio: Studio | undefined): Thing[] {
  if (!studio) return [];
  const furnishings = (studio.furnishings ?? []).filter(f => !isFlat(f))
    .map(f => ({ id: 'furnishing:' + f.id, name: (furnishingKind(f.kind)?.name ?? 'furnishing').toLowerCase(), solid: furnishingSolid(f) }));
  const fixtures = (studio.fixtures ?? []).flatMap(f => {
    const place = fixturePlace(studio, f);
    return place ? [{ id: 'fixture:' + f.id, name: (fixtureKind(f.kind)?.name ?? 'fixture').toLowerCase(), solid: place.solid }] : [];
  });
  return [...furnishings, ...fixtures];
}

/** A region in front of a piece, in its own centimetres (x from its left face, z from its back, y from the floor): a box,
 * or the quarter circle a door sweeps about its hinge at [px, pz]. */
type Sweep = { readonly what: string; readonly y0: number; readonly y1: number }
  & ({ readonly kind: 'box'; readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number }
    | { readonly kind: 'arc'; readonly px: number; readonly pz: number; readonly r: number; readonly dir: 1 | -1 });

/** What each front of a built piece sweeps as it opens, and the reach open shelves need where nothing opens. */
function sweeps(p: BuiltPiece): Sweep[] {
  const { boards, opens } = p.make, d = p.piece.design.d, base = p.piece.y;
  const out: Sweep[] = [];
  boards.forEach((b, i) => {
    const m: Motion | null | undefined = opens[i];
    if (!m || (b.stock !== 'door' && b.stock !== 'front')) return;
    const y0 = base + b.y0, y1 = base + b.y1;
    if (m.kind === 'swing') out.push({ what: 'door', kind: 'arc', px: m.pivot[0], pz: m.pivot[1], r: b.x1 - b.x0, dir: m.dir, y0, y1 });
    else if (m.kind === 'slide') out.push({ what: 'drawer', kind: 'box', x0: b.x0, x1: b.x1, z0: b.z1, z1: b.z1 + m.by, y0, y1 });
    else if (m.kind === 'tilt' && m.edge === 'bottom') out.push({ what: 'door', kind: 'box', x0: b.x0, x1: b.x1, z0: b.z1, z1: b.z1 + (b.y1 - b.y0), y0, y1: y0 + 2 * GRAZE });
  });
  if (!out.length && !p.piece.fixture) out.push({ what: 'shelves', kind: 'box', x0: 0, x1: p.piece.design.w, z0: d, z1: d + REACH, y0: base, y1: base + p.piece.design.h });
  return out;
}

/** The obstacle's footprint as points in the piece's own centimetres, and its height range. */
function footprintIn(p: BuiltPiece, o: Obstacle) {
  const { w, d } = p.piece.design, { u, f } = pieceAxes(p.piece.angle);
  const points: { x: number; z: number }[] = [];
  for (let i = 0; i < SAMPLES; i++) for (let k = 0; k < SAMPLES; k++) {
    const q = piecePoint(o, (i / (SAMPLES - 1) - .5) * (o.state.w - GRAZE), (k / (SAMPLES - 1) - .5) * (o.state.d - GRAZE));
    const dx = q.x - p.piece.x, dz = q.z - p.piece.z;
    points.push({ x: dx * u.x + dz * u.z + w / 2, z: dx * f.x + dz * f.z + d / 2 });
  }
  return { points, y0: o.y, y1: o.y + o.state.h };
}

function blocks(s: Sweep, at: ReturnType<typeof footprintIn>): boolean {
  if (Math.min(s.y1, at.y1) - Math.max(s.y0, at.y0) <= GRAZE) return false;
  return at.points.some(({ x, z }) => s.kind === 'box'
    ? x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1
    : z > s.pz && (x - s.px) * s.dir > 0 && Math.hypot(x - s.px, z - s.pz) < s.r);
}

/** Every front a furnishing or fixture stands in the way of, one finding for each piece and thing. */
export function clearanceFindings(model: BuildModel): EngineFinding[] {
  const things = thingsIn(model.input.studio);
  if (!things.length) return [];
  return model.pieces.flatMap(p => {
    const own = sweeps(p);
    return things.flatMap(t => {
      const at = footprintIn(p, t.solid), hit = own.find(s => blocks(s, at));
      if (!hit) return [];
      const title = hit.what === 'shelves' ? `${p.piece.mark} Shelves can't be reached: the ${t.name} stands in front of them`
        : `${p.piece.mark} A ${hit.what} can't open: the ${t.name} stands in its way`;
      return [{
        id: 'clearance:' + p.piece.mark + ':' + t.id, pack: 'clearance' as const, severity: 'warning' as const, title,
        why: 'A door needs the quarter circle its leaf sweeps, a drop-down door its height and a drawer the depth it comes out; '
          + `open shelves need about ${REACH} cm to reach in. Move the ${t.name} or the piece.`,
        piece: p.piece.id, mark: p.piece.mark, fixes: [showPiece(p.piece.id)],
      }];
    });
  });
}

export const clearancePack: RulePack = {
  key: 'clearance',
  label: 'Room clearances',
  evaluate: (_studioCtx, ...args) => clearanceFindings(...args),
};
