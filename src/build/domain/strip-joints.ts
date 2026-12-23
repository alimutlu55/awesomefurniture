import type { Fitting, Groove } from '../../furniture/domain/boards/joinery';
import type { Axis, Hole } from '../../catalogue/domain/hardware/placed-hardware';
import type { Vec3 } from '../../basics/domain/geometry/vec3';
import type { Board } from '../../furniture/domain/boards/cabinet-boards';
import { DOWEL_ENTRY, SCREW_ENTRY, hardware } from '../../catalogue/domain/hardware/hardware-registry';
import { boreIsClear, boreMeetsGroove } from '../../furniture/domain/boards/bore-clearance';
import { connectorStations, hi, lo } from './make-joints';
import { inDriversWay } from './make-sequence';

/**
 * How a filler strip is held (drawings/strip-boards.ts): the face strip glued onto the front edge of its batten on
 * dowels, in blind holes, so nothing shows on the face; the batten screwed to the side (or the top) it lies against, from
 * inside the piece, once that stands where it will stay.
 *
 * A screw stands where its head can be reached: no shelf, partition or other fixed board in a driver's way behind it,
 * clear of the hinge plates, runners and rails on the same board, and of every hole already set out in either board.
 * Doors stand open and drawers are out while the strips go on.
 */

/** A connector screw holds from this much thread in the batten, and its tip stays this far inside it. */
export const STRIP_HOLD_MM = { least: 10, wall: 2 } as const;
/** How far from the middle of a hinge plate, a runner or a rail support on the same board a screw stands. */
const HARDWARE_CM = 4.5;
/** Two screws nearer than this hold as one. */
const APART_CM = 5;
const STEP_CM = .4;
/** A station that is taken gives way to the nearest free place no further than this, half the greatest spacing. */
const ASIDE_CM = 15;

const FACE = DOWEL_ENTRY.drilling[0]!, EDGE = DOWEL_ENTRY.drilling[1]!, THROUGH = SCREW_ENTRY.drilling[0]!, PILOT = SCREW_ENTRY.drilling[1]!;

/** The screw through a board into the batten behind it: the shortest in the list that holds, its tip inside the batten. */
export function stripScrew(throughMm: number, battenMm: number): { readonly size: string; readonly hold: number } | null {
  const found = (SCREW_ENTRY.variants ?? []).filter(v => v.sizeLabel?.startsWith('4 × ')).map(v => ({ size: v.sizeLabel!, hold: v.sizesMm![0]! - throughMm }))
    .sort((a, b) => a.hold - b.hold).find(s => s.hold >= STRIP_HOLD_MM.least);
  return found && found.hold <= battenMm - STRIP_HOLD_MM.wall ? found : null;
}

const mm = (cm: number) => Number((cm * 10).toPrecision(12));
const isFixed = (b: Board, i: number, drawers: ReadonlySet<number>) => !b.strip && b.stock !== 'door' && b.stock !== 'front' && !drawers.has(i);
/** The boards a screw's driver has to pass, a strip's screws going in last: everything that stays put. */
export const boardsInPlace = (boards: readonly Board[], drawers: ReadonlySet<number>): readonly Board[] => boards.filter((b, i) => isFixed(b, i, drawers));

/** The joints of every filler strip of a piece: dowels between strip and batten, screws from inside into the batten.
 * `fittings`, `drilled` and `grooves` are the piece's own, already set out; `drawers` the boards of its drawer boxes;
 * `floor` where its inside starts (nothing under the base can be screwed from inside). Holes name their fittings from
 * `fittings.length` on. */
export function stripJoints(boards: readonly Board[], fittings: readonly Fitting[], drilled: readonly Hole[], grooves: readonly Groove[], drawers: ReadonlySet<number>, floor: number): { holes: Hole[]; fittings: Fitting[] } {
  const holes: Hole[] = [], out: Fitting[] = [], fixed = boardsInPlace(boards, drawers);
  boards.forEach((batten, b) => {
    if (batten.strip?.part !== 'batten') return;
    const face = boards.findIndex((q, i) => i < b && q.strip?.part === 'face' && q.strip.side === batten.strip!.side && q.x0 < batten.x1 && q.x1 > batten.x0);
    const top = batten.strip.side === 'top', axis: Axis = top ? 1 : 0, run: Axis = top ? 0 : 1, into: 1 | -1 = batten.strip.side === 'left' ? -1 : 1;
    const across = (lo(batten)[axis] + hi(batten)[axis]) / 2, r0 = Math.max(lo(batten)[run], lo(boards[face]!)[run]), r1 = Math.min(hi(batten)[run], hi(boards[face]!)[run]);
    const point = (at: number, on: number, z: number): Vec3 => { const p: [number, number, number] = [0, 0, z]; p[axis] = on; p[run] = at; return p; };
    for (const station of connectorStations(r1 - r0)) {
      const at = point(r0 + station, across, batten.z1), of = fittings.length + out.length;
      holes.push({ board: face, kind: 'dowel', at, axis: 2, sign: 1, d: FACE.dMm, depth: FACE.depthMm, of }, { board: b, kind: 'dowel', at, axis: 2, sign: -1, d: EDGE.dMm, depth: EDGE.depthMm, of });
      out.push({ kind: 'dowel', at, axis: 2, boards: [face, b], size: DOWEL_ENTRY.display.listLine.defaultSpec });
    }
    // The boards it lies flat against: the side, or each length of the top.
    const plane = into > 0 ? lo(batten)[axis] : hi(batten)[axis], z = (batten.z0 + batten.z1) / 2;
    const against = boards.flatMap((q, i) => q.stock === 'carcass' && isFixed(q, i, drawers) && !q.form && Math.abs((into > 0 ? hi(q)[axis] : lo(q)[axis]) - plane) < .01 && q.z0 < z && q.z1 > z && hi(q)[axis] - lo(q)[axis] < 5 ? [i] : []);
    const build = (at: number): { holes: Hole[]; fitting: Fitting } | null => {
      const i = against.find(k => lo(boards[k]!)[run] <= at - APART_CM / 2 && hi(boards[k]!)[run] >= at + APART_CM / 2);
      if (i === undefined || !top && at < floor) return null;
      const board = boards[i]!, inner = into > 0 ? lo(board)[axis] : hi(board)[axis], screw = stripScrew(mm(Math.abs(plane - inner)), mm(hi(batten)[axis] - lo(batten)[axis])), head = point(at, inner, z), of = fittings.length + out.length;
      if (!screw || fixed.some(q => q !== board && inDriversWay(q, head, axis, -into as 1 | -1))) return null;
      const near = (f: Fitting) => (f.boards.includes(i) || !!f.runner?.fixed.includes(i)) && hardware(f.kind)?.category !== 'connector' && hardware(f.kind)?.category !== 'fixing' && f.kind !== 'nail' && f.kind !== 'pin';
      if (fittings.some(f => near(f) && Math.abs(f.at[run] - at) < HARDWARE_CM)) return null;
      const made: Hole[] = [{ board: i, kind: 'screw', at: head, axis, sign: into, d: THROUGH.dMm, depth: THROUGH.depthMm, of }, { board: b, kind: 'pilot', at: point(at, plane, z), axis, sign: into, d: PILOT.dMm, depth: screw.hold, of }];
      const clear = made.every(h => boreIsClear(boards, drilled, h) && boreIsClear(boards, holes, h) && grooves.every(g => boreMeetsGroove(boards[h.board]!, h, g) === null));
      return clear ? { holes: made, fitting: { kind: 'screw', purpose: 'strip-fixing', at: point(at, plane, z), axis, boards: [i, b], size: screw.size } } : null;
    };
    const placed: number[] = [];
    const put = (at: number) => { const made = build(at); if (!made || placed.some(p => Math.abs(p - at) < APART_CM - 1e-9)) return false; placed.push(at); holes.push(...made.holes); out.push(made.fitting); return true; };
    for (const station of connectorStations(r1 - r0)) for (let k = 0; k * STEP_CM <= ASIDE_CM; k++) if (put(r0 + station + k * STEP_CM) || k > 0 && put(r0 + station - k * STEP_CM)) break;
  });
  return { holes, fittings: out };
}

/** The battens of a piece as made that fewer than two screws hold: what stands inside leaves no room to drive them. */
export const unheldBattens = ({ boards, fittings }: { readonly boards: readonly Board[]; readonly fittings: readonly Fitting[] }): number[] =>
  boards.flatMap((b, i) => b.strip?.part === 'batten' && fittings.filter(f => f.purpose === 'strip-fixing' && f.boards.includes(i)).length < 2 ? [i] : []);
