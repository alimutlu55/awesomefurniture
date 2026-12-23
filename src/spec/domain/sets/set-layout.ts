import { shareMillimetres } from '../../../basics/domain/geometry/millimetres';
import { isPieceSlot, type FurnitureSet, type SetLeg, type SetPiece, type SetSlot } from './furniture-set';
import type { SpecStep } from '../design-spec';

/**
 * A set laid out in its own frame, before it stands anywhere: one footprint per piece. The frame's origin is the back
 * left corner of the first leg; x runs along that leg to the right, z out from its back towards its front, and a turn
 * is the angle a piece has in the scene (0: facing +z), as `unitAxes` reads it. Pure: the sizes a piece starts at and
 * the gap a corner needs come from the caller (the business's starting values and corner rules).
 */

/** What the caller knows of a piece: the size it starts at under the business, and the widths it may take; `panel`: how
 * thick its own end panel is (a kitchen unit's, `endPanelWidthOf`), for a side the set gives one with `true`; `strip`: how
 * wide a filler strip beside it is at a wall, none where it takes none. */
export interface SetPieceSize { readonly w: number; readonly d: number; readonly wRange: readonly [number, number]; readonly panel?: number | undefined; readonly strip?: number | undefined }

export interface SetSizes {
  /** The size a piece starts at, or why it cannot be had (not offered, unknown). */
  size(piece: SetPiece): SetPieceSize | string;
  /** The clear gap a return leg keeps from the front of the units it turns from at a blind corner: the business's corner
   * allowance (`cornerStrip`). Undefined where it states none: a set with a blind corner is then refused, never given one. */
  readonly cornerGap: number | undefined;
}

export type SetRow = 'floor' | 'top' | 'wall';

/** One piece where the set puts it: its centre, its turn and the width it takes. */
export interface LaidPiece {
  /** Where it is in the set: `legs[1].floor[2]`. */
  readonly path: string;
  readonly piece: SetPiece;
  readonly row: SetRow;
  readonly leg: number;
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  readonly w: number;
  readonly d: number;
  /** A kitchen unit's end panels on its own left and right, in cm, standing outside `w`. */
  readonly ends?: readonly [number, number] | undefined;
}

export interface SetProblem { readonly path: string; readonly message: string }

export type SetLayout = { readonly ok: true; readonly pieces: readonly LaidPiece[]; readonly lengths: readonly number[] }
  | { readonly ok: false; readonly problems: readonly SetProblem[] };

/** The aisle a facing leg keeps when its set does not say: the clear floor two people pass in. */
export const DEFAULT_AISLE = 120;

const round = (n: number) => Math.round(n * 10) / 10;
/** A centre: half a millimetre where a piece is an odd number of millimetres wide, so its edges stay on whole ones. */
const centre = (n: number) => Math.round(n * 100) / 100;
const widthOf = (piece: SetPiece): number | undefined => 'kitchen' in piece ? piece.kitchen.width : 'storage' in piece ? piece.storage.width : piece.wardrobe.width;
const depthOf = (piece: SetPiece): number | undefined => 'kitchen' in piece ? piece.kitchen.depth : 'storage' in piece ? piece.storage.depth : piece.wardrobe.depth;
/** A floor slot's size: a piece's starting size, or open floor's (no depth, its own widths). */
const slotSize = (slot: SetSlot, sizes: SetSizes): SetPieceSize | string =>
  isPieceSlot(slot) ? sizes.size(slot.piece) : { w: slot.open[0], d: 0, wRange: slot.open };
/** The width a floor slot asks for, if it fixes one. */
const slotWidth = (slot: SetSlot): number | undefined => isPieceSlot(slot) ? widthOf(slot.piece) : undefined;
/** The open floor a leg keeps at its ends (an open corner). */
const clearOf = (leg: SetLeg) => (leg.clear?.[0] ?? 0) + (leg.clear?.[1] ?? 0);
/** The end panels a kitchen unit has on its own left and right (Size's Left panel, Right panel), in cm: they stand outside
 * its width, so the slot is that much longer. */
function panelsOf(slot: SetSlot | { readonly piece: SetPiece }, size: SetPieceSize | string): readonly [number, number] {
  if (!('piece' in slot) || !('kitchen' in slot.piece) || typeof size === 'string') return [0, 0];
  const own = (side: number | true | undefined) => side === true ? size.panel ?? 0 : side ?? 0;
  return [own(slot.piece.kitchen.panels?.left), own(slot.piece.kitchen.panels?.right)];
}
const endsOf = (ends: readonly [number, number]) => ends[0] || ends[1] ? { ends } : {};
const panelWidth = (slot: SetSlot, size: SetPieceSize | string) => panelsOf(slot, size).reduce((a, b) => a + b, 0);

/** Where a leg starts, the way it runs and the way it faces, in the set's frame. */
interface LegFrame { readonly px: number; readonly pz: number; readonly rx: number; readonly rz: number; readonly turn: number }

/** The shortest and longest a leg's floor row can be: its fixed pieces at their width, its flex pieces within theirs. */
export function legRange(leg: SetLeg, sizes: SetSizes): [number, number] | string {
  let lo = clearOf(leg), hi = clearOf(leg);
  for (const slot of leg.floor) {
    const size = slotSize(slot, sizes);
    if (typeof size === 'string') return size;
    const w = slotWidth(slot) ?? size.w, panels = panelWidth(slot, size);
    lo += panels + (slot.flex ? size.wRange[0] : w);
    hi += panels + (slot.flex ? size.wRange[1] : w);
  }
  return [round(lo), round(hi)];
}

/**
 * Lays a set out. `lengths[i]`, where given, is how long leg i's floor row is: its flex pieces share what the fixed ones
 * leave, in whole millimetres, each within its own widths; a length the leg cannot make is refused with its range.
 * A leg turned at a corner starts the corner gap beyond the front of the first leg's end piece, so its side meets that
 * front as the corner rules ask (corner-widths.ts); a facing leg stands across its aisle.
 */
export function layoutSet(set: FurnitureSet, sizes: SetSizes, lengths: readonly (number | undefined)[] = []): SetLayout {
  const problems: SetProblem[] = [];
  if (!set.legs.length) return { ok: false, problems: [{ path: 'legs', message: 'A set has at least one leg.' }] };
  if (set.legs[0]!.turn) problems.push({ path: 'legs[0].turn', message: 'The first leg stands on the set\'s back line: it has no turn.' });
  if (set.legs.slice(1).some(leg => !leg.turn)) problems.push({ path: 'legs', message: 'Every leg after the first says how it turns.' });
  if (problems.length) return { ok: false, problems };

  // Each floor piece's width and depth: a fixed piece's own (the set's, else its starting size), flex ones shared out.
  const widths: number[][] = [], depths: number[][] = [], totals: number[] = [], panels: (readonly [number, number])[][] = [];
  set.legs.forEach((leg, l) => {
    const known = leg.floor.map(slot => slotSize(slot, sizes));
    known.forEach((size, k) => { if (typeof size === 'string') problems.push({ path: `legs[${l}].floor[${k}]`, message: size }); });
    if (problems.length) return;
    const own = known as SetPieceSize[];
    const fixed = leg.floor.map((slot, k) => slotWidth(slot) ?? own[k]!.w);
    const ends = leg.floor.map((slot, k) => panelsOf(slot, own[k]!)), endsSum = ends.reduce((sum, [a, b]) => sum + a + b, 0);
    panels.push(ends);
    const asked = lengths[l];
    let row = fixed;
    if (asked !== undefined) {
      const range = legRange(leg, sizes) as [number, number];
      if (asked < range[0] - .05 || asked > range[1] + .05) {
        problems.push({ path: `legs[${l}]`, message: range[0] === range[1] ? `This leg is ${range[0]} cm long.` : `This leg is ${range[0]}–${range[1]} cm long.` });
        return;
      }
      const flex = leg.floor.map((slot, k) => slot.flex ? k : -1).filter(k => k >= 0);
      const fixedSum = clearOf(leg) + endsSum + leg.floor.reduce((sum, slot, k) => sum + (slot.flex ? 0 : fixed[k]!), 0);
      row = shareFlex(asked - fixedSum, flex.map(k => own[k]!), fixed, flex);
    }
    widths.push(row);
    depths.push(leg.floor.map((slot, k) => (isPieceSlot(slot) ? depthOf(slot.piece) : undefined) ?? own[k]!.d));
    totals.push(round(clearOf(leg) + endsSum + row.reduce((a, b) => a + b, 0)));
  });
  if (problems.length) return { ok: false, problems };

  const first = { depths: depths[0]!, clear: set.legs[0]!.clear ?? [0, 0] }, length0 = totals[0]!;
  const blind = set.legs.findIndex(leg => (leg.turn === 'left' && first.clear[0] <= 0) || (leg.turn === 'right' && first.clear[1] <= 0));
  if (blind >= 0 && sizes.cornerGap === undefined) return { ok: false, problems: [{ path: `legs[${blind}]`, message: 'No corner allowance is set here, so a corner cannot be laid out.' }] };
  // A turned leg at an open end of the first starts in line with its front; at a blind end, the corner gap beyond the end
  // piece's front, so its side meets that front as the corner rules ask.
  const corner = (end: number, depth: number | undefined) => end > 0 ? Math.max(0, ...first.depths) : (depth ?? 0) + sizes.cornerGap!;
  const frames: LegFrame[] = set.legs.map((leg, l): LegFrame => {
    switch (leg.turn) {
      case 'left': return { px: 0, pz: corner(first.clear[0], first.depths[0]), rx: 0, rz: 1, turn: 90 };
      case 'right': return { px: length0, pz: corner(first.clear[1], first.depths.at(-1)), rx: 0, rz: 1, turn: -90 };
      case 'facing': {
        const back = Math.max(0, ...first.depths) + (leg.aisle ?? DEFAULT_AISLE) + Math.max(0, ...depths[l]!);
        return { px: 0, pz: back, rx: 1, rz: 0, turn: 180 };
      }
      default: return { px: 0, pz: 0, rx: 1, rz: 0, turn: 0 };
    }
  });

  const pieces: LaidPiece[] = [];
  set.legs.forEach((leg, l) => {
    const frame = frames[l]!, a = frame.turn * Math.PI / 180;
    // The piece's front direction at its turn (unitAxes' v).
    const vx = Math.sin(a), vz = Math.cos(a);
    const at = (s: number, w: number, d: number) => ({ x: centre(frame.px + frame.rx * (s + w / 2) + vx * d / 2), z: centre(frame.pz + frame.rz * (s + w / 2) + vz * d / 2) });
    // A turned leg runs out of the corner; a facing leg runs left to right as its pieces face it, so from the far end.
    const starts: number[] = [];
    // A piece's own left is at the leg's start where its right-hand axis (unitAxes' u) runs the way the leg does.
    const leftFirst = Math.cos(a) * frame.rx - Math.sin(a) * frame.rz > 0;
    let s = leg.clear?.[0] ?? 0;
    leg.floor.forEach((slot, k) => {
      const w = widths[l]![k]!, d = depths[l]![k]!, [left, right] = panels[l]![k]!, slotLength = left + w + right;
      const along = (leg.turn === 'facing' ? totals[l]! - s - slotLength : s) + (leftFirst ? left : right);
      starts.push(along);
      if (isPieceSlot(slot)) pieces.push({ path: `legs[${l}].floor[${k}]`, piece: withWidth(slot.piece, w, widthOf(slot.piece)), row: 'floor', leg: l, ...at(along, w, d), turn: frame.turn, w, d, ...endsOf([left, right]) });
      s += slotLength;
    });
    (leg.tops ?? []).forEach((top, k) => {
      const path = `legs[${l}].tops[${k}]`, host = pieces.find(p => p.path === `legs[${l}].floor[${top.on}]`);
      const size = sizes.size(top.piece);
      if (!host) return problems.push({ path: path + '.on', message: `There is no floor piece ${top.on} on this leg.` });
      if (typeof size === 'string') return problems.push({ path, message: size });
      const w = top.piece.kitchen.width ?? size.w, d = top.piece.kitchen.depth ?? size.d;
      const along = starts[top.on]! + (widths[l]![top.on]! - w) / 2;
      pieces.push({ path, piece: top.piece, row: 'top', leg: l, ...at(along, w, d), turn: frame.turn, w, d });
    });
    (leg.wall ?? []).forEach((slot, k) => {
      const path = `legs[${l}].wall[${k}]`, size = sizes.size(slot.piece);
      if (typeof size === 'string') return problems.push({ path, message: size });
      if (slot.over !== undefined && !leg.floor[slot.over]) return problems.push({ path: path + '.over', message: `There is no floor piece ${slot.over} on this leg.` });
      const hostWidth = slot.over !== undefined ? widths[l]![slot.over]! : undefined;
      const w = widthOf(slot.piece) ?? hostWidth ?? size.w, d = depthOf(slot.piece) ?? size.d;
      const from = slot.over !== undefined ? (leg.turn === 'facing' ? starts[slot.over]! + hostWidth! - w : starts[slot.over]!) : slot.at ?? 0;
      pieces.push({ path, piece: withWidth(slot.piece, w, widthOf(slot.piece)), row: 'wall', leg: l, ...at(from, w, d), turn: frame.turn, w, d, ...endsOf(panelsOf(slot, size)) });
    });
  });
  if (problems.length) return { ok: false, problems };
  return { ok: true, pieces, lengths: totals };
}

/** Flex widths: the leg's spare length shared in whole millimetres in proportion to each piece's starting width, then
 * moved off any piece past its own limits onto the others. */
function shareFlex(spare: number, flexSizes: readonly SetPieceSize[], fixed: readonly number[], flex: readonly number[]): number[] {
  const row = [...fixed];
  if (!flex.length) return row;
  let open = flex.map((k, i) => ({ k, size: flexSizes[i]! })), left = spare;
  for (let pass = 0; pass < flex.length && open.length; pass++) {
    const parts = shareMillimetres(Math.round(left * 10), open.map(o => o.size.w)).map(mm => mm / 10);
    const over = open.filter((o, i) => parts[i]! < o.size.wRange[0] || parts[i]! > o.size.wRange[1]);
    if (!over.length) { open.forEach((o, i) => { row[o.k] = parts[i]!; }); return row; }
    for (const o of over) {
      const i = open.indexOf(o), w = Math.min(o.size.wRange[1], Math.max(o.size.wRange[0], parts[i]!));
      row[o.k] = w; left -= w;
    }
    open = open.filter(o => !over.includes(o));
  }
  return row;
}

/** A piece with the width the layout gave it, written only where it differs from what the piece asks. */
function withWidth(piece: SetPiece, w: number, own: number | undefined): SetPiece {
  if (own === w) return piece;
  if ('kitchen' in piece) return { kitchen: { ...piece.kitchen, width: w } };
  if ('storage' in piece) return { storage: { ...piece.storage, width: w } };
  return { wardrobe: { ...piece.wardrobe, width: w } };
}

/** The plan a laid-out set takes in its own frame (x along its first leg, z out from its back): from its back left corner
 * to the far side and the far end of everything on the floor. */
export function setFootprint(pieces: readonly LaidPiece[]): { readonly width: number; readonly depth: number } {
  let width = 0, depth = 0;
  for (const p of pieces) {
    const across = p.turn % 180 === 0 ? p.w : p.d, deep = p.turn % 180 === 0 ? p.d : p.w;
    width = Math.max(width, p.x + across / 2);
    depth = Math.max(depth, p.z + deep / 2);
  }
  return { width, depth };
}

/** A laid-out set built the other way round (its other hand): every piece reflected across the set's middle, so a row
 * turned at the left end turns at the right one; the set keeps its plan, from its back left corner. A corner unit's blind
 * side follows from where the pieces then stand, as it does for any piece; a door the set hangs on one side (`door-hang`,
 * away from a tall neighbour or a wall) hangs on the other, as the reflected piece's neighbour is now on that side.
 * `length`: the first leg's, open floor at its ends included. */
export function mirroredLayout(pieces: readonly LaidPiece[], length = 0): LaidPiece[] {
  const width = Math.max(length, setFootprint(pieces.filter(p => p.row === 'floor').length ? pieces.filter(p => p.row === 'floor') : pieces).width);
  return pieces.map(p => ({ ...p, piece: mirroredPiece(p.piece), x: centre(width - p.x), turn: ((360 - p.turn) % 360 + 360) % 360,
    ...(p.ends ? { ends: [p.ends[1], p.ends[0]] as const } : {}) }));
}

const OTHER_SIDE: Readonly<Record<string, string>> = { left: 'right', right: 'left' };

/** A piece as its reflection is built: each `door-hang` step on the other side, and a kitchen unit's end panels. */
function mirroredPiece(piece: SetPiece): SetPiece {
  const flip = <T extends { readonly steps?: readonly SpecStep[] | undefined }>(spec: T): T => !spec.steps?.some(step => step.do === 'door-hang') ? spec
    : { ...spec, steps: spec.steps.map(step => step.do === 'door-hang' && typeof step['side'] === 'string' && step['side'] in OTHER_SIDE ? { ...step, side: OTHER_SIDE[step['side']]! } : step) };
  if ('kitchen' in piece) {
    const { panels, ...unit } = flip(piece.kitchen);
    return { kitchen: panels ? { ...unit, panels: { left: panels.right, right: panels.left } } : unit };
  }
  if ('storage' in piece) return { storage: flip(piece.storage) };
  return { wardrobe: flip(piece.wardrobe) };
}
