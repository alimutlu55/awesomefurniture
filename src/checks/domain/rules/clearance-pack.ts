import { group, inTheWay, type Obstacle } from '../../../layout/domain/drawings/obstacles';
import { toldBy } from '../drawings/told-by';
import { overlapDepth } from '../../../basics/domain/drawings/overlap';
import { local, quarterArc } from '../../../basics/domain/drawings/plan-point';
import { installationKind } from '../../../design/domain/kitchen/kitchen-units';
import { type P, mm } from '../../../basics/domain/drawings/drawing';
import { REACH } from '../practice/front-room';
import { accessPairs } from '../practice/practice-rules';
import type { BuildModel, BuiltPiece } from '../../../build/domain/build-model';
import { type EngineFinding, type RulePack, showPiece } from './engine-rules';
import { hoodFindings } from './hood-over-hob';
import { roomOutline } from './room-outline';
import { called, inFront, tightWays, type Opening } from './walking-way';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * Room clearances: whether what stands loose in the room (a bed, a desk and its chair, an armchair, a toilet, a basin)
 * leaves every front of every piece free to open and open shelves free to reach, and whether the floor between two runs is
 * wide enough to walk past (walking-way.ts). A door needs the quarter circle its leaf sweeps, a drop-down door (an
 * oven's, a dishwasher's) its height laid flat, a drawer or pull-out the depth it comes out; a piece with no front that
 * moves needs REACH in front of it. A blocked front is a warning: the piece is built as designed, but it cannot be used
 * where it stands. Where a wall or another piece is in the way, it is said elsewhere: of a hinged door by the manufacturing
 * check (manufacturing-rules/swing.ts), of anything else by the planning rule `access` (practice/practice-rules.ts). A
 * hood's place over its hob is hood-over-hob.ts.
 */

/** Less overlap than this (a furnishing that grazes the corner of a sweep) is not counted, centimetres. */
const GRAZE = 2;

/** A region of the floor plan in front of a piece that must be free, and the heights it is free at (centimetres). */
interface Sweep extends Opening { readonly points: readonly P[]; readonly bottom: number; readonly top: number }

/** What each front of a built piece sweeps as it opens, and the reach open shelves need where nothing opens. */
function sweeps(p: BuiltPiece): Sweep[] {
  const { boards, opens } = p.make, { w, h, d } = p.piece.design, base = p.piece.y, out: Sweep[] = [];
  const at = (x: number, z: number) => local(p.piece, x - w / 2, z - d / 2);
  const box = (x0: number, x1: number, z0: number, z1: number) => [at(x0, z0), at(x1, z0), at(x1, z1), at(x0, z1)];
  boards.forEach((b, i) => {
    const m = opens[i];
    if (!m || (b.stock !== 'door' && b.stock !== 'front')) return;
    const bottom = base + b.y0, top = base + b.y1, plain = { bottom, top };
    if (m.kind === 'swing') {
      const [px, pz] = m.pivot, r = b.x1 - b.x0;
      out.push({ ...plain, what: 'door', out: pz + r - d, points: [at(px, pz), ...quarterArc(at, px, pz, r, m.dir)] });
    } else if (m.kind === 'slide') out.push({ ...plain, what: 'drawer', out: b.z1 + m.by - d, points: box(b.x0, b.x1, b.z1, b.z1 + m.by) });
    else if (m.kind === 'tilt' && m.edge === 'bottom') out.push({ ...plain, what: 'door', out: b.z1 + b.y1 - b.y0 - d, points: box(b.x0, b.x1, b.z1, b.z1 + (b.y1 - b.y0)), top: bottom + 2 * GRAZE });
  });
  if (!out.length && !p.piece.fixture) out.push({ what: 'shelves', out: 0, points: box(0, w, d, d + REACH), bottom: base, top: base + h });
  return out;
}

const blocks = (s: Sweep, o: Obstacle) => Math.min(s.top, o.top) - Math.max(s.bottom, o.bottom) > GRAZE && overlapDepth(s.points, o.points) > mm(GRAZE);

/** Every front something loose stands in the way of (one finding for each piece and what is in its way), then every way
 * between two runs that is too narrow to walk, but not where a front that has no room there is said already. */
export function clearanceFindings(studioCtx: StudioContext, model: BuildModel): EngineFinding[] {
  const { studio } = model.input, things = toldBy('clearance', inTheWay(studioCtx, 'front', studio, model.placed)), solids = inTheWay(studioCtx, 'person', studio, model.placed);
  const findings: EngineFinding[] = [], said = new Set(accessPairs(roomOutline(studioCtx, model))), openings = new Map<number, readonly Opening[]>();
  for (const p of model.pieces) {
    if (installationKind(p.piece.design)) continue;
    const own = sweeps(p), told = new Set<string>();
    openings.set(p.piece.id, own.filter(s => s.what !== 'shelves'));
    for (const solid of things) {
      if (told.has(solid.group)) continue;
      const hit = own.find(s => blocks(s, solid));
      if (!hit) continue;
      told.add(solid.group);
      said.add([group(p.piece), solid.group].sort().join('|'));
      const name = called(model, solid, p.piece), { away, fixes } = inFront(studioCtx, model, solids, p.piece, solid);
      findings.push({
        id: 'clearance:' + p.piece.mark + ':' + solid.of.family + ':' + solid.of.id, pack: 'clearance', severity: 'warning',
        title: hit.what === 'shelves' ? `${p.piece.mark} Shelves can't be reached: ${name} stands in front of them` : `${p.piece.mark} A ${hit.what} can't open: ${name} stands in its way`,
        why: 'A door needs the quarter circle its leaf sweeps, a drop-down door its height and a drawer the depth it comes out; '
          + `open shelves need about ${REACH} cm to reach in.${away} Move ${name} or the piece.`,
        piece: p.piece.id, mark: p.piece.mark, fixes: [...fixes, showPiece(p.piece.id)],
      });
    }
  }
  return [...findings, ...tightWays(studioCtx, model, solids, openings, said)];
}

export const clearancePack: RulePack = {
  key: 'clearance',
  label: 'Room clearances',
  evaluate: (model, studioCtx) => [...clearanceFindings(studioCtx, model), ...hoodFindings(studioCtx, model)],
};
