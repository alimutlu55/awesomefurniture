import { faceOutline, polygonArea } from '../../drawings/board-shape';
import { thinAxis } from '../../make/make-measures';
import { standsInRuns } from '../../furniture/furniture';
import type { Board } from '../../drawings/cabinet-boards';
import { clearSpan } from '../../drawings/manufacturing-rules/shelf-span';

import { LIFT_FITTING_ENTRY, hardware } from '../../hardware/hardware-registry';
import type { HardwareEntry } from '../../hardware/hardware-types';
import { CABINET_HANGER_ENTRY, LEG_ENTRY, WALL_BRACKET_ENTRY } from '../../hardware/legs-brackets-hardware';
import { pieceVariant } from '../../hardware/piece-variants';
import { SHELF_PIN_ENTRY } from '../../hardware/rails-supports-hardware';
import { type MakePiece, decorOf } from '../../make/make-parts';
import { boardMass, substrateOf } from '../../materials/substrate';
import { HINGES, DEFAULT_HINGE, findHinge } from '../../wardrobe/hinges';
import type { Content } from './contents';

import type { StudioContext } from '../../catalog/studio-context';
/**
 * Load checks: how hard each part that carries something is working, as a share of its limit (1 is the limit). They
 * read the board list and hardware of a piece as Make builds it and what is kept in it (contents.ts).
 *
 * - Shelf sag: a shelf as a beam resting on its two supports, under its own weight and an even load of what stands on it.
 *   Mid-span deflection 5·p·L⁴ / (32·E·t³) per unit of depth on the first day, grown by the substrate's creep over the
 *   years (`finalSag`), against a limit of span / 100. The span table in carcass.ts (decision D2) stays the blocking rule
 *   for how long a shelf may be; this check says whether what is put on it bends it.
 * - Rail span: a hanging rail or lift no wider than its hardware's span without a centre support; a rail of heavy
 *   clothes (coats) no wider than the hardware's shorter span for them.
 * - Rated loads: what a rail, a pull-down rail, a pair of runners or a pull-out frame carries (a drawer with its own
 *   box, as Make cuts it), against the rating of the product the piece uses (its saved choice, a business's own
 *   product included; else the registry's).
 * - Hinge load: a door's weight shared by its hinges, against each hinge's rating, for every hinged front.
 * - Hanger, leg and shelf-support loads: the piece with what is kept in it on its wall hangers or its legs, a shelf
 *   with what stands on it on its supports, where the product says what it carries.
 * - Tip-over: a piece standing free on the floor with every drawer and door open, the drawers full and a child's
 *   weight on the front of an open drawer: the moment that turns it over its front edge against the moment that holds
 *   it down. Over 1, only its wall fixing keeps it standing.
 */

export type LoadCheckKind = 'shelf-sag' | 'rail-span' | 'rail-load' | 'lift-load' | 'runner-load' | 'pullout-load' | 'hinge-load'
  | 'flap-load' | 'support-load' | 'hanger-load' | 'leg-load' | 'tip-over';

export interface LoadCheck {
  readonly kind: LoadCheckKind;
  /** The board it is about (a shelf, a door), or the fitting (bay and item); neither when it is about the whole piece. */
  readonly board?: number | undefined;
  readonly bay?: number | undefined;
  readonly item?: number | undefined;
  /** measured / limit: 1 is at the limit. */
  readonly utilisation: number;
  readonly measured: number;
  readonly limit: number;
  readonly unit: 'mm' | 'kg' | '%';
  /** The weight involved, kilograms. */
  readonly kg: number;
  /** The same measure counting only what is certain: the piece's own boards and its appliances, nothing of what is
   * estimated to be kept in it. Over 1, the part is overloaded however the piece is used. Absent where the load is all
   * estimate (a rail of clothes, a drawer's contents). */
  readonly sure?: number | undefined;
  /** A tip-over check: the piece is fixed to the wall (Make's wall brackets), so it stands as long as they are fitted. */
  readonly wallFixed?: boolean | undefined;
}

const G = 9.81;
/**
 * Allowed sag of a shelf after years under its load, as a share of its clear span: 1/100, the deflection furniture
 * practice accepts for a loaded storage shelf (a millimetre in ten centimetres: seen when looked for, never a defect).
 * It goes with `finalSag`: the first day's sag is about a third of it for chipboard.
 */
export const SAG_LIMIT = 1 / 100;
/**
 * The share of what is kept that stays on a shelf for good (Eurocode 0's quasi-permanent factor for storage, ψ2 = 0.8):
 * that part creeps, the rest comes and goes. Checked in December 2026 against a published summary of EN 1990's table
 * of ψ factors (category E, storage areas: ψ0 1.0, ψ1 0.9, ψ2 0.8), not against the standard's own text.
 */
export const STAYS = .8;
/** What a drawer's own box and front add to what is in it where Make built no box, kilograms. */
export const DRAWER_SELF_KG = 3;
/** A small child pulling up on the front of an open drawer, kilograms: the weight tip-over tests of clothes storage hang
 * there (about 27 kg, 60 lb). A design figure, not a claim of compliance with any test. */
export const CLIMB_KG = 27;

/** A sag seen on the first day, after years: the part from a load that stays grows by (1 + kDef), the part from what is
 * kept by (1 + STAYS · kDef). Eurocode 5's final deflection. */
const finalSag = (ownMm: number, keptMm: number, kDef: number) => ownMm * (1 + kDef) + keptMm * (1 + STAYS * kDef);

/** How far in from each end of the shelf an appliance's weight comes down, centimetres: an appliance is a stiff body on
 * its feet or its side edges, a few centimetres in from its sides, never spread over the board. A usual figure, as recalled. */
export const FEET_INSET = 5;

/**
 * How much a shelf bends, millimetres, at mid-span, after years: under `kg` of things kept on it, spread evenly, and
 * `fixedKg` standing on it for good (an appliance), which comes down in two lines FEET_INSET in from the shelf's ends
 * (F·a·(3L² − 4a²) / (4·E·depth·t³), two equal loads on a beam on two supports). The fixed part creeps in full, as the
 * shelf's own weight does.
 */
export function shelfSag(studioCtx: StudioContext, b: Board, spanCm: number, kg: number, decorId: string, fixedKg = 0): number {
  const s = substrateOf(studioCtx, decorId, b.cut.thickness), L = spanCm * 10, t = b.cut.thickness * 10, depth = (b.z1 - b.z0) * 10;
  if (L <= 0 || t <= 0 || depth <= 0) return 0;
  const bend = (pressure: number) => 5 * pressure * L ** 4 / (32 * s.bendingModulusMpa * t ** 3);
  const a = Math.min(FEET_INSET * 10, L / 2), onFeet = fixedKg * G * a * (3 * L * L - 4 * a * a) / (4 * s.bendingModulusMpa * depth * t ** 3);
  return finalSag(bend(s.densityKgM3 * G * t / 1e9) + onFeet, bend(kg * G / (L * depth)), s.kDef);
}

/** A board's own weight, kilograms: its blank's, or its face's where its corners are rounded off (board-shape.ts). */
export const weightOf = (studioCtx: StudioContext, b: Board, decorId: string) => boardMass(substrateOf(studioCtx, decorId, b.cut.thickness),
  (b.contour ? polygonArea(faceOutline(b, thinAxis(b)).points) : b.cut.length * b.cut.width) * b.cut.thickness);
const weightAt = (studioCtx: StudioContext, make: MakePiece, board: number | null | undefined) => {
  const b = board === null || board === undefined ? undefined : make.boards[board];
  return b ? weightOf(studioCtx, b, decorOf(b, make.piece.design)) : 0;
};

/** A drawer's own weight: its box and its front or fronts, as Make cuts them. Kilograms. */
export function drawerSelfKg(studioCtx: StudioContext, make: MakePiece, drawer: number | undefined): number {
  const d = drawer === undefined ? undefined : make.drawers[drawer];
  if (!d) return DRAWER_SELF_KG;
  return [...new Set([d.front, d.applied, ...d.sides, d.back, d.bottom])].reduce<number>((s, k) => s + weightAt(studioCtx, make, k), 0);
}

/** What the product a piece uses of `entry` carries, kilograms: its own figure, else the entry's. */
export function ratedKg(studioCtx: StudioContext, design: MakePiece['piece']['design'], entry: HardwareEntry | undefined): number | undefined {
  if (!entry) return undefined;
  const kg = (entry.variants?.length ? pieceVariant(studioCtx, design, entry).loadKg : undefined) ?? entry.rules.ratedLoadKg;
  return kg !== undefined && kg > 0 ? kg : undefined;
}

/** A rail's longest span without a centre support (mm) under `kgPerMetre` of clothes. */
function railSpanMm(entry: HardwareEntry, kgPerMetre: number): number | undefined {
  const span = entry.rules.maxSpanMm;
  // One test a line, so the looser typecheck of the editor's JavaScript (which now reaches the engine through Make's
  // gate) narrows each case too.
  if (span === undefined) return undefined;
  const plain = typeof span === 'number' ? span : Math.max(...Object.values(span));
  const heavy = entry.rules.heavySpan;
  return heavy && kgPerMetre >= heavy.fromKgPerMetre ? Math.min(plain, heavy.maxSpanMm) : plain;
}

/** What stands on each board: things kept there, and what is there for good (an appliance). Kilograms. */
function kgByBoard(contents: readonly Content[]): Map<number, { kept: number; fixed: number }> {
  const byBoard = new Map<number, { kept: number; fixed: number }>();
  for (const c of contents) if (c.carried.kind === 'boards') for (const s of c.carried.shares) {
    const on = byBoard.get(s.board) ?? { kept: 0, fixed: 0 };
    byBoard.set(s.board, s.fixed ? { ...on, fixed: on.fixed + s.kg } : { ...on, kept: on.kept + s.kg });
  }
  return byBoard;
}

function shelfChecks(studioCtx: StudioContext, make: MakePiece, contents: readonly Content[]): LoadCheck[] {
  const out: LoadCheck[] = [], pinKg = ratedKg(studioCtx, make.piece.design, SHELF_PIN_ENTRY);
  for (const [board, on] of kgByBoard(contents)) {
    const b = make.boards[board], kg = on.kept + on.fixed;
    if (!b || b.name !== 'Shelf' || kg <= 0) continue;
    const decor = decorOf(b, make.piece.design);
    const span = clearSpan(b, make.boards), sag = shelfSag(studioCtx, b, span, on.kept, decor, on.fixed), limit = span * 10 * SAG_LIMIT;
    // What is certain of it: the shelf's own weight and an appliance standing on it.
    const sure = on.fixed > 0 ? shelfSag(studioCtx, b, span, 0, decor, on.fixed) / limit : undefined;
    out.push({ kind: 'shelf-sag', board, utilisation: sag / limit, measured: sag, limit, unit: 'mm', kg, sure });
    // A shelf on supports with a rating: its weight and what stands on it, shared by them.
    const pins = make.fittings.filter(f => f.kind === SHELF_PIN_ENTRY.key && f.boards[0] === board).length;
    if (pinKg && pins) {
      const own = weightOf(studioCtx, b, decor), each = (kg + own) / pins;
      out.push({ kind: 'support-load', board, utilisation: each / pinKg, measured: each, limit: pinKg, unit: 'kg', kg: kg + own, sure: (on.fixed + own) / pins / pinKg });
    }
  }
  return out;
}

const RATED: Readonly<Record<Exclude<Content['carried']['kind'], 'boards'>, LoadCheckKind>> = {
  rail: 'rail-load', lift: 'lift-load', drawer: 'runner-load', pullout: 'pullout-load',
};

function fittingChecks(studioCtx: StudioContext, make: MakePiece, contents: readonly Content[]): LoadCheck[] {
  const out: LoadCheck[] = [];
  for (const c of contents) {
    if (c.carried.kind === 'boards') continue;
    const entry = c.carried.hardware ? hardware(c.carried.hardware) : undefined;
    if (!entry) continue;
    const at = { bay: c.bay, item: c.item };
    if (c.carried.kind === 'rail' || c.carried.kind === 'lift') {
      const span = c.carried.spanCm * 10, max = railSpanMm(entry, span > 0 ? c.kg / (span / 1000) : 0);
      if (max) out.push({ kind: 'rail-span', ...at, utilisation: span / max, measured: span, limit: max, unit: 'mm', kg: c.kg });
    }
    const rated = ratedKg(studioCtx, make.piece.design, entry);
    if (!rated) continue;
    // Runners carry the drawer too: its box and front, as Make cuts them.
    const kg = c.kg + (c.carried.kind === 'drawer' ? drawerSelfKg(studioCtx, make, c.carried.drawer) : 0);
    out.push({ kind: RATED[c.carried.kind], ...at, utilisation: kg / rated, measured: kg, limit: rated, unit: 'kg', kg });
  }
  return out;
}

/** Every hinged front: its weight against what its hinges carry together. */
function hingeChecks(studioCtx: StudioContext, make: MakePiece): LoadCheck[] {
  const out: LoadCheck[] = [], byDoor = new Map<number, number>();
  const standard = HINGES.find(h => h.key === DEFAULT_HINGE)?.loadKg ?? 0;
  // A hinge's first board is the door it is cupped into; its second the upright its plate is on.
  for (const f of make.fittings) {
    const door = f.kind === 'hinge' ? f.boards[0] : undefined;
    if (door !== undefined) byDoor.set(door, (byDoor.get(door) ?? 0) + (findHinge(studioCtx, f.item)?.loadKg ?? standard));
  }
  for (const [board, rating] of byDoor) {
    const kg = weightAt(studioCtx, make, board);
    // A door's weight is its own: nothing of it is an estimate.
    if (rating > 0 && kg > 0) out.push({ kind: 'hinge-load', board, utilisation: kg / rating, measured: kg, limit: rating, unit: 'kg', kg, sure: kg / rating });
  }
  return out;
}

/** Every lift-up front (a flap's, a door made one: front-types.ts) against what its lift fitting pair lifts, where the
 * fitting has a rating (a product's own, or the registry's). */
function flapChecks(studioCtx: StudioContext, make: MakePiece): LoadCheck[] {
  const out: LoadCheck[] = [], rated = ratedKg(studioCtx, make.piece.design, LIFT_FITTING_ENTRY);
  if (!rated) return out;
  for (const f of make.fittings) {
    const board = f.kind === LIFT_FITTING_ENTRY.key ? f.boards.find(i => make.boards[i]?.stock === 'door' || make.boards[i]?.stock === 'front') : undefined;
    const kg = board === undefined ? 0 : weightAt(studioCtx, make, board);
    if (board !== undefined && kg > 0) out.push({ kind: 'flap-load', board, utilisation: kg / rated, measured: kg, limit: rated, unit: 'kg', kg, sure: kg / rated });
  }
  return out;
}

/** What the piece weighs empty, and what stands on it (a worktop's share). Kilograms. */
export interface PieceWeight { readonly kg: number; readonly onTopKg?: number | undefined }

/** The piece on what it hangs from or stands on: wall hangers, legs, where the product says what it carries. */
function standingChecks(studioCtx: StudioContext, make: MakePiece, contents: readonly Content[], weight: PieceWeight): LoadCheck[] {
  const out: LoadCheck[] = [], kg = weight.kg + (weight.onTopKg ?? 0) + contents.reduce((s, c) => s + c.kg, 0);
  // What is certain of it: the piece empty, what stands on it and its appliances.
  const sureKg = weight.kg + (weight.onTopKg ?? 0) + contents.reduce((s, c) => s + (c.fixed ? c.kg : 0), 0);
  const share = (studioCtx: StudioContext, kind: LoadCheckKind, entry: HardwareEntry) => {
    const n = make.fittings.filter(f => f.kind === entry.key).length, rated = ratedKg(studioCtx, make.piece.design, entry);
    if (n && rated) out.push({ kind, utilisation: kg / n / rated, measured: kg / n, limit: rated, unit: 'kg', kg, sure: sureKg / n / rated });
  };
  share(studioCtx, 'hanger-load', CABINET_HANGER_ENTRY);
  share(studioCtx, 'leg-load', LEG_ENTRY);
  return out;
}

/**
 * Tip-over of a piece standing on the floor, as if nothing held it to the wall: every drawer out by its travel and full,
 * every door open square to the piece, nothing on the shelves (the worst case: what is kept behind the front edge holds
 * the piece down), and a child's weight on the front of the drawer that comes out furthest. Moments about the front
 * line it stands on, kilogram-centimetres; the measure is their ratio. A kitchen unit is built into its run (screwed to
 * its neighbours, under a worktop or to the wall) and is not checked; a hung piece does not stand.
 */
function tipOverCheck(studioCtx: StudioContext, make: MakePiece, contents: readonly Content[]): LoadCheck[] {
  const { piece, boards, motions } = make, design = piece.design;
  const wallFixed = make.fittings.some(f => f.kind === WALL_BRACKET_ENTRY.key);
  if (piece.hung || standsInRuns(design) || !motions.some(m => m?.kind === 'slide')) return [];
  // The front line it stands on: the front edge of what reaches the floor, or the front of its front legs.
  const foot = (LEG_ENTRY.rules.footprintMm ?? 0) / 20;
  const stands = [...boards.flatMap((b, i) => b.y0 <= .5 && !motions[i] ? [b.z1] : []), ...make.fittings.flatMap(f => f.kind === LEG_ENTRY.key ? [f.at[2] + foot] : [])];
  if (!stands.length) return [];
  const pivot = Math.max(...stands);
  let over = 0, holds = 0, reach = -Infinity, moved = 0;
  const add = (kg: number, z: number) => { if (z > pivot) over += kg * (z - pivot); else holds += kg * (pivot - z); };
  boards.forEach((b, i) => {
    const m = motions[i], kg = weightAt(studioCtx, make, i), mid = (b.z0 + b.z1) / 2;
    if (m?.kind === 'slide') { add(kg, mid + m.by); reach = Math.max(reach, b.z1 + m.by); moved += kg; }
    // A door open square to the piece: its weight half its width in front of the face it hangs on.
    else if (m?.kind === 'swing') { add(kg, b.z1 + (b.x1 - b.x0) / 2); moved += kg; }
    else add(kg, mid);
  });
  for (const c of contents) {
    if (c.carried.kind !== 'drawer' || c.carried.drawer === undefined) continue;
    const d = make.drawers[c.carried.drawer], front = d ? boards[d.front] : undefined, back = d ? boards[d.back] : undefined, m = d ? motions[d.front] : null;
    if (front && back && m?.kind === 'slide') { add(c.kg, (front.z1 + back.z0) / 2 + m.by); moved += c.kg; }
  }
  if (reach > pivot) over += CLIMB_KG * (reach - pivot);
  if (holds <= 0) return [];
  const utilisation = over / holds;
  return [{ kind: 'tip-over', utilisation, measured: utilisation * 100, limit: 100, unit: '%', kg: moved + CLIMB_KG, wallFixed }];
}

/** Every load check of a piece. `weight` is what it weighs empty, and what stands on it. */
export function loadChecks(studioCtx: StudioContext, make: MakePiece, contents: readonly Content[], weight?: PieceWeight): LoadCheck[] {
  const own = weight ?? { kg: make.boards.reduce((s, _b, i) => s + weightAt(studioCtx, make, i), 0) };
  return [...shelfChecks(studioCtx, make, contents), ...fittingChecks(studioCtx, make, contents), ...hingeChecks(studioCtx, make),
    ...flapChecks(studioCtx, make), ...standingChecks(studioCtx, make, contents, own), ...tipOverCheck(studioCtx, make, contents)];
}
