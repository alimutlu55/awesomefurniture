import { depthTiltOf, thinAxis, tiltOf } from '../../furniture/domain/boards/board-measures';
import type { Fitting, Groove } from '../../furniture/domain/boards/joinery';
import type { Axis, Hole, HoleKind } from '../../catalogue/domain/hardware/placed-hardware';
import { boreMeetsGroove, boresClash, meantToMeet, MIN_BEHIND } from '../../furniture/domain/boards/bore-clearance';
import { boreMaterial } from './bore-material';
import type { DrawerBox } from '../../furniture/domain/boards/drawer-box';
import type { Board } from '../../furniture/domain/boards/cabinet-boards';
import { asCut } from '../../furniture/domain/boards/strip-boards';
import { bandingFromCode } from '../../furniture/domain/boards/part-edges';
import { hardware } from '../../catalogue/domain/hardware/hardware-registry';
import type { LegFinishKey } from '../../design/domain/hardware/leg-finishes';
import { hi, lo } from './make-joints';
import { type BuildSequence, STAGES, type Stage } from './make-sequence';

/** A hole as it is marked on its board lying flat: millimetres along the board's length (u) and across it (v) from its
 * corner, on the face shown (+), the face under it (−), or in an edge (u0, u1: the ends; v0, v1: the long edges). */
export interface FlatHole {
  readonly kind: HoleKind; readonly u: number; readonly v: number; readonly d: number; readonly depth: number; readonly face: '+' | '-' | 'u0' | 'u1' | 'v0' | 'v1';
  /** A slot's mouth: its length in millimetres and the way it runs as the part lies flat (along its length `u`, across it
   * `v`, or through its thickness `t` on an end or edge). */
  readonly slot?: { readonly length: number; readonly dir: 'u' | 'v' | 't'; readonly bores?: readonly number[] | undefined } | undefined;
}

const AX = { x: 0, y: 1, z: 2 } as const;
/** How a board lies flat: its length runs along `along` (with the grain), its width along `across`, its thickness `thin`. */
export function flatFrame(b: Board): { along: Axis; across: Axis; thin: Axis } {
  const thin = AX[thinAxis(b)], e = [b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0], others = ([0, 1, 2] as Axis[]).filter(a => a !== thin);
  // A board formed to a curve is bent about the depth (board-shape.ts): its length runs round the curve and its width is
  // its depth, however long the curve is beside it. Any other board's length is the side its cut length matches.
  const along = b.form ? others.find(a => a !== AX.z) ?? others[0]!
    : others.reduce((m, a) => Math.abs(e[a]! - b.cut.length) < Math.abs(e[m]! - b.cut.length) ? a : m, others[0]!);
  return { along, across: others.find(a => a !== along)!, thin };
}
/** The cut face in the same length/width axes used for drilling, centimetres. */
export function flatOutline(board: Board): { x: number; y: number }[] {
  const b = asCut(board);
  if (b.outline && thinAxis(b) === 'z') {
    const { along, across } = flatFrame(b), origin = lo(b);
    return b.outline.map(p => {
      const at = [p.x, p.y, b.z0];
      return { x: at[along]! - origin[along], y: at[across]! - origin[across] };
    });
  }
  if (b.sideOutline && thinAxis(b) === 'x') {
    const { along, across } = flatFrame(b), origin = lo(b);
    return b.sideOutline.map(p => {
      const at = [b.x0, p.y, p.x];
      return { x: at[along]! - origin[along], y: at[across]! - origin[across] };
    });
  }
  return [{ x: 0, y: 0 }, { x: b.cut.length, y: 0 }, { x: b.cut.length, y: b.cut.width }, { x: 0, y: b.cut.width }];
}

/** A board's holes as marked on it lying flat. */
export function flatHoles(board: Board, holes: readonly Hole[]): FlatHole[] {
  const b = asCut(board), { along, across, thin } = flatFrame(b), tilt = tiltOf(b), depthTilt = depthTiltOf(b);
  const slopeU = tilt ? b.cut.length / (hi(b)[along] - lo(b)[along]) : 1;
  const slopeV = depthTilt ? b.cut.width / (hi(b)[across] - lo(b)[across]) : 1;
  return holes.map(h => {
    // On a sloped top a hole's place along the sloped axis is measured along the slope.
    const settle = (v: number) => Number(v.toPrecision(12));
    const u = settle((h.at[along] - lo(b)[along]) * slopeU * 10), v = settle((h.at[across] - lo(b)[across]) * slopeV * 10);
    const face = h.axis === thin ? (h.sign < 0 ? '+' : '-') : h.axis === along ? (h.sign > 0 ? 'u0' : 'u1') : (h.sign > 0 ? 'v0' : 'v1');
    const slot = h.slot && { length: h.slot.length, dir: h.slot.along === along ? 'u' as const : h.slot.along === across ? 'v' as const : 't' as const,
      ...(h.slot.bores ? { bores: h.slot.bores } : {}) };
    return { kind: h.kind, u, v, d: h.d, depth: h.depth, face, ...(slot ? { slot } : {}) };
  });
}
/**
 * What tells two boards of one size apart once drilled and banded: the same holes and the same banded edges in the same
 * places, or not. A board can be turned end for end or over before it is drilled, so a left and a right drawer side drilled
 * through alike are one part; its bands turn with it, so a handed carcass side (its front edge banded) stays handed, and
 * the two halves of a split top, each banded at its outer end, are one part only where their holes mirror too.
 */
export function drillingSignature(b: Board, holes: readonly Hole[]): string {
  const flat = flatHoles(b, holes), L = b.cut.length * 10, W = b.cut.width * 10, banding = b.banding ?? bandingFromCode(b.edges);
  const swap: Record<FlatHole['face'], FlatHole['face']> = { '+': '-', '-': '+', u0: 'u1', u1: 'u0', v0: 'v1', v1: 'v0' };
  // Turns: end for end (u and v flip, same face up), over along its length (v flips), over across it (u flips).
  const turns = [[false, false, false], [true, true, false], [false, true, true], [true, false, true]] as const;
  const turned = (face: FlatHole['face'], flipU: boolean, flipV: boolean) =>
    flipU && (face === 'u0' || face === 'u1') || flipV && (face === 'v0' || face === 'v1') ? swap[face] : face;
  const sign = (flipU: boolean, flipV: boolean, over: boolean) => [
    (['u0', 'u1', 'v0', 'v1'] as const).filter(side => banding[side]).map(side => turned(side, flipU, flipV)).sort().join('+'),
    ...flat.map(h => {
      const face = over && (h.face === '+' || h.face === '-') ? swap[h.face] : turned(h.face, flipU, flipV);
      const u = Number((flipU ? L - h.u : h.u).toPrecision(12)), v = Number((flipV ? W - h.v : h.v).toPrecision(12));
      return `${h.kind}${h.depth === 0 && (face === '+' || face === '-') ? '±' : face}${h.d}/${h.depth}${h.slot ? `~${h.slot.length}${h.slot.dir}` : ''}@${u},${v}`;
    }).sort()].join(' ');
  return turns.map(([u, v, over]) => sign(u, v, over)).sort()[0]!;
}

/** What a step does, in the order resolved from each stage's prerequisites in the hardware registry. */
export { STAGES, type Stage };
type Product = Pick<Fitting, 'kind' | 'size' | 'item' | 'handleFinish'> & { readonly finish?: LegFinishKey };
const productKey = (f: Fitting) => [f.kind, f.size, f.item, f.handleFinish, ...(f.leg?.finish ? [f.leg.finish] : [])].join('|');
const product = (f: Fitting): Product => ({ kind: f.kind, ...(f.size ? { size: f.size } : {}),
  ...(f.item ? { item: f.item } : {}), ...(f.handleFinish ? { handleFinish: f.handleFinish } : {}),
  ...(f.leg?.finish ? { finish: f.leg.finish } : {}) });
/** One step of putting the piece together: the boards it adds, in the order they go in, and the hardware that holds them. */
export interface Step {
  readonly n: number;
  readonly stage: Stage;
  readonly boards: readonly number[];
  readonly fittings: readonly (Product & { qty: number })[];
  /** The fittings it adds, by their place in the piece's list. */
  readonly items: readonly number[];
}
/**
 * The steps a maker puts the piece together in, from the build order (make-sequence.ts): the plinth; the left side and
 * the base; the bays, left to right, to the right side; the top; the back; what rests inside; the drawer boxes on
 * their runners; the fronts; the doors, hung on their hinge plates and adjusted. A drawer box goes together in its own
 * steps (drawer-box.ts): front and bottom, sides, back.
 * Hardware joins in the step that adds the later of the boards it holds; legs with the base they are screwed under, a
 * hinge plate with its door (the hinge before it in the list), wall fixings last.
 */
export function assemblySteps(boards: readonly Board[], fittings: readonly Fitting[], sequence: BuildSequence, drawers: readonly DrawerBox[] = []): Step[] {
  const order = sequence.stages, steps = sequence.stage;
  // On furniture legs every leg goes on in one step, the plain one that helps in the middle with the others.
  const legsAfter = fittings.some(f => hardware(f.kind)?.assembly.stage === 'legs');
  const fittingStep = (f: Fitting, i: number): Stage => {
    // A screw that holds a piece of hardware goes in with it; what goes into the wall goes in last.
    if (f.purpose === 'wall-fixing') return 'wall';
    if (f.purpose === 'fixing' && f.of !== undefined) return fittingStep(fittings[f.of]!, f.of);
    if (f.purpose === 'box-front') return 'drawer-boxes';
    if (f.purpose === 'box-sides') return 'drawer-sides';
    if (f.purpose === 'box-back' || f.purpose === 'box-bottom') return 'drawer-back';
    if (f.purpose === 'drawer-plate' || f.purpose === 'drawer-catch') return 'drawers';
    if (f.purpose === 'drawer-lock') return 'drawer-lock';
    if (f.purpose === 'cargo-lock') return 'drawers';
    if (f.purpose === 'runner-mount') return 'drawer-runners';
    if (f.purpose === 'drawer-front' || f.purpose === 'front-fixing') return 'fronts';
    if (f.size?.includes('cargo')) {
      return f.kind === 'rail' ? 'cargo-baskets' : f.kind === 'support' ? 'cargo-frame' : 'fronts';
    }
    if (f.kind === 'plate' && fittings[i - 1]?.kind === 'hinge') return fittingStep(fittings[i - 1]!, i - 1);
    // A handle goes on a front once it hangs where it will stay, upright (the drawers in and locked, the door hung), never
    // while the front lies face down on the mat as its box is built, with the handle's face against the mat.
    if (f.kind === 'handle') {
      const b = boards[f.boards[0] ?? -1];
      if (b?.stock === 'door') return steps[f.boards[0]!]!;
      if (b && (b.stock === 'front' || drawers.some(d => d.front === f.boards[0] || d.applied === f.boards[0]))) return 'fronts';
    }
    const hw = hardware(f.kind);
    if (legsAfter && hw?.category === 'leg') return 'legs';
    // Hardware with a stage of its own (rails, runners, wall fixings) goes in there; a connector, a hinge, a handle or a
    // leg goes in with the later of the boards it holds.
    if (hw && !hw.assembly.fittedFirst && !['connector', 'fixing', 'hinge', 'handle', 'leg'].includes(hw.category)) {
      return hw.assembly.stage;
    }
    return order[Math.max(0, ...f.boards.map(b => order.indexOf(steps[b]!)))]!;
  };
  const out: Step[] = [], hasDrawers = fittings.some(f => f.runner || f.kind === 'runner');
  const hasSliding = steps.includes('sliding-leaves');
  for (const stage of order) {
    const mine = boards.map((_, i) => i).filter(i => steps[i] === stage).sort((a, b) => sequence.rank[a]! - sequence.rank[b]!);
    const held = new Map<string, Product & { qty: number }>(), items: number[] = [];
    fittings.forEach((f, i) => {
      if (fittingStep(f, i) !== stage) return;
      const key = productKey(f), line = held.get(key);
      if (line) line.qty++; else held.set(key, { ...product(f), qty: 1 });
      items.push(i);
    });
    const demonstration = hasSliding && (stage === 'sliding-hang' || stage === 'sliding-adjust' || stage === 'sliding-test');
    if (mine.length || held.size || demonstration || (hasDrawers && (stage === 'drawers' || stage === 'drawer-test')))
      out.push({ n: out.length + 1, stage, boards: mine, fittings: [...held.values()], items });
  }
  return out;
}

/** The buy list: every piece of hardware, counted, with the boards it goes to. */
export interface BuyLine extends Product { readonly qty: number; readonly boards: readonly number[] }
export function buyList(fittings: readonly Fitting[]): BuyLine[] {
  const lines = new Map<string, Product & { qty: number; boards: Set<number> }>();
  for (const f of fittings) {
    const key = productKey(f), line = lines.get(key) ?? { ...product(f), qty: 0, boards: new Set<number>() };
    line.qty++; f.boards.forEach(b => line.boards.add(b)); lines.set(key, line);
  }
  return [...lines.values()].map(l => ({ ...l, boards: [...l.boards] }));
}

/** What must not be drilled as set out: two bores running into each other anywhere inside the board (side by side,
 * crossing at a right angle, or end to end from both faces), a hole too near an edge, or a blind hole breaking out of
 * the far face. Millimetres. */
/** A drilling finding: two bores that clash or meet, one too near an edge, one breaking out, or one running into a
 * sliding track's groove (`groove`). */
export interface Finding { readonly board: number; readonly kind: 'clash' | 'edge' | 'breakout' | 'meet' | 'groove'; readonly a: FlatHole; readonly b?: FlatHole; readonly gap: number }
export function drillingChecks(boards: readonly Board[], holes: readonly Hole[], grooves: readonly Groove[] = [],
  /** How much of a board a blind hole in its face may be bored in, mm: its thickness, or less where its face is not
   * board (a mirror on its carrier: substrate.ts boreableCm). */
  boreable: (board: Board) => number = board => board.cut.thickness * 10): Finding[] {
  const out: Finding[] = [];
  boards.forEach((board, i) => {
    const own = holes.filter(h => h.board === i), mine = flatHoles(board, own), L = board.cut.length * 10, W = board.cut.width * 10, T = boreable(board);
    const onFace = (h: FlatHole) => h.face === '+' || h.face === '-';
    own.forEach((h,k)=>{for(const f of boreMaterial(board,h)) out.push({board:i,a:mine[k]!,...f});});
    for (const h of mine.filter(onFace)) {
      const edge = Math.min(h.u, L - h.u, h.v, W - h.v) - h.d / 2;
      if (edge < 3 && h.kind !== 'connector' && h.kind !== 'screw' && !out.some(f => f.board === i && f.a === h && f.kind === 'edge')) out.push({ board: i, kind: 'edge', a: h, gap: Math.round(edge * 10) / 10 });
      if (h.depth > 0 && h.depth > T - MIN_BEHIND && !out.some(f => f.board === i && f.a === h && f.kind === 'breakout')) out.push({ board: i, kind: 'breakout', a: h, gap: Math.round((T - h.depth) * 10) / 10 });
    }
    // Every pair of bores in the board, in three dimensions (bore-clearance.ts): side by side, crossing, end to end.
    for (let p = 0; p < own.length; p++) for (let q = p + 1; q < own.length; q++) {
      if (meantToMeet(own[p]!, own[q]!)) continue;
      const hit = boresClash(board, own[p]!, own[q]!);
      if (hit) out.push({ board: i, kind: hit.kind, a: mine[p]!, b: mine[q]!, gap: Math.round(hit.gap * 10) / 10 });
    }
    // A bore that runs into a track's groove, or leaves too little board beside it.
    own.forEach((h, k) => { for (const g of grooves) { const gap = boreMeetsGroove(board, h, g); if (gap !== null) out.push({ board: i, kind: 'groove', a: mine[k]!, gap: Math.round(gap * 10) / 10 }); } });
  });
  return out;
}

/** The holes a finding is about, by their place in the piece's hole list: the one, or the two that meet. */
export function findingHoles(boards: readonly Board[], holes: readonly Hole[], f: Finding): number[] {
  const mine = holes.flatMap((h, i) => h.board === f.board ? [i] : []), flat = flatHoles(boards[f.board]!, mine.map(i => holes[i]!));
  const same = (p: FlatHole, q: FlatHole | undefined) => !!q && p.u === q.u && p.v === q.v && p.face === q.face && p.kind === q.kind;
  return mine.filter((_, k) => same(flat[k]!, f.a) || same(flat[k]!, f.b));
}

export { hi, lo };
