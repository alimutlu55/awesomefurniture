import { PANEL } from '../wardrobe/catalog.js';
import { plinthOf } from '../wardrobe/carcass';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import type { EditorDesign } from '../wardrobe/editor-design';

/**
 * A sketch: a piece of furniture drawn from the front, as a person draws it on paper. The frame (the carcass's outer
 * size), then boards that split it, each one across the whole space it is drawn in, then what each space holds and
 * whether it closes with a door. It is a tree of splits, the same way the carcass's boards divide it and its doors
 * (door-layout.ts `cabinetDoorAreas` walks the boards the same way), so a sketch becomes a design without guessing
 * (sketch-design.ts) and a design whose boards form such a tree reads back as a sketch.
 *
 * Centimetres, whole millimetres. Positions are a board's centre line in the carcass's clear interior: x from the inside
 * face of the left side, y from the top of the base board. Plain data: no DOM, no rendering.
 */

export const SKETCH_VERSION = 1;

/** What a space holds. Shelves and drawers are spread evenly over it; a rail hangs the tallest garments it allows. */
export type SketchFill = 'empty' | 'shelves' | 'drawers' | 'rail';
/** How a space closes: open, one leaf, or a pair of leaves meeting in the middle. */
export type SketchFront = 'open' | 'door' | 'pair';
export type SketchAxis = 'v' | 'h';

export interface SketchCell {
  readonly fill: SketchFill;
  /** How many shelves or drawers (fills that have a count). */
  readonly count?: number | undefined;
  readonly front: SketchFront;
  /** The side a single leaf hinges on; absent: the side nearer the piece's end. */
  readonly hinge?: 'left' | 'right' | undefined;
}

/** A board across a space: upright (`v`) or flat (`h`), its centre line `at`; `a` is left of it or below, `b` right or above. */
export interface SketchSplit {
  readonly axis: SketchAxis;
  readonly at: number;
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
}

/** A clear rectangle in the interior: faces of boards, not centre lines. */
export interface SketchRect { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }
/** Where a node is in the tree: 'a' and 'b' from the root ('' is the root). */
export type SketchPath = string;

export const isSplit = (node: SketchNode): node is SketchSplit => 'axis' in node;
export const EMPTY_CELL: SketchCell = { fill: 'empty', front: 'open' };
export const SKETCH_BOARD = PANEL;

/** The editor's own geometry rules for a design (read afresh on every call, so it follows the design as it is filled). */
export const sketchGeometry = (design: EditorDesign) => createWardrobeGeometry(() => ({ ...design, sel: 0, item: -1, divider: -1, space: null }));

/** Rounded to whole millimetres. */
export const mm = (cm: number) => Math.round(cm * 10) / 10;

export function newSketch(w: number, h: number, d: number): Sketch {
  return { version: SKETCH_VERSION, w: mm(w), h: mm(h), d: mm(d), root: EMPTY_CELL };
}

/** The carcass's clear interior: inside its sides, above its base board on the plinth, below its top. */
export function sketchInterior(s: Pick<Sketch, 'w' | 'h'>): { readonly W: number; readonly H: number; readonly floor: number } {
  const floor = plinthOf({});
  return { W: mm(s.w - 2 * PANEL), H: mm(s.h - floor - 2 * PANEL), floor };
}

export const interiorRect = (s: Pick<Sketch, 'w' | 'h'>): SketchRect => {
  const { W, H } = sketchInterior(s);
  return { x0: 0, x1: W, y0: 0, y1: H };
};

/** The two parts of a rectangle either side of a board's centre line. */
export function splitRect(r: SketchRect, axis: SketchAxis, at: number): [SketchRect, SketchRect] {
  const t = SKETCH_BOARD / 2;
  return axis === 'v'
    ? [{ ...r, x1: mm(at - t) }, { ...r, x0: mm(at + t) }]
    : [{ ...r, y1: mm(at - t) }, { ...r, y0: mm(at + t) }];
}

export interface PlacedCell { readonly path: SketchPath; readonly cell: SketchCell; readonly rect: SketchRect }
export interface PlacedBoard { readonly path: SketchPath; readonly split: SketchSplit; readonly rect: SketchRect }

/** Every space with its clear rectangle, and every board with the rectangle it divides, in tree order. */
export function layoutSketch(s: Sketch): { cells: PlacedCell[]; boards: PlacedBoard[] } {
  const cells: PlacedCell[] = [], boards: PlacedBoard[] = [];
  const visit = (node: SketchNode, rect: SketchRect, path: SketchPath) => {
    if (!isSplit(node)) { cells.push({ path, cell: node, rect }); return; }
    boards.push({ path, split: node, rect });
    const [a, b] = splitRect(rect, node.axis, node.at);
    visit(node.a, a, path + 'a');
    visit(node.b, b, path + 'b');
  };
  visit(s.root, interiorRect(s), '');
  return { cells, boards };
}

export function nodeAt(root: SketchNode, path: SketchPath): SketchNode | undefined {
  let node: SketchNode | undefined = root;
  for (const step of path) node = node && isSplit(node) ? (step === 'a' ? node.a : node.b) : undefined;
  return node;
}

/** The tree with the node at `path` replaced. */
export function replaceAt(root: SketchNode, path: SketchPath, next: SketchNode): SketchNode {
  if (!path) return next;
  if (!isSplit(root)) return root;
  const [step, rest] = [path[0], path.slice(1)];
  return step === 'a' ? { ...root, a: replaceAt(root.a, rest, next) } : { ...root, b: replaceAt(root.b, rest, next) };
}

const inside = (r: SketchRect, x: number, y: number) => x >= r.x0 - 1e-6 && x <= r.x1 + 1e-6 && y >= r.y0 - 1e-6 && y <= r.y1 + 1e-6;

/** The space under a point of the interior, if it is not on a board. */
export const cellAt = (s: Sketch, x: number, y: number): PlacedCell | undefined => layoutSketch(s).cells.find(c => inside(c.rect, x, y));

/** The board nearest a point, within `reach` of its centre line and along its length. */
export function boardNear(s: Sketch, x: number, y: number, reach: number): PlacedBoard | undefined {
  let best: PlacedBoard | undefined, bestGap = reach;
  for (const b of layoutSketch(s).boards) {
    const { rect: r, split } = b;
    const along = split.axis === 'v' ? y >= r.y0 - reach && y <= r.y1 + reach : x >= r.x0 - reach && x <= r.x1 + reach;
    const gap = Math.abs((split.axis === 'v' ? x : y) - split.at);
    if (along && gap <= bestGap) { best = b; bestGap = gap; }
  }
  return best;
}

/** The uprights that run the whole height from the root down: they part the piece into its bays, left to right. */
export function sketchBays(s: Sketch): { node: SketchNode; path: SketchPath; x0: number; x1: number }[] {
  const { W } = sketchInterior(s), out: { node: SketchNode; path: SketchPath; x0: number; x1: number }[] = [];
  const visit = (node: SketchNode, path: SketchPath, x0: number, x1: number) => {
    if (isSplit(node) && node.axis === 'v') {
      visit(node.a, path + 'a', x0, mm(node.at - SKETCH_BOARD / 2));
      visit(node.b, path + 'b', mm(node.at + SKETCH_BOARD / 2), x1);
    } else out.push({ node, path, x0, x1 });
  };
  visit(s.root, '', 0, W);
  return out;
}
