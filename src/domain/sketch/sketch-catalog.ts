import { piecePreset, type PiecePresetId } from '../furniture/piece-presets';
import { SKETCH_BOARD, SKETCH_VERSION, sketchInterior, mm, type Sketch, type SketchCell, type SketchNode } from './sketch';

/**
 * Ready pieces to start from: dropped on the sheet, then redrawn by hand. Each is a
 * sketch tree, so it is built and checked like any drawing (sketch-catalog tests prove every one buildable). Storage
 * pieces take their size from the piece presets (piece-presets.ts); the layouts inside are drawn here.
 */
export interface SketchTemplate {
  readonly id: string;
  readonly group: SketchCatalogGroup;
  readonly name: string;
  readonly sketch: Sketch;
}
export type SketchCatalogGroup = 'wardrobes' | 'sections' | 'storage';
export const SKETCH_CATALOG_GROUPS: readonly { readonly key: SketchCatalogGroup; readonly label: string }[] = [
  { key: 'wardrobes', label: 'Wardrobes' }, { key: 'sections', label: 'Open sections' }, { key: 'storage', label: 'Storage' },
];

export const cell = (fill: SketchCell['fill'], front: SketchCell['front'] = 'open', more: Partial<SketchCell> = {}): SketchCell => ({ fill, front, ...more });
const T = SKETCH_BOARD;

/** A piece of outer size w × h × d whose interior is laid out by `inside(W, H)` (clear interior width and height). */
export function piece(w: number, h: number, d: number, inside: (W: number, H: number) => SketchNode): Sketch {
  const { W, H } = sketchInterior({ w, h });
  return { version: SKETCH_VERSION, w, h, d, root: inside(W, H) };
}
/** Bays across an interior W wide, left to right, their clear widths in proportion to `weights` (equal by default). */
export function bays(W: number, nodes: readonly SketchNode[], weights: readonly number[] = nodes.map(() => 1)): SketchNode {
  const total = weights.reduce((a, b) => a + b, 0), clear = W - (nodes.length - 1) * T;
  const edges: number[] = [];
  let x = 0;
  for (let k = 0; k < nodes.length - 1; k++) { x += clear * weights[k]! / total; edges.push(mm(x + k * T + T / 2)); }
  let node = nodes.at(-1)!;
  for (let k = nodes.length - 2; k >= 0; k--) node = { axis: 'v', at: edges[k]!, a: nodes[k]!, b: node };
  return node;
}
/** A board across at `y` (clear height below it), what is below, what is above. */
export const across = (y: number, below: SketchNode, above: SketchNode): SketchNode => ({ axis: 'h', at: mm(y + T / 2), a: below, b: above });

/** A wardrobe bay: a top box of `box` cm under the top, and below it `low`. */
const topBox = (H: number, box: number, low: SketchNode, front: SketchCell['front']): SketchNode => across(H - box - T, low, cell('empty', front));

const preset = (id: PiecePresetId) => piecePreset(id)!.size;

export const SKETCH_CATALOG: readonly SketchTemplate[] = [
  { id: 'wardrobe-2', group: 'wardrobes', name: 'Two-door wardrobe · 100 cm',
    sketch: piece(100, 230, 60, (_W, H) => topBox(H, 40, cell('rail', 'pair'), 'pair')) },
  { id: 'wardrobe-2-mirror', group: 'wardrobes', name: 'Mirrored two-door · 100 cm',
    sketch: piece(100, 230, 60, (_W, H) => topBox(H, 40, cell('rail', 'pair', { glass: 'mirror' }), 'pair')) },
  { id: 'wardrobe-3', group: 'wardrobes', name: 'Three-door wardrobe · 150 cm',
    sketch: piece(150, 230, 60, (W, H) => bays(W, [
      topBox(H, 40, cell('shelves', 'door', { count: 5, hinge: 'left' }), 'door'),
      topBox(H, 40, cell('rail', 'pair'), 'pair'),
    ], [1, 2])) },
  { id: 'wardrobe-4', group: 'wardrobes', name: 'Four-door wardrobe · 200 cm',
    sketch: piece(200, 230, 60, (W, H) => bays(W, [
      topBox(H, 40, cell('rail', 'pair'), 'pair'),
      topBox(H, 40, across(66, cell('drawers', 'open', { count: 3 }), cell('shelves', 'pair', { count: 3 })), 'pair'),
    ])) },
  { id: 'rail-shelf', group: 'sections', name: 'Hanging under a top shelf · 80 cm',
    sketch: piece(80, 230, 60, (_W, H) => topBox(H, 40, cell('rail'), 'open')) },
  { id: 'rail-drawers', group: 'sections', name: 'Hanging over drawers · 80 cm',
    sketch: piece(80, 230, 60, () => across(66, cell('drawers', 'open', { count: 3 }), cell('rail'))) },
  { id: 'two-rails', group: 'sections', name: 'Double hanging · 100 cm',
    sketch: piece(100, 240, 60, (_W, H) => across(mm((H - T) / 2), cell('rail'), cell('rail'))) },
  { id: 'shelves', group: 'sections', name: 'Shelf tower · 60 cm',
    sketch: piece(60, 230, 60, () => cell('shelves', 'open', { count: 6 })) },
  { id: 'chest', group: 'storage', name: piecePreset('chest')!.name,
    sketch: piece(preset('chest').w, preset('chest').h, preset('chest').d, () => cell('drawers', 'open', { count: 4 })) },
  { id: 'sideboard', group: 'storage', name: piecePreset('sideboard')!.name,
    sketch: piece(preset('sideboard').w, preset('sideboard').h, preset('sideboard').d, W => bays(W, [
      cell('drawers', 'open', { count: 3 }), cell('shelves', 'pair', { count: 1 }), cell('shelves', 'pair', { count: 1 }),
    ])) },
  { id: 'tv-unit', group: 'storage', name: piecePreset('tv-unit')!.name,
    sketch: piece(preset('tv-unit').w, preset('tv-unit').h, preset('tv-unit').d, W => bays(W, [
      cell('drawers', 'open', { count: 2 }), cell('empty'), cell('drawers', 'open', { count: 2 }),
    ])) },
  { id: 'shoe-cabinet', group: 'storage', name: piecePreset('shoe-cabinet')!.name,
    sketch: piece(preset('shoe-cabinet').w, preset('shoe-cabinet').h, preset('shoe-cabinet').d, () => cell('shelves', 'pair', { count: 3 })) },
];

export const sketchTemplate = (id: string) => SKETCH_CATALOG.find(t => t.id === id);
