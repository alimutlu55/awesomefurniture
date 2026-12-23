import type { Fitting } from '../../furniture/domain/boards/joinery';
import type { Axis, Hole } from '../../catalogue/domain/hardware/placed-hardware';
import { DOWEL_ENTRY } from '../../catalogue/domain/hardware/hardware-registry';
import type { Board } from '../../furniture/domain/boards/cabinet-boards';
import { boreIsClear } from '../../furniture/domain/boards/bore-clearance';

/**
 * A formed corner joined to the boards it rounds: its two ends are square, so each
 * meets the end of the side, the top or the base end to end, and is dowelled and glued there with bores along the piece's
 * own axes, as many as a joint of its depth takes. Into the formed board a dowel goes only as deep as its end runs
 * straight enough to hold it inside the board's thickness: a full dowel, else a short one, else none, and the joint is
 * left to the manufacturing check.
 *
 * This joint was not found in any maker's sheet or trade guide (2026-12-13). It is the writer's, to confirm with the first
 * client (2026-12-16).
 */

const FULL = { size: DOWEL_ENTRY.display.listLine.defaultSpec, straight: DOWEL_ENTRY.drilling[1]!, formed: DOWEL_ENTRY.drilling[0]! };
const SHORT = { size: DOWEL_ENTRY.variants?.[1]?.sizeLabel ?? '6 × 30', straight: DOWEL_ENTRY.drilling[3]!, formed: DOWEL_ENTRY.drilling[2]! };
/** Board left either side of a bore in the formed board, millimetres. */
const WALL_MM = 2;

type Pt = { x: number; y: number };
/** The formed board's centre line from its end `end` (0: on the side, 1: on the top or base), from its band. */
function centreFrom(b: Board, end: 0 | 1): Pt[] {
  const band = b.outline!, n = band.length / 2 - 1;
  const line = Array.from({ length: n + 1 }, (_, k) => ({ x: (band[k]!.x + band[2 * n + 1 - k]!.x) / 2, y: (band[k]!.y + band[2 * n + 1 - k]!.y) / 2 }));
  return end === 0 ? line : line.reverse();
}
/** How far the centre line strays, at `depth` cm along it from its end, from the straight line its end points along. */
function strayAt(line: readonly Pt[], depth: number, along: Pt): number {
  let walked = 0;
  for (let k = 1; k < line.length; k++) {
    const a = line[k - 1]!, b = line[k]!, step = Math.hypot(b.x - a.x, b.y - a.y);
    if (walked + step >= depth) {
      const f = (depth - walked) / step, p = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
      return Math.abs((p.x - line[0]!.x) * along.y - (p.y - line[0]!.y) * along.x);
    }
    walked += step;
  }
  return Infinity;
}

/** `stations`: where connectors go along a joint of a length (make-joints.ts `connectorStations`). */
export function cornerFittings(boards: readonly Board[], holes: Hole[], fittings: Fitting[], stations: (length: number) => number[]): void {
  boards.forEach((formed, f) => {
    if (!formed.form || !formed.outline) return;
    const t = formed.cut.thickness, band = formed.outline, n = band.length / 2 - 1;
    for (const end of [0, 1] as const) {
      const outer = band[end === 0 ? 0 : n]!, inner = band[end === 0 ? 2 * n + 1 : n + 1]!;
      // The end face lies along x (meets an upright's end, bored up or down) or along y (a top's or base's end, bored across).
      const axis: Axis = Math.abs(outer.y - inner.y) < 1e-6 ? 1 : 0, at = axis === 1 ? outer.y : outer.x;
      const line = centreFrom(formed, end), dir = { x: line[1]!.x - line[0]!.x, y: line[1]!.y - line[0]!.y }, len = Math.hypot(dir.x, dir.y);
      const along = { x: dir.x / len, y: dir.y / len }, into = (axis === 1 ? Math.sign(along.y) : Math.sign(along.x)) as 1 | -1;
      const mate = boards.findIndex((b, i) => i !== f && b.stock === 'carcass' && !b.form && b.z0 < formed.z1 && b.z1 > formed.z0 && (axis === 1
        ? Math.abs((into > 0 ? b.y1 : b.y0) - at) < .05 && b.x0 <= Math.min(outer.x, inner.x) + .05 && b.x1 >= Math.max(outer.x, inner.x) - .05
        : Math.abs((into > 0 ? b.x1 : b.x0) - at) < .05 && b.y0 <= Math.min(outer.y, inner.y) + .05 && b.y1 >= Math.max(outer.y, inner.y) - .05));
      if (mate < 0) continue;
      const room = (t * 10 - WALL_MM * 2) / 2, dowel = [FULL, SHORT].find(d => strayAt(line, d.formed.depthMm / 10, along) * 10 + d.formed.dMm / 2 <= room);
      if (!dowel) continue;
      const mid = { x: (outer.x + inner.x) / 2, y: (outer.y + inner.y) / 2 }, z0 = Math.max(formed.z0, boards[mate]!.z0), z1 = Math.min(formed.z1, boards[mate]!.z1);
      for (const z of stations(z1 - z0).map(s => z0 + s)) {
        const p: [number, number, number] = [mid.x, mid.y, z];
        const pair: Hole[] = [
          { board: f, kind: 'dowel', at: p, axis, sign: into, d: dowel.formed.dMm, depth: dowel.formed.depthMm, of: fittings.length },
          { board: mate, kind: 'dowel', at: p, axis, sign: -into as 1 | -1, d: dowel.straight.dMm, depth: dowel.straight.depthMm, of: fittings.length }];
        if (!pair.every(h => boreIsClear(boards, holes, h))) continue;
        holes.push(...pair);
        fittings.push({ kind: 'dowel', at: p, axis, boards: [f, mate], size: dowel.size });
      }
    }
  });
}
