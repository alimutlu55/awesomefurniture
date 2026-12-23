import { DEFAULT_PLINTH_CM, horizontalDividerUnderside } from '../wardrobe/carcass';
import { isSplit, mm, type Sketch, SKETCH_BOARD, type SketchAxis, type SketchCell, type SketchNode, type SketchPath, type SketchRect, type SketchSplit } from '../../../design/domain/sketch/sketch';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/** The editor's own geometry rules for a design (read afresh on every call, so it follows the design as it is filled). */
export const sketchGeometry = (studioCtx: StudioContext, design: EditorDesign) => createWardrobeGeometry(studioCtx, () => ({ ...design, sel: 0, item: -1, divider: -1, space: null }));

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
