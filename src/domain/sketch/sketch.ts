import { DEFAULT_BOARD_MM } from '../make/board-stock';
import { DEFAULT_PLINTH_CM, horizontalDividerUnderside } from '../wardrobe/carcass';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import type { EditorDesign, EditorDivider, EditorItem } from '../wardrobe/editor-design';
import { cableSetting, type CableBoard, type CableHole } from '../wardrobe/cable-hole';
import type { FrontOverlay, FrontStyle, LeafSettings } from '../wardrobe/front-styles';
import type { Purpose } from '../wardrobe/purposes';
import type { PieceCorners } from '../wardrobe/shape/piece-corners';
import type { StudioContext } from '../catalog/studio-context';

/**
 * A sketch: a piece of furniture drawn from the front, as a person draws it on paper. The frame (the carcass's outer
 * size), then boards that split it, each one across the whole space it is drawn in, then what each space holds and
 * whether it closes with a door. It is a tree of splits, the same way the carcass's boards divide it and its doors
 * (door-layout.ts `cabinetOpenings` walks the boards the same way), so a sketch becomes a design without guessing
 * (sketch-design.ts) and a design whose boards form such a tree reads back as a sketch.
 *
 * Centimetres, whole millimetres. Positions are a board's centre line in the carcass's clear interior: x from the inside
 * face of the left side, y from the top of the base board. Plain data: no DOM, no rendering.
 */

export const SKETCH_VERSION = 1;

/** What a space holds. Shelves and drawers are spread evenly over it; a rail hangs the tallest garments it allows;
 * `fittings` are any fittings the piece takes, each kept where it is placed (`items`), with any boards inside the space
 * that do not split it whole (`boards`: a piece from the editor, an upright under a shelf). */
export type SketchFill = 'empty' | 'shelves' | 'drawers' | 'rail' | 'fittings';
/** How a space closes: open, one leaf, or a pair of leaves meeting in the middle. */
export type SketchFront = 'open' | 'door' | 'pair';
export type SketchAxis = 'v' | 'h';

export interface SketchCell {
  readonly fill: SketchFill;
  /** How many shelves or drawers (fills that have a count). */
  readonly count?: number | undefined;
  /** What its shelves are for, where that is not what a new shelf of the piece is for: a piece built before its preset said
   * (cabinet-preset.ts `keeps`) or given another use. Carried through a redraw; a design spec's layout does not write it. */
  readonly purpose?: Purpose | undefined;
  readonly front: SketchFront;
  /** The side a single leaf hinges on; absent: the side nearer the piece's end. */
  readonly hinge?: 'left' | 'right' | undefined;
  /** A glazed or mirrored door (its leaves in the decor catalogue's glass or mirror); absent: the piece's front decor. */
  readonly glass?: SketchGlass | undefined;
  /** `open`: its bay has no floor board under it, down to the room's floor (wardrobe/open-floor.ts). Said by the space at
   * the foot of a bay; absent: it stands on its floor board. */
  readonly floor?: 'open' | undefined;
  /** The boards of its section with a cable hole (wardrobe/cable-hole.ts): the top over it, the back behind it. Said by one
   * space of the section; absent: none. */
  readonly cable?: readonly CableBoard[] | undefined;
  /** One door over several spaces: every space it covers names it by the same word. Absent: the space's own door. */
  readonly shared?: string | undefined;
  /** What a redrawn piece's door has that a sketch does not draw (its own style, handle, hinge, decor, type; by leaf where
   * a leaf has its own): carried through the drawing and hung again as it was. */
  readonly hung?: SketchHung | undefined;
  /** The fittings of a `fittings` space, bottom first. */
  readonly items?: readonly SketchItem[] | undefined;
  /** Boards of a `fittings` space that stand in it without splitting it whole, as the editor has them. */
  readonly boards?: readonly SketchBoard[] | undefined;
  /** Open spaces left around `boards`, each with its own fill (absent when none are filled). */
  readonly rooms?: readonly SketchRoom[] | undefined;
}

/** A door's settings kept through a redraw: the door's, and each of its leaves'. */
export interface SketchHung { readonly door?: LeafSettings | undefined; readonly leaves?: Readonly<Record<string, LeafSettings>> | undefined }

/** One open rectangular space left around partial boards inside a cell, measured from the cell's bottom-left. */
export interface SketchRoom {
  readonly index?: number | undefined;
  readonly rect: SketchRect;
  readonly fill: SketchFill;
  readonly count?: number | undefined;
  readonly items?: readonly SketchItem[] | undefined;
}

/** A board kept in its space as the editor has it (a divider), every position measured from the space's bottom left. */
export type SketchBoard = Omit<EditorDivider, 'id' | 'i'>;

/** A fitting as it is placed in its space: `y` up from the space's floor; `x` in from its left and `w` its width only when
 * it is narrower than the space (otherwise it spans it). Every other setting of the fitting (purpose, front, tiers...) is
 * kept as the editor has it. */
export type SketchItem = Omit<EditorItem, 'id' | 'x' | 'y' | 'w' | 'ax'> & {
  readonly y: number;
  readonly x?: number | undefined;
  readonly w?: number | undefined;
};

export type SketchGlass = 'glass' | 'mirror';

/** A board across a space: upright (`v`) or flat (`h`), its centre line `at`; `a` is left of it or below, `b` right or above. */
export interface SketchSplit {
  readonly axis: SketchAxis;
  readonly at: number;
  /** A board across of its own thickness (mm), thicker than the piece's shelves where it spans further than they may
   * (D2: a dressing unit's shelf over its rail); absent: the piece's shelf thickness. Only a board across (`h`). */
  readonly thicknessMm?: number | undefined;
  readonly a: SketchNode;
  readonly b: SketchNode;
}

export type SketchNode = SketchCell | SketchSplit;

export interface Sketch {
  readonly version: typeof SKETCH_VERSION;
  /** Outer size of the carcass. */
  readonly w: number;
  readonly h: number;
  readonly d: number;
  readonly root: SketchNode;
  /** How the fronts are made and hung (FRONT_STYLES, FRONT_OVERLAYS); absent keeps the piece's own. */
  readonly fronts?: { readonly style?: FrontStyle | undefined; readonly overlay?: FrontOverlay | undefined } | undefined;
  /** The storage piece preset the sketch is a piece of (a storage template's); absent for a wardrobe. A new piece is made
   * from it (B75); a redrawn piece keeps its own. */
  readonly preset?: string | undefined;
  /** The frame's rounded corners, by frame corner (piece-corners.ts): one leg and curve, and which corners. Absent: square.
   * Kept by every edit and read from and into the piece as it is (sketch-corners.ts). */
  readonly corners?: PieceCorners | undefined;
}

/** A clear rectangle in the interior: faces of boards, not centre lines. */
export interface SketchRect { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }
/** Where a node is in the tree: 'a' and 'b' from the root ('' is the root). */
export type SketchPath = string;

export const isSplit = (node: SketchNode): node is SketchSplit => 'axis' in node;
export const EMPTY_CELL: SketchCell = { fill: 'empty', front: 'open' };
export const SKETCH_BOARD = DEFAULT_BOARD_MM / 10;

/** The editor's own geometry rules for a design (read afresh on every call, so it follows the design as it is filled). */
export const sketchGeometry = (studioCtx: StudioContext, design: EditorDesign) => createWardrobeGeometry(studioCtx, () => ({ ...design, sel: 0, item: -1, divider: -1, space: null }));

/** Rounded to whole millimetres. */
export const mm = (cm: number) => Math.round(cm * 10) / 10 || 0;

/** How far up and across what a space keeps reaches: its fittings' tops and its boards' far faces and ends. */
export function keptReach(cell: SketchCell, thickness = SKETCH_BOARD, shelfThickness = thickness): { top: number; right: number } {
  let top = 0, right = 0;
  for (const it of cell.items ?? []) { top = Math.max(top, it.y + it.h); right = Math.max(right, (it.x ?? 0) + (it.w ?? 0)); }
  for (const b of cell.boards ?? []) {
    if (b.orientation === 'horizontal') { top = Math.max(top, horizontalDividerUnderside(b.y ?? 0) + shelfThickness); right = Math.max(right, b.x1 ?? 0); }
    else { top = Math.max(top, b.want ?? b.y1 ?? 0); right = Math.max(right, (b.x ?? 0) + thickness / 2); }
  }
  return { top: mm(top), right: mm(right) };
}

export function newSketch(w: number, h: number, d: number): Sketch {
  return { version: SKETCH_VERSION, w: mm(w), h: mm(h), d: mm(d), root: EMPTY_CELL };
}

/** The carcass's clear interior: inside its sides, above its base board on the plinth `plinth` high, below its top. */
export function sketchInterior(s: Pick<Sketch, 'w' | 'h'>, thickness = SKETCH_BOARD, plinth = DEFAULT_PLINTH_CM): {
  readonly W: number; readonly H: number; readonly floor: number;
} {
  const floor = plinth;
  return { W: mm(s.w - 2 * thickness), H: mm(s.h - floor - 2 * thickness), floor };
}

export const interiorRect = (s: Pick<Sketch, 'w' | 'h'>, thickness = SKETCH_BOARD, plinth = DEFAULT_PLINTH_CM): SketchRect => {
  const { W, H } = sketchInterior(s, thickness, plinth);
  return { x0: 0, x1: W, y0: 0, y1: H };
};

/**
 * The room a space's own fills are set out in: the space itself, and under a rounded top corner only up to where the
 * corner starts to curve. A drawer, a shelf board and a rail need a straight side to stand on: none of them is built
 * through the curve, and what is left under it stays open. `rect` in the interior's coordinates (interiorRect).
 */
export function fillRoom(s: Pick<Sketch, 'w' | 'h' | 'corners'>, rect: SketchRect, thickness = SKETCH_BOARD, plinth = DEFAULT_PLINTH_CM): SketchRect {
  const corners = s.corners, leg = (corners?.r ?? 0) - thickness;
  if (!corners || leg <= 0) return rect;
  const { W, H } = sketchInterior(s, thickness, plinth), springs = mm(H - leg);
  const under = !!corners.topLeft && rect.x0 < leg - 1e-6 || !!corners.topRight && rect.x1 > W - leg + 1e-6;
  return under && rect.y1 > springs ? { ...rect, y1: Math.max(rect.y0, springs) } : rect;
}

/** The two parts of a rectangle either side of a board's centre line. */
/** A board across's own thickness (cm), where it has one. */
export const ownThickness = (node: SketchSplit): number | undefined => node.axis === 'h' && node.thicknessMm !== undefined ? node.thicknessMm / 10 : undefined;

export function splitRect(r: SketchRect, axis: SketchAxis, at: number, thickness = SKETCH_BOARD): [SketchRect, SketchRect] {
  const t = thickness / 2;
  return axis === 'v'
    ? [{ ...r, x1: mm(at - t) }, { ...r, x0: mm(at + t) }]
    : [{ ...r, y1: mm(at - t) }, { ...r, y0: mm(at + t) }];
}

export interface PlacedCell { readonly path: SketchPath; readonly cell: SketchCell; readonly rect: SketchRect }
export interface PlacedBoard { readonly path: SketchPath; readonly split: SketchSplit; readonly rect: SketchRect }

/** Every space with its clear rectangle, and every board with the rectangle it divides, in tree order. */
export function layoutSketch(s: Sketch, thickness = SKETCH_BOARD, shelfThickness = thickness, plinth = DEFAULT_PLINTH_CM): {
  cells: PlacedCell[]; boards: PlacedBoard[];
} {
  const cells: PlacedCell[] = [], boards: PlacedBoard[] = [];
  const visit = (node: SketchNode, rect: SketchRect, path: SketchPath) => {
    if (!isSplit(node)) { cells.push({ path, cell: node, rect }); return; }
    boards.push({ path, split: node, rect });
    const [a, b] = splitRect(rect, node.axis, node.at, node.axis === 'h' ? ownThickness(node) ?? shelfThickness : thickness);
    visit(node.a, a, path + 'a');
    visit(node.b, b, path + 'b');
  };
  visit(s.root, interiorRect(s, thickness, plinth), '');
  return { cells, boards };
}

/** The spaces at the foot of a bay, each with its bay: the ones whose floor board can be left out. */
export function footCells(s: Sketch, thickness = SKETCH_BOARD, plinth = DEFAULT_PLINTH_CM): (PlacedCell & { readonly bay: number })[] {
  const bays = sketchBays(s, thickness);
  return layoutSketch(s, thickness, thickness, plinth).cells.flatMap(c => {
    const bay = c.rect.y0 > 0 ? -1 : bays.findIndex(b => Math.abs(b.x0 - c.rect.x0) < .01 && Math.abs(b.x1 - c.rect.x1) < .01);
    return bay < 0 ? [] : [{ ...c, bay }];
  });
}
/** The bays a sketch leaves open to the floor, as the design keeps them; nothing when each has its floor board. */
export function openBays(s: Sketch, thickness = SKETCH_BOARD, plinth = DEFAULT_PLINTH_CM): number[] | undefined {
  const open = footCells(s, thickness, plinth).filter(c => c.cell.floor === 'open').map(c => c.bay);
  return open.length ? open : undefined;
}

/** The tree with the node at `path` replaced. */
export function replaceAt(root: SketchNode, path: SketchPath, next: SketchNode): SketchNode {
  if (!path) return next;
  if (!isSplit(root)) return root;
  const [step, rest] = [path[0], path.slice(1)];
  return step === 'a' ? { ...root, a: replaceAt(root.a, rest, next) } : { ...root, b: replaceAt(root.b, rest, next) };
}

/** The uprights that run the whole height from the root down: they part the piece into its bays, left to right. */
export function sketchBays(s: Sketch, thickness = SKETCH_BOARD): { node: SketchNode; path: SketchPath; x0: number; x1: number }[] {
  const { W } = sketchInterior(s, thickness), out: { node: SketchNode; path: SketchPath; x0: number; x1: number }[] = [];
  const visit = (node: SketchNode, path: SketchPath, x0: number, x1: number) => {
    if (isSplit(node) && node.axis === 'v') {
      visit(node.a, path + 'a', x0, mm(node.at - thickness / 2));
      visit(node.b, path + 'b', mm(node.at + thickness / 2), x1);
    } else out.push({ node, path, x0, x1 });
  };
  visit(s.root, '', 0, W);
  return out;
}

/** The cable holes of a sketch's sections, as the design keeps them; nothing when none has one. */
export function sketchCables(s: Sketch): CableHole[] | undefined {
  const said = (node: SketchNode): readonly CableBoard[] => isSplit(node) ? [...said(node.a), ...said(node.b)] : node.cable ?? [];
  const bays = sketchBays(s);
  return cableSetting(bays.length, bays.flatMap(({ node }, bay) => said(node).map(board => ({ bay, in: board }))));
}
/** A sketch's tree with these cable holes, each section's said by the space at its foot, on its left. */
export function withSketchCables(s: Sketch, holes: readonly CableHole[]): SketchNode {
  return sketchBays(s).reduce((root, { node, path }, bay) => {
    const cable = holes.filter(hole => hole.bay === bay).map(hole => hole.in);
    let foot = node, at = path;
    while (isSplit(foot)) { foot = foot.a; at += 'a'; }
    return cable.length ? replaceAt(root, at, { ...foot, cable }) : root;
  }, s.root);
}
