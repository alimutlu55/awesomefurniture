import type { MakePart, MakePiece } from './make-parts';
import { boardPolygon } from '../../furniture/domain/boards/back-construction';

/** Local XYZ millimetres from the board's minimum XYZ corner, preserving the assembled axes.
 * This is an operation interchange record, not a CNC toolpath. Depth zero means through.
 * A board cut to a front-to-back slope also carries `sideOutline`, its (z, y) profile, cut through `x`.
 * Machining includes back rebates/grooves as well as drawer-bottom and sliding-track grooves
 * (`piece.grooves`), deduplicated into exact removed XY polygons extruded between two Z coordinates.
 */
export function partOperations(piece: MakePiece, part: MakePart) {
  const b = part.boards[0]!, boardIdx = part.ids[0]!, origin = [b.x0, b.y0, b.z0];
  const mm = (cm: number) => Number((cm * 10).toPrecision(12));
  const polygon = (points: readonly { x: number; y: number }[]) => {
    const local = points.map(p => [mm(p.x - b.x0), mm(p.y - b.y0)]);
    const area = local.reduce((sum, p, i) => {
      const q = local[(i + 1) % local.length]!;
      return sum + p[0]! * q[1]! - q[0]! * p[1]!;
    }, 0);
    if (area < 0) local.reverse();
    const first = local.reduce((best, p, i) =>
      p[1]! < local[best]![1]! || (p[1] === local[best]![1] && p[0]! < local[best]![0]!) ? i : best, 0);
    return [...local.slice(first), ...local.slice(0, first)];
  };
  const machining: { kind: 'rebate' | 'groove'; outline: number[][]; z: number[] }[] = [];
  const seen = new Set<string>();
  const pushMachining = (kind: 'rebate' | 'groove', outline: number[][], z: number[]) => {
    const key = `${kind}|${JSON.stringify(outline)}|${z[0]}:${z[1]}`;
    if (seen.has(key)) return;
    seen.add(key);
    machining.push({ kind, outline, z });
  };
  for (const m of b.machining ?? []) {
    pushMachining(m.kind, polygon(m.outline), [mm(m.z0 - b.z0), mm(m.z1 - b.z0)]);
  }
  for (const g of piece.grooves.filter(gr => gr.board === boardIdx)) {
    const pts = g.outline ?? [
      { x: g.lo[0], y: g.lo[1] }, { x: g.hi[0], y: g.lo[1] },
      { x: g.hi[0], y: g.hi[1] }, { x: g.lo[0], y: g.hi[1] },
    ];
    pushMachining(g.kind === 'rebate' ? 'rebate' : 'groove', polygon(pts), [mm(g.lo[2] - b.z0), mm(g.hi[2] - b.z0)]);
  }
  // A side cut to a front-to-back slope: its profile in (z, y) from the same corner, cut through its thickness in x.
  const side = b.sideOutline ? b.sideOutline.map(p => [mm(p.x - b.z0), mm(p.y - b.y0)]) : undefined;
  return {
    outline: polygon(boardPolygon(b)),
    z: [0, mm(b.z1 - b.z0)],
    ...(side ? { sideOutline: side, x: [0, mm(b.x1 - b.x0)] } : {}),
    holes: piece.holes.filter(h => h.board === boardIdx).map(h => ({
      kind: h.kind, at: h.at.map((v, i) => mm(v - origin[i]!)),
      axis: h.axis, sign: h.sign, diameter: h.d, depth: h.depth,
      ...(h.slot ? { slot: { length: h.slot.length, along: h.slot.along } } : {}),
    })),
    machining,
  };
}
