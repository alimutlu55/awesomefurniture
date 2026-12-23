import type { FrontOverlay, FrontStyle, LeafSettings } from '../wardrobe/front-settings';
import { DEFAULT_BOARD_MM } from '../make/board-stock';
import type { EditorDivider, EditorItem } from '../wardrobe/editor-design';
import type { Purpose } from '../wardrobe/purposes';
import type { PieceCorners } from '../wardrobe/shape/piece-corners';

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

/** Rounded to whole millimetres. */
export const mm = (cm: number) => Math.round(cm * 10) / 10 || 0;

export function newSketch(w: number, h: number, d: number): Sketch {
  return { version: SKETCH_VERSION, w: mm(w), h: mm(h), d: mm(d), root: EMPTY_CELL };
}

/** The tree with the node at `path` replaced. */
export function replaceAt(root: SketchNode, path: SketchPath, next: SketchNode): SketchNode {
  if (!path) return next;
  if (!isSplit(root)) return root;
  const [step, rest] = [path[0], path.slice(1)];
  return step === 'a' ? { ...root, a: replaceAt(root.a, rest, next) } : { ...root, b: replaceAt(root.b, rest, next) };
}

