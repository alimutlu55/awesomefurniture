import type { Hole } from '../../../catalogue/domain/hardware/placed-hardware';
import type { Board } from './cabinet-boards';
import { isFrontBoard, type Front } from '../drawings/fronts';
import { HINGE_ENTRY, LIFT_FITTING_ENTRY } from '../../../catalogue/domain/hardware/hardware-registry';
import { fittingSolids } from './fitting-solids';
import { solveDoorHinges, type SolvedDoorHinges, uprightsAround } from './door-hinges';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { parseLeafKey } from '../wardrobe/front-styles';
import { frontHangsOn } from '../wardrobe/front-types';
import type { SideRoom } from '../wardrobe/hinge-rules';
import { boreIsClear } from './bore-clearance';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** The screws of a lift-up front's pair of stays, each on the System 32 line of the upright beside the front, just under its
 * top edge; and those uprights. A lift-up front that comes with its fitting hangs on the fitting's own. */
export function liftScrews(design: EditorDesign, boards: readonly Board[], b: Board): { readonly holes: readonly Omit<Hole, 'of'>[]; readonly on: readonly number[] } {
  const { left, right } = uprightsAround(boards, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, design.h), lift = LIFT_FITTING_ENTRY.drilling[0]!;
  const holes = ([[left, left?.b.x1, -1], [right, right?.b.x0, 1]] as const).flatMap(([post, face, sign]) => post && face !== undefined ? (lift.stationsMm ?? [0]).map((dz): Omit<Hole, 'of'> =>
    ({ board: post.i, kind: 'screw', at: [face, Math.min(b.y1, post.b.y1) - 5, post.b.z1 - (lift.lineMm ?? 37) / 10 - dz / 10], axis: 0, sign, d: lift.dMm, depth: lift.depthMm })) : []);
  return { holes, on: [left, right].flatMap(u => u ? [u.i] : []) };
}
/** Whether a front is a door of the piece made a lift-up front, hung on its own pair of stays. */
export const liftsUp = (f: Front): boolean => !f.item && frontHangsOn(f.type, !!f.label) === LIFT_FITTING_ENTRY.key;

/**
 * Where every hinge of a piece is, for whoever asks: Make drills and orders these, the 3D view draws these. Doors are
 * hung in the order of the cut boards, so two that share an upright keep their plates' screws clear of each other, and of
 * the holes the joints already have (`drilled`) and of a lift-up front's stays on the other side of it.
 */
export function pieceHinges(studioCtx: StudioContext, design: EditorDesign, boards: readonly Board[],
  fronts: readonly Front[], sides?: SideRoom, drilled: readonly Hole[] = []): ReadonlyMap<Board, SolvedDoorHinges> {
  let bodies: ReturnType<typeof fittingSolids> | undefined;
  // What a fitting slides out past a door's hinges beside its boards (an angled shoe tray's raised back, a rack's runners).
  const passing = (studioCtx: StudioContext, door: Board, past: number): [number, number][] => (bodies ??= fittingSolids(studioCtx, design, boards)).flatMap(({ opening, body }) => body.moving.filter(s => s.z1 <= door.z0 + .01
    && s.x1 > door.x0 && s.x0 < door.x1 && s.y1 > door.y0 && s.y0 < door.y1 && (s.x0 - opening.x0 < past || opening.x1 - s.x1 < past)).map((s): [number, number] => [s.y0 - door.y0, s.y1 - door.y0]));
  const all = boards.flatMap(b => {
    const f = b.stock === 'door' || b.stock === 'front' ? fronts.find(q => isFrontBoard(q, b)) : undefined;
    return f ? [{ b, f }] : [];
  });
  const hung = all.filter(({ f }) => frontHangsOn(f.type, !!f.label) === HINGE_ENTRY.key), solved = new Map<Board, SolvedDoorHinges>();
  const holes: Hole[] = [...drilled, ...all.filter(({ f }) => liftsUp(f)).flatMap(({ b }) => liftScrews(design, boards, b).holes.map(h => ({ ...h, of: -1 })))];
  type Hung = (typeof hung)[number];
  const plates = (f: Front, post: { b: Board; i: number }, y: number, pitch: number, screw: { d: number; depth: number }, z: number) =>
    [-pitch / 2, pitch / 2].map((dy): Omit<Hole, 'of'> => ({ board: post.i, kind: 'plate', at: [f.hinge === 'right' ? post.b.x0 : post.b.x1, y + dy, z], axis: 0, sign: f.hinge === 'right' ? 1 : -1, ...screw }));
  const solve = (studioCtx: StudioContext, { b, f }: Hung, pair?: SolvedDoorHinges) => solveDoorHinges(studioCtx, design, boards, b, f, {
    sides, extraSpans: past => [...passing(studioCtx, b, past), ...(pair?.spans ?? []).map(([y0, y1]): [number, number] => [y0, y1])],
    isClear: (y, post, pitch, kind, z) => (!post || plates(f, post, y, pitch, kind.plate.screw, z).every(h => boreIsClear(boards, holes, h))) && (!pair || pair.clear(y)),
  });
  const hang = ({ b, f }: Hung, s: SolvedDoorHinges) => {
    solved.set(b, s);
    if (s.post) for (const y of s.stations) holes.push(...plates(f, s.postAt(y)!, y, s.kind.plate.pitch / 10, s.kind.plate.screw, s.plateZ).map(h => ({ ...h, of: -1 })));
  };
  for (const door of hung) {
    if (solved.has(door.b)) continue;
    // The two doors of a pair hang at the same heights where they take as many hinges, at heights that are clear for both.
    const mate = hung.find(q => q.b !== door.b && !solved.has(q.b) && isPair(door, q)), one = solve(studioCtx, door);
    const two = mate && solve(studioCtx, mate);
    if (!two || two.count !== one.count) { hang(door, one); continue; }
    const level = same(one.stations, two.stations) ? one.stations : solve(studioCtx, door, two).stations;
    const both = level.length === one.stations.length && level.every(y => one.clear(y) && two.clear(y));
    hang(door, both ? { ...one, stations: level } : one);
    hang(mate, both ? { ...two, stations: level } : two);
  }
  return solved;
}

const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((y, i) => Math.abs(y - b[i]!) < .001);
/** Two doors that close one opening, meeting in its middle. */
function isPair(a: { readonly b: Board; readonly f: Front }, b: { readonly b: Board; readonly f: Front }): boolean {
  const p = a.f.leaf === undefined ? undefined : parseLeafKey(a.f.leaf), q = b.f.leaf === undefined ? undefined : parseLeafKey(b.f.leaf);
  return !!p && !!q && p.bay === q.bay && p.row === q.row && a.f.hinge !== b.f.hinge && Math.abs(a.b.y0 - b.b.y0) < .01 && Math.abs(a.b.y1 - b.b.y1) < .01;
}
