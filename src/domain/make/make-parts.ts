import { derivedFor } from '../drawings/derive-once';
import type { PaxLayout } from './pax-assembly';
import type { Board, BoardStock } from '../drawings/cabinet-boards';
import { overallSize } from '../drawings/overall-size';
import { type DrawingInput, type PlacedPiece, placePieces } from '../drawings/room-pieces';
import { stripOnSite } from '../drawings/strip-boards';
import { pieceBoards } from '../drawings/unit-detail';
import { resolveMaterials } from '../materials/configured-materials';
import { boardStock } from '../materials/material-stocks';
import { hardware as hardwareEntry } from '../hardware/hardware-registry';
import { boreableCm } from '../materials/substrate';
import type { EditorDesign } from '../wardrobe/editor-design';
import { assemblySteps, buyList, drillingChecks, drillingSignature, type BuyLine, type Finding, type Step } from './make-assembly';
import { type Construction, constructionOf } from './make-construction';
import { frontHardware } from './make-hardware';
import { frontMotions, type Motion } from './front-motions';
import { workingMotions } from './front-mechanism';
import { slidingTrackGrooves } from './make-sliding';
import { slidingAssembly, type SlidingAssembly } from './sliding-film';
import { type DrawerBox, drawerBoxes, drawerBoxJoints } from './drawer-box';
import { insertBoards } from './drawer-insert-boards';
import { drawerBoxMethod } from './drawer-box-corners';
import type { HardwareVariantSpec } from '../hardware/hardware-types';
import { runnerGeometry, runnerProduct } from '../hardware/piece-runner';
import { fixingScrews } from './make-fixings';
import { backFixing, findJoints, type Fitting, type Groove, type Hole, jointFittings } from './make-joints';
import { type BuildSequence, buildSequence, chooseConnectors, type JointChoice, stageOrder } from './make-sequence';
import { cutSizeFromBanding, edgesSaid, pieceBanding, resolveBanding, type EdgeBandMap } from '../factory/part-edges';
import { edgePreMillOf } from './stock-sheet';
import { stripJoints } from './strip-joints';
import { plinthOf } from '../wardrobe/carcass';

import type { StudioContext } from '../catalog/studio-context';
/**
 * Make: one piece of furniture taken down to the boards it is cut from. Every board comes from `cabinetBoards` (through
 * `pieceBoards`), the same list the cutting list and the manufacturing check use, so a part on screen is a line on paper.
 * Centimetres throughout, in the piece's own frame: x from its left face, y up from the floor, z from its back.
 */

/** One part: identical boards counted together under one number, in the order the piece is built from them. */
export interface MakePart {
  readonly n: number;
  /** Its name, and a front's made style where it has one (Door, Shaker 80/8). */
  readonly name: string;
  readonly stock: BoardStock;
  readonly cut: Board['cut'];
  readonly edges: string;
  /** Physical per-edge banding resolved against the part's decor catalog entry (factory/part-edges.ts). */
  readonly banding: EdgeBandMap;
  /** The decor it is cut from: its own (a drawer front), else the piece's front, back or carcass decor. */
  readonly decorId: string;
  readonly note?: string | undefined;
  readonly boards: readonly Board[];
  /** Where its boards are in the piece's board list (holes, grooves and fittings name boards by this index). */
  readonly ids: readonly number[];
}
/** What is still cut away on site from a part as it leaves the workshop (a filler strip's edge at the wall), in words that go
 * wherever its cut size does; none for a part that is made to size. */
export const cutOnSite = ({ boards: [board] }: Pick<MakePart, 'boards'>) => board!.strip && stripOnSite(board!.strip);
/** What a part's drawing says under its sizes: what is still cut on site, or the corner cut out round the skirting. */
export const partSays = (part: Pick<MakePart, 'boards' | 'note'>) => part.boards[0]!.notch ? part.note : cutOnSite(part);
export interface MakePiece {
  /** Optional purchased-kit installation viewed separately from this project's fabrication. */
  readonly pax?: PaxLayout;
  readonly sliding?: SlidingAssembly | undefined;
  /** The product its drawers run on (piece-runner.ts). */
  readonly runner: HardwareVariantSpec;
  readonly piece: PlacedPiece;
  readonly parts: readonly MakePart[];
  readonly size: { readonly w: number; readonly h: number; readonly d: number };
  /** Its size over all, where its top stands out past it (drawings/overall-size.ts); read by `overallOf`. */
  readonly overall?: MakePiece['size'] | undefined;
  /** Every board: the cutting list's, then the drawer boxes Make adds, then what stands in them (their inserts). */
  readonly boards: readonly Board[];
  readonly construction: Construction;
  readonly holes: readonly Hole[];
  readonly grooves: readonly Groove[];
  readonly fittings: readonly Fitting[];
  readonly steps: readonly Step[];
  readonly buy: readonly BuyLine[];
  readonly findings: readonly Finding[];
  /** How each board moves when the piece is opened (doors swing, drawers slide); null: it stays. A front moves only on its
   * mechanism (front-mechanism.ts): one with none stays shut. */
  readonly motions: readonly (Motion | null)[];
  /** How each board would move as designed, mechanism or not: `motions` less the fronts nothing moves. */
  readonly opens: readonly (Motion | null)[];
  /** Every drawer: the boards its box is made of (drawer-box.ts). */
  readonly drawers: readonly DrawerBox[];
  /** The order it is built in: each board's stage and place (make-sequence.ts). */
  readonly sequence: BuildSequence;
  /** The connector chosen for each carcass joint in that order, and how it goes in. */
  readonly joints: readonly JointChoice[];
}

/** The decor a board is cut from. A board of the carcass's material is cut from its stock in the board's own thickness: a
 * 25 mm shelf of an 18 mm piece is the same decor's 25 mm board (`boardStock`). */
export function decorOf(studioCtx: StudioContext, b: Board, design: EditorDesign): string {
  if (b.decorId) return b.decorId;
  const m = resolveMaterials(design);
  if (b.stock === 'door' || b.stock === 'front') return m.frontDecorId;
  if (b.stock === 'back' && m.backingDecorId) return m.backingDecorId;
  return boardStock(studioCtx, m.carcassDecorId, Math.round(b.cut.thickness * 10));
}

/** What makes two boards the same part: name, style, stock, exact cutting size, banding, decor, the shape of a
 * sloped outline (taken from its own corner, so a left and a right side under a slope stay apart), and its drilling. */
// Collapse binary arithmetic noise only (about 1e-10 mm at furniture scale); never quantize to a manufacturing grid.
const identityNumber = (n: number) => Number(n.toPrecision(12));

function sameness(b: Board, decor: string, drilling: string): string {
  const x = b.outline ? Math.min(...b.outline.map(p => p.x)) : 0, y = b.outline ? Math.min(...b.outline.map(p => p.y)) : 0;
  const outline = b.outline ? b.outline.map(p => identityNumber(p.x - x) + ',' + identityNumber(p.y - y)).join(' ') : '';
  const machining = b.machining?.map(m => ({ ...m, z0: identityNumber(m.z0-b.z0), z1: identityNumber(m.z1-b.z0),
    outline: m.outline.map(p => ({x:identityNumber(p.x-b.x0),y:identityNumber(p.y-b.y0)})) }));
  return [b.name, b.styleLabel ?? '', b.stock, identityNumber(b.cut.length), identityNumber(b.cut.width), identityNumber(b.cut.thickness),
    edgesSaid(b), decor, b.styleKey ?? '', outline, drilling, JSON.stringify(machining), JSON.stringify(b.contour ?? null), JSON.stringify(b.notch ?? null),
    b.form ? `${b.form.corner}:${b.form.curve}:${b.form.r}` : '', ...(b.profile ? [JSON.stringify(b.profile)] : [])].join('|');
}

/** The boards of a piece as numbered parts. Numbers follow the order the boards are built in (`cabinetBoards`); boards
 * drilled differently (a left and a right side) are different parts. */
export function makeParts(studioCtx: StudioContext, boards: readonly Board[], design: EditorDesign, holes: readonly Hole[] = []): MakePart[] {
  const groups = new Map<string, { decor: string; boards: Board[]; ids: number[] }>();
  boards.forEach((b, i) => {
    const decor = decorOf(studioCtx, b, design), key = sameness(b, decor, drillingSignature(b, holes.filter(h => h.board === i))), group = groups.get(key);
    if (group) { group.boards.push(b); group.ids.push(i); } else groups.set(key, { decor, boards: [b], ids: [i] });
  });
  // The piece's edgebander pre-mills each banded edge (stock-parameters.ts): Make's cut sizes take it, as the job's do.
  const preMill = pieceBanding(edgePreMillOf(design), {});
  return [...groups.values()].map((g, i) => {
    const b = g.boards[0]!;
    return {
      n: i + 1, name: b.styleLabel ? `${b.name}, ${b.styleLabel}` : b.name, stock: b.stock, cut: b.cut, edges: b.edges,
      banding: resolveBanding(studioCtx, b, g.decor, preMill), decorId: g.decor, note: b.note, boards: g.boards, ids: g.ids,
    };
  });
}

/** The piece with id `id` in a design, taken apart; null when it has no boards (a sink or hob) or does not exist. */
export function makePiece(studioCtx: StudioContext, input: DrawingInput, id: number): MakePiece | null {
  const pieces = placePieces(studioCtx, input), piece = pieces.find(p => p.id === id);
  if (!piece) return null;
  return makePlacedPiece(studioCtx, piece, pieces);
}

export function makePlacedPiece(studioCtx: StudioContext, piece: PlacedPiece, pieces?: readonly PlacedPiece[]): MakePiece | null {
  // Once in a pass over the scene (derive-once.ts): the cutting list, the check's rules and the engine read one Make.
  return pieces ? derivedFor('make', piece, pieces, () => makeOf(studioCtx, piece, pieces)) : makeOf(studioCtx, piece, [piece]);
}

function makeOf(studioCtx: StudioContext, piece: PlacedPiece, pieces: readonly PlacedPiece[]): MakePiece | null {
  const cut = pieceBoards(studioCtx, piece, pieces);
  if (!cut.length) return null;
  const boxed = [...cut, ...drawerBoxes(studioCtx, piece, cut)], boards = [...boxed, ...insertBoards(studioCtx, piece.design, boxed)], construction = constructionOf(piece.design), runner = runnerProduct(studioCtx, piece.design);
  // A drawer box is joined its own way (drawer-box.ts), whatever joints the carcass has.
  const box = drawerBoxJoints(runnerGeometry(runner), boards, drawerBoxMethod(piece.design)), members = new Set(box.drawers.flatMap(d => [d.front, ...d.sides, d.back, d.bottom]));
  const carcass = findJoints(boards).filter(j => !(members.has(j.face) && members.has(j.edge)));
  // The order it is built in, and the connector each joint can be made with in that order (make-sequence.ts).
  const sliding = slidingAssembly(studioCtx, piece.design, boards);
  const slidingBoards = new Set(sliding?.leaves.flatMap(l => l.boards));
  const planned = buildSequence(boards, carcass, box.drawers, construction, slidingBoards), choices = chooseConnectors(boards, carcass, planned, construction);
  const chosen = new Map(choices.map(c => [c.joint, c.system]));
  // A sliding front's tracks are let into grooves in the top and base: the connectors there keep clear of them.
  const tracks = slidingTrackGrooves(studioCtx, piece, boards);
  // Where the hardware goes with no joint in its way, worked out only when a slot asks.
  let free: readonly Hole[] | undefined;
  const hardwarePlaces = () => free ??= frontHardware(studioCtx, piece, pieces, boards, box.holes).holes;
  const joints = jointFittings(boards, carcass, construction, j => chosen.get(j), tracks, hardwarePlaces);
  const back = backFixing(boards, construction);
  // The fittings in one list: the carcass joints, the back's, the drawer boxes', then the hardware; holes name them by place.
  const before = joints.fittings.length + back.fittings.length, shift = before + box.fittings.length;
  const hardware = frontHardware(studioCtx, piece, pieces, boards, [...joints.holes, ...box.holes]);
  const held = [...joints.fittings, ...back.fittings, ...box.fittings, ...hardware.fittings];
  const drilled = [...joints.holes, ...box.holes.map(h => h.of === undefined ? h : { ...h, of: h.of + before }), ...hardware.holes.map(h => h.of === undefined ? h : { ...h, of: h.of + shift })];
  // The screws each piece of hardware is held by, after the hardware itself (make-fixings.ts).
  const carcassFittings = [...held, ...fixingScrews(boards, held, drilled)];
  // The filler strips go on last, their screws where the rest leaves room to drive them from inside (strip-joints.ts).
  const strips = stripJoints(boards, carcassFittings, drilled, [...tracks, ...box.grooves], members, plinthOf(piece.design));
  const fittings = [...carcassFittings, ...strips.fittings];
  const sequence = { ...planned, stages: stageOrder(construction, new Set([...fittings.map(f => hardwareEntry(f.kind)?.assembly.stage), ...boards.map(b => b.clipped)])) };
  // A box's hook hole and pin holes are its runner pair's.
  const runnerOf = (board: number) => {
    const d = box.drawers.find(q => [q.back, q.bottom].includes(board));
    return d ? fittings.findIndex(f => f.runner?.moving.includes(d.sides[0])) : -1;
  };
  const holes = [...joints.holes,
    ...box.holes.map(h => h.of !== undefined ? { ...h, of: h.of + before } : h.kind === 'runner' && runnerOf(h.board) >= 0 ? { ...h, of: runnerOf(h.board) } : h),
    ...hardware.holes.map(h => h.of === undefined ? h : { ...h, of: h.of + shift }), ...strips.holes];
  const { w, h, d } = piece.design, overall = overallSize(studioCtx, piece.design);
  return {
    piece, parts: makeParts(studioCtx, boards, piece.design, holes), size: { w, h, d }, ...(overall.w > w || overall.d > d ? { overall } : {}),
    boards, construction, holes, grooves: [...back.grooves, ...box.grooves, ...hardware.grooves], fittings,
    steps: assemblySteps(boards, fittings, sequence, box.drawers), buy: buyList(fittings),
    // A bore is checked against what can be bored: a mirror door's carrier, not its glass (substrate.ts boreableCm).
    findings: drillingChecks(boards, holes, tracks, b => boreableCm(studioCtx, decorOf(studioCtx, b, piece.design), b.cut.thickness) * 10),
    ...(opens => ({ opens, motions: workingMotions(boards, opens, fittings, box.drawers).motions }))(frontMotions(studioCtx, piece, pieces, boards, box.drawers)),
    drawers: box.drawers, sequence, joints: choices, sliding, runner,
  };
}

/** How many long and short edges are banded, from the cutting list's code (L1, L2 W2, L1 W2, —). */
export function bandedEdges(code: string): { long: number; short: number } {
  const long = /L(\d)/.exec(code), short = /W(\d)/.exec(code);
  return { long: long ? Number(long[1]) : 0, short: short ? Number(short[1]) : 0 };
}

/** The size to cut a part so that, with edge banding applied to its banded edges, it finishes at its exact size.
 *  Pass a number `bandMm` to override every banded edge with that thickness; pass `'catalog'` (or omit) to use each
 *  edge's resolved catalog `EdgeBandSpec` (thickness and pre-milling allowance). Centimetres. */
export function cutWithBand(
  studioCtx: StudioContext,
  part: Pick<MakePart, 'cut' | 'edges'> & { readonly banding?: EdgeBandMap | undefined; readonly decorId?: string | undefined }, bandMm?: number | 'catalog',
): Board['cut'] {
  if (typeof bandMm === 'number') {
    const banding = resolveBanding(studioCtx, part, part.decorId, bandMm);
    return cutSizeFromBanding(part.cut, banding);
  }
  const banding = part.banding ?? resolveBanding(studioCtx, part, part.decorId);
  return cutSizeFromBanding(part.cut, banding);
}
