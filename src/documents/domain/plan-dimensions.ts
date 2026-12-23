import type { PlacedPiece } from '../../furniture/domain/placed-piece';
import { unitAxes } from '../../basics/domain/geometry/turned';
import { plan } from '../../basics/domain/drawings/plan-point';
import { planLevelRows } from './plan-levels';
import { isWallUtility } from '../../design/domain/studio/wall-utilities';
import type { Studio } from '../../design/domain/studio/studio';
import { cornerDegree } from '../../design/domain/studio/studio';
import { type Dimensions, type Item, mm, stops } from '../../basics/domain/drawings/drawing';
import { wallGeometry } from '../../layout/domain/room-pieces';
import { cornerFaceWidths, installationWidthStops } from '../../furniture/domain/boards/corner-widths';
import { kitchenUnit, installationKind } from '../../design/domain/kitchen/kitchen-units';
import { worktopOverhangOf } from '../../furniture/domain/kitchen/worktop-values';
import { cornerChainLabels } from './corner-setout';

import { overallSize } from '../../furniture/domain/drawings/overall-size';
import type { StudioContext } from '../../catalogue/domain/studio-context';
/** A kitchen cabinet (not an installation strip or panel) that carries the worktop. */
const worktopPiece = (p: PlacedPiece) => p.design.product === 'kitchen' && !installationKind(p.design) && kitchenUnit(p.design.unit).worktop;

/** All stops use one finished-wall datum and are rounded once, after projection. The front-side chain is
 * independent of the upper-unit chain outside the wall. Real fillers, panels and empty gaps retain their ticks. */
export function planDimensions(studioCtx: StudioContext, studio: Studio, visible: readonly PlacedPiece[], context: readonly PlacedPiece[], overview: boolean, upper: boolean): Item[] {
  const out: Item[] = [];
  for (const wall of studio.walls) {
    const g = wallGeometry(studio, wall);
    if (!g) continue;
    const { line: l, face } = g, mine = visible.filter(p => p.wall === wall.id);
    const floor = upper ? [] : mine.filter(p => !p.raised && !p.fixture);
    const split = (p: PlacedPiece) => installationWidthStops(studioCtx, p, context).map(s => p.lo + s);
    const chain = (values: readonly number[], row: number, depth = 0, side: 1 | -1 = 1, from = face.start, to = face.end, quiet?: number[]): Dimensions => {
      const clamped = values.map(t => Math.max(from, Math.min(to, t)));
      return {
        kind: 'dims', origin: plan(face.from.x + l.nx * depth, face.from.z + l.nz * depth),
        dir: { x: l.ux, y: -l.uz }, side, clear: side === 1 ? mm(wall.thickness) : 0, row,
        stops: stops([mm(from - face.start), mm(to - face.start), ...clamped.map(t => mm(t - face.start))]),
        ...(quiet?.length ? { quiet } : {}),
      };
    };
    if (floor.length) {
      const deepest = Math.max(...floor.map(p => p.off + overallSize(studioCtx, p.design).d));
      const left = Math.min(...floor.flatMap(split)), right = Math.max(...floor.flatMap(split));
      // Project actual neighbouring footprints: start the front chain at a corner return face rather than cutting through the perpendicular cabinet.
      const returns = context.filter(p => p.wall !== wall.id && !p.raised && !p.fixture).flatMap(p => {
        const { u, v } = unitAxes(p.angle);
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({
          x: p.x + u.x * a! * p.design.w / 2 + v.x * b! * p.design.d / 2,
          z: p.z + u.z * a! * p.design.w / 2 + v.z * b! * p.design.d / 2 }));
        const normal = corners.map(q => (q.x - face.from.x) * l.nx + (q.z - face.from.z) * l.nz);
        const along = corners.map(q => face.start + (q.x - face.from.x) * l.ux + (q.z - face.from.z) * l.uz);
        return Math.min(...normal) < .05 && Math.max(...normal) >= 0 && Math.max(...along) > face.start && Math.min(...along) < face.end
          ? [[Math.min(...along) <= face.start + 5 ? face.start : Math.min(...along),
            Math.max(...along) >= face.end - 5 ? face.end : Math.max(...along)] as const] : [];
      });
      const startReturn = returns.some(([a, b]) => a <= face.start + .5 && b <= left + .5) ? left : face.start;
      const endReturn = returns.some(([a, b]) => b >= face.end - .5 && a >= right - .5) ? right : face.end;
      const midReturns = returns.filter(([a, b]) => a > face.start + .5 && b < face.end - .5).flatMap(([a, b]) => [a, b]);
      const values = overview ? [left, right,
        ...floor.map(split).filter(own => own.length > 2).flat()] : [...floor.flatMap(split), ...midReturns];
      // The front chain stops at the deepest front plus the largest overhang of the worktops on the wall (not the deepest
      // worktop unit's own front: a tall unit deeper than the base units beside it keeps the base units' overhang).
      const overhangs = floor.filter(worktopPiece).map(p => worktopOverhangOf(p.design));
      const top = overhangs.length ? deepest + Math.max(...overhangs) : deepest;
      const frontChain = chain(values, 0, top, -1, startReturn, endReturn);
      const quietIndices: number[] = [];
      for (const p of floor) {
        for (const w of cornerFaceWidths(studioCtx, p, context)) {
          if (w.covered) {
            const p0 = mm(p.lo + w.from - face.start), p1 = mm(p.lo + w.to - face.start);
            const a = Math.min(p0, p1), b = Math.max(p0, p1);
            const k = frontChain.stops.findIndex((s, i) => s === a && frontChain.stops[i + 1] === b);
            if (k >= 0) quietIndices.push(k);
          }
        }
      }
      const quietChain = quietIndices.length ? { ...frontChain, quiet: [...new Set([...(frontChain.quiet ?? []), ...quietIndices])] } : frontChain;
      out.push(cornerChainLabels(studioCtx, quietChain, wall.id,
        context, (x, z) => (x - face.from.x) * l.ux + (z - face.from.z) * l.uz));
      if (!overview) {
        // Put depth setting-out at an open run end, clear of the intersecting corner dimension chains.
        const startDegree = cornerDegree(studio, wall.a), endDegree = cornerDegree(studio, wall.b);
        const atRight = startDegree !== endDegree ? endDegree < startDegree : face.end - right > left - face.start;
        const endPiece = [...floor].filter(p => !installationKind(p.design)).sort((a, b) => atRight ? b.hi - a.hi : a.lo - b.lo)[0] ?? floor[0]!;
        const cornerId = atRight ? wall.b : wall.a;
        const nextWall = studio.walls.find(w => w.id !== wall.id && (w.a === cornerId || w.b === cornerId));
        const nextG = nextWall ? wallGeometry(studio, nextWall) : null;
        const collinear = nextG ? (Math.abs(l.ux * nextG.line.uz - l.uz * nextG.line.ux) < 0.05 && (l.nx * nextG.line.nx + l.nz * nextG.line.nz) > 0.9) : false;
        const nextFloor = nextWall ? context.filter(q => q.wall === nextWall.id && !q.raised && !q.fixture) : [];
        const continues = collinear && nextFloor.some(q => Math.hypot(q.x - endPiece.x, q.z - endPiece.z) <= (q.design.w + endPiece.design.w) / 2 + 30);
        if (!continues) {
          const t = (atRight ? right : left) - face.start;
          const endDepth = endPiece.off + endPiece.design.d;
          const endTop = worktopPiece(endPiece) ? endDepth + worktopOverhangOf(endPiece.design) : endDepth;
          out.push({ kind: 'dims', origin: plan(face.from.x + l.ux * t, face.from.z + l.uz * t),
            dir: { x: l.nx, y: -l.nz }, side: atRight ? 1 : -1, clear: 0, row: 0, stops: stops([0, mm(endPiece.off), mm(endDepth), mm(endTop), mm(endPiece.off + overallSize(studioCtx, endPiece.design).d)]) });
        }
      }
    }
    const hung = (upper ? visible : context).filter(p => p.wall === wall.id && (p.raised || installationKind(p.design))
      && (!p.fixture || (upper && p.fixture === 'shelf'))
      && (upper || !floor.some(q => Math.abs(p.lo - q.lo) < .2 && Math.abs(p.hi - q.hi) < .2 && Math.abs(p.off + p.design.d - q.off - q.design.d) < .2)));
    const rawRows = overview ? [] : planLevelRows(hung).filter(row => row.some(p => p.raised && !installationKind(p.design)));
    // Combine non-overlapping upper rows into one chain and drop stacked rows whose bays are already dimensioned.
    const rows: PlacedPiece[][] = [];
    for (const row of rawRows) {
      const cabs = row.filter(p => !installationKind(p.design));
      const novel = cabs.filter(p => !rows.some(r => r.some(q => !installationKind(q.design) && Math.abs(p.lo - q.lo) < .2 && Math.abs(p.hi - q.hi) < .2)));
      if (!novel.length) continue;
      const boards = row.filter(p => installationKind(p.design) && (upper || p.raised)
        && novel.some(q => installationKind(p.design) === 'end-panel'
          || Math.abs(p.off + p.design.d - q.off - q.design.d) < .2));
      const target = rows.find(r => r.filter(q => !installationKind(q.design)).every(q => novel.every(p => Math.min(p.hi, q.hi) - Math.max(p.lo, q.lo) <= .2)));
      if (target) target.push(...novel, ...boards.filter(b => !target.some(t => Math.abs(b.lo - t.lo) < .2 && Math.abs(b.hi - t.hi) < .2)));
      else rows.push([...novel, ...boards]);
    }
    rows.forEach((row, i) => out.push(chain(row.flatMap(split), i)));
    // Structural openings have their own outer setting-out tier; service datums belong on service elevations.
    const openings = g.openings.filter(o => !isWallUtility(o.kind));
    if (openings.length && !overview) out.push(chain(openings.flatMap(o => [o.offset - o.width / 2, o.offset + o.width / 2]), rows.length));
    out.push(chain([], rows.length + Number(openings.length > 0 && !overview)));
  }
  return out;
}
