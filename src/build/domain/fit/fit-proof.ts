import type { P } from '../../../basics/domain/drawings/drawing';
import type { Motion } from '../front-motions';
import { common, rectangle, signedArea } from '../../../basics/domain/geometry/outline-overlap';
import type { MakePiece } from '../make-parts';
import { isSlidingLeaf } from '../make-sliding';
import { frontSolids, type MovingFront, solveFrontTravel } from '../wardrobe/front-travel';
import { pieceSolids, type PieceSolid } from './piece-solids';
import { boxDepth } from '../../../furniture/domain/fit/solid';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * The fit proof: whether a piece, as Make sets it out, can stand shut, be opened and be shut again. One check for every
 * piece and every fitting, from their solids alone (piece-solids.ts), so a fitting nobody has drawn before is checked like
 * any other. What hangs in it from the worktop over it (a sink's bowl) is one of them:
 *   1. Shut, no two parts stand in each other, save where a joint is machined for it, or a board is cut open for what hangs through it.
 *   2. Every front opens: a door at least square, a drawer, pull-out or flap all the way, past everything it passes.
 *   3. From there it goes all the way back.
 *   4. Every runner lies against the board it is screwed to.
 * The room around the piece is not part of it: a wall in a door's way is the room's (plan-clearances.ts).
 */
export interface FitDefect {
  readonly rule: 'shut' | 'opens' | 'closes' | 'held';
  /** The board it is on, where one of the two is a board. */
  readonly board?: number | undefined;
  /** The boards both parts are or belong to (a hinge is its door's). */
  readonly between?: readonly number[] | undefined;
  readonly what: string;
  readonly why: string;
  /** How far one stands in the other, or how far it opens, mm. */
  readonly measured: number;
  readonly limit: number;
}

/** Parts this close only touch: floating-point noise and faces that meet. Cm. */
const TOUCH = .005;
/** A front that opens this much of its way opens all the way. */
const ALL = .999;
/** How far a front's furthest corner moves between two poses of the first look, mm. */
const STEP = 5;
/** A hinged door opens at least square, whatever its hinge could do past that: beyond square the shut door beside it may
 * be in its way. What slides or tilts opens all the way. */
const SQUARE = Math.PI / 2;
const needed = (m: Motion) => m.kind === 'swing' ? Math.min(1, SQUARE / m.angle) * ALL : ALL;
const mm = (cm: number) => Math.round(cm * 100) / 10;
const SHUT = 'Shut, no part stands in another: each needs room of its own.';
const OPENS = 'A door opens at least square and a drawer or pull-out all the way, past everything beside it.';
const HELD = 'A pull-out\'s runners are screwed to a board: a side, or the board they lie on or hang under.';
const CLOSES = 'Whatever opens goes all the way back.';

const extent = (q: readonly P[]) => Math.min(Math.max(...q.map(p => p.x)) - Math.min(...q.map(p => p.x)), Math.max(...q.map(p => p.y)) - Math.min(...q.map(p => p.y)));
const shape = (s: PieceSolid): readonly P[] => s.cut?.outline ?? rectangle(s);
/** How deep a board and another part really stand in each other: their true outlines, less what is machined for a joint. */
function trueDepth(mp: MakePiece, a: PieceSolid, b: PieceSolid, deep: number): number {
  if (a.cut?.form || b.cut?.form || a.cut?.sideOutline || b.cut?.sideOutline) return 0;
  // The plain box clips the shaped board: a clipping outline has no hollow in it.
  const q = b.cut?.outline && !a.cut?.outline ? common(shape(b), shape(a)) : common(shape(a), shape(b));
  if (q.length < 3) return 0;
  const z0 = Math.max(a.z0, b.z0), z1 = Math.min(a.z1, b.z1), volume = Math.abs(signedArea(q)) * (z1 - z0);
  const grooves = mp.grooves.filter(g => g.board === a.board || g.board === b.board)
    .map(g => ({ outline: [{ x: g.lo[0], y: g.lo[1] }, { x: g.hi[0], y: g.lo[1] }, { x: g.hi[0], y: g.hi[1] }, { x: g.lo[0], y: g.hi[1] }], z0: g.lo[2], z1: g.hi[2] }));
  const removed = [...a.cut?.machining ?? [], ...b.cut?.machining ?? [], ...grooves].reduce((most, m) =>
    Math.max(most, Math.abs(signedArea(common(q, m.outline))) * Math.max(0, Math.min(z1, m.z1) - Math.max(z0, m.z0))), 0);
  return volume - removed < 1e-6 ? 0 : Math.min(deep, extent(q));
}

const named = (s: PieceSolid, than: PieceSolid) => s.name === than.name ? 'another ' + s.name.toLowerCase() : 'the ' + s.name.toLowerCase();
/** Whether a board of the piece is one that is cut open for a body that hangs through it from the worktop. */
const cutFor = (board: PieceSolid, body: PieceSolid) => !!board.cut && !!body.opens?.includes(board.cut.role);
const boardOf = (a: PieceSolid, b: PieceSolid) => a.board ?? b.board ?? a.hinges ?? b.hinges;

/** Parts that stand in each other when the piece is shut. */
function shut(mp: MakePiece, solids: readonly PieceSolid[]): { defects: FitDefect[]; pairs: Set<string> } {
  const worst = new Map<string, FitDefect>(), pairs = new Set<string>();
  solids.forEach((a, i) => {
    for (let j = i + 1; j < solids.length; j++) {
      const b = solids[j]!;
      // What travels as one is built as one: its joints are Make's.
      if (cutFor(a, b) || a.opens && b.opens || a.motion && a.motion === b.motion || !a.motion && !b.motion && a.item !== undefined && a.item === b.item) continue;
      let deep = boxDepth(a, b);
      if (deep <= TOUCH) continue;
      if (a.cut || b.cut) deep = trueDepth(mp, a, b, deep);
      if (deep <= TOUCH) continue;
      pairs.add(i + ':' + j);
      const key = a.name + '|' + b.name + '|' + (a.board ?? a.item ?? '') + '|' + (b.board ?? b.item ?? ''), known = worst.get(key);
      if (known && known.measured >= mm(deep)) continue;
      worst.set(key, { rule: 'shut', board: boardOf(a, b), between: [a, b].flatMap(s => s.board ?? s.hinges ?? []), why: SHUT, measured: mm(deep), limit: 0,
        what: a.name + ' stands ' + mm(deep) + ' mm into ' + named(b, a) });
    }
  });
  return { defects: [...worst.values()], pairs };
}

const POSE = { x: 0, y: 0, z: 0, angle: 0 } as const;

/** A leaf of a sliding front, or what is fitted to one: the leaf on the back track has no movement of its own in Make. */
const onSlidingLeaf = (mp: MakePiece, s: PieceSolid): boolean => s.motion?.kind === 'glide'
  || isSlidingLeaf(s.cut) || isSlidingLeaf(s.on === undefined ? undefined : mp.boards[s.on]);

/** What stops a front that opens where nothing hangs from the worktop: that is no part of the piece, so it is named. */
function stoppedBy(others: readonly PieceSolid[], run: readonly MovingFront[], most: number): string {
  const hung = others.find(s => s.opens), clear = hung && solveFrontTravel(run, frontSolids(others.filter(s => !s.opens), POSE), [], run.map(() => 1), run.map(() => 0), STEP)(1);
  return clear && clear[0]! >= most ? ': the ' + hung.name.toLowerCase() + ' is in its way' : '';
}

/** Every front and pull-out opened by itself, with the doors in front of it open first, and shut again. The leaves of a
 * sliding front open together, as they stand when it is open (sliding-doors.ts slidingOpenShift). What pulls out behind
 * them is opened with them slid aside: how far each must slide for it, and whether it can, is sliding-access.ts's to say,
 * with what to do about it (manufacturing-rules/sliding.ts). */
function travels(mp: MakePiece, solids: readonly PieceSolid[], clashing: ReadonlySet<string>): FitDefect[] {
  const groups = new Map<NonNullable<PieceSolid['motion']>, number[]>(), out: FitDefect[] = [];
  solids.forEach((s, i) => { if (s.motion) groups.set(s.motion, [...groups.get(s.motion) ?? [], i]); });
  const parts = [...groups], groupOf = new Map(parts.map(([m], k) => [m, k])), part = (k: number): MovingFront => ({ boxes: parts[k]![1].map(i => solids[i]!), motion: parts[k]![0], pose: POSE, owner: 1 });
  const lead = (k: number) => parts[k]![1].map(i => solids[i]!).find(s => s.cut && (s.cut.stock === 'front' || s.cut.stock === 'door')) ?? solids[parts[k]![1][0]!]!;
  const inFront = (k: number, j: number) => parts[j]![0].kind !== 'slide' && parts[j]![0].kind !== 'glide' && parts[j]![1].some(d => parts[k]![1].some(s => {
    const a = solids[d]!, b = solids[s]!;
    return a.z0 >= b.z1 - 1 && a.x0 < b.x1 - TOUCH && a.x1 > b.x0 + TOUCH && a.y0 < b.y1 - TOUCH && a.y1 > b.y0 + TOUCH;
  }));
  parts.forEach(([motion, own], k) => {
    const along = motion.kind === 'slide' ? (j: number) => inFront(k, j) : motion.kind === 'glide' ? (j: number) => parts[j]![0].kind === 'glide' : () => false;
    const moving = [k, ...parts.flatMap((_, j) => j !== k && along(j) ? [j] : [])], others = solids.flatMap((s, i) => {
      const at = s.motion ? groupOf.get(s.motion)! : -1;
      // What already stands in it shut is reported as that, once.
      return moving.includes(at) || motion.kind === 'slide' && onSlidingLeaf(mp, s) || own.some(o => clashing.has(Math.min(o, i) + ':' + Math.max(o, i))) ? [] : [s];
    });
    const run = moving.map(part), fixed = frontSolids(others, POSE), self = lead(k), all = run.map(() => 1), none = run.map(() => 0);
    const travel = (to: readonly number[], from: readonly number[], step?: number) => solveFrontTravel(run, fixed, [], to, from, step)(1);
    // Clear in long steps is clear: only a front that meets something is followed closely, to say where.
    const wide = travel(all, none, STEP);
    if (wide[0]! >= needed(motion) && travel(none, wide, STEP)[0]! <= 1 - ALL) return;
    const open = travel(all, none);
    const reach = motion.kind === 'slide' || motion.kind === 'glide' ? Math.abs(motion.by) : motion.angle * 180 / Math.PI;
    const by = (v: number) => motion.kind === 'slide' || motion.kind === 'glide' ? mm(v * reach) + ' of ' + mm(reach) + ' mm' : Math.round(v * reach) + ' of ' + Math.round(reach) + ' degrees';
    if (open[0]! < needed(motion)) out.push({ rule: 'opens', board: self.board, why: OPENS, measured: Math.round(open[0]! * 1000) / 10, limit: Math.round(needed(motion) * 100), what: self.name + ' opens only ' + by(open[0]!) + stoppedBy(others, run, needed(motion)) });
    const back = travel(none, open);
    if (back[0]! > 1 - ALL) out.push({ rule: 'closes', board: self.board, why: CLOSES, measured: Math.round(back[0]! * 1000) / 10, limit: 0, what: self.name + ' does not shut: it stops ' + by(back[0]!) + ' open' });
  });
  return out;
}

/** How near a runner must lie to the board it is screwed to, cm. */
const AGAINST = .05;
/** The runners of fittings' own frames with no board against them: nothing would hold the pull-out. */
function unheld(solids: readonly PieceSolid[]): FitDefect[] {
  const boards = solids.filter(s => s.cut?.stock === 'carcass' && !s.motion), axes = ['x', 'y', 'z'] as const;
  return solids.filter(s => s.fixed).flatMap(s => {
    const against = boards.some(b => axes.some(k => (Math.abs(s[`${k}0`] - b[`${k}1`]) < AGAINST || Math.abs(s[`${k}1`] - b[`${k}0`]) < AGAINST)
      && axes.every(q => q === k || s[`${q}0`] < b[`${q}1`] && s[`${q}1`] > b[`${q}0`])));
    return against ? [] : [{ rule: 'held' as const, board: undefined, why: HELD, measured: 0, limit: 0, what: s.name + ' has no board to be screwed to' }];
  });
}

/** Everything that stops the piece standing shut, opening or shutting again; empty when it does all three. */
export function fitDefects(studioCtx: StudioContext, mp: MakePiece): FitDefect[] {
  const solids = pieceSolids(studioCtx, mp), still = shut(mp, solids);
  return [...still.defects, ...unheld(solids), ...travels(mp, solids, still.pairs)];
}
