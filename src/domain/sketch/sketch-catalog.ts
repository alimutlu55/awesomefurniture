import { PIECE_PRESETS, piecePreset, type PiecePreset, type PiecePresetId } from '../furniture/piece-presets';
import { presetLayoutSketch } from '../furniture/preset-layout';
import type { SketchDrawing } from './sketch-panels';
import { drawingFromSketch } from './sketch-recognize';
import { SKETCH_BOARD, SKETCH_VERSION, sketchInterior, mm, type Sketch, type SketchCell, type SketchNode } from './sketch';

/**
 * Ready pieces to start from: dropped on the sheet, then redrawn by hand. Each is a
 * sketch tree, so it is built and checked like any drawing (sketch-catalog tests prove every one buildable). Storage
 * pieces take the size a piece of their preset starts at (`sketchCatalog(startOf)`: the business's, B53, else the preset's
 * own, piece-presets.ts); the layouts inside are drawn here. A business's own presets (B63) follow as templates of their
 * own, drawn with their layout (B74) or their base preset's (B75). A business offers them through the `sketch-templates`
 * collection (sketch-collections.ts), and the sheet shows those it can build (sketch-catalog-offer.ts).
 */
export interface SketchTemplate {
  readonly id: string;
  readonly group: SketchCatalogGroup;
  readonly name: string;
  readonly sketch: Sketch;
  /** The storage piece preset it is a piece of, and takes its starting size from. */
  readonly preset?: string;
}
/** The outer size (cm) a new storage piece of a preset starts at. */
export type StartOf = (preset: string) => { readonly w: number; readonly h: number; readonly d: number };
export type SketchCatalogGroup = 'wardrobes' | 'sections' | 'storage';
export const SKETCH_CATALOG_GROUPS: readonly { readonly key: SketchCatalogGroup; readonly label: string }[] = [
  { key: 'wardrobes', label: 'Wardrobes' }, { key: 'sections', label: 'Open sections' }, { key: 'storage', label: 'Storage' },
];

const cell = (fill: SketchCell['fill'], front: SketchCell['front'] = 'open', more: Partial<SketchCell> = {}): SketchCell => ({ fill, front, ...more });
const T = SKETCH_BOARD;

/** A piece of outer size w × h × d whose interior is laid out by `inside(W, H)` (clear interior width and height). */
function piece(w: number, h: number, d: number, inside: (W: number, H: number) => SketchNode): Sketch {
  const { W, H } = sketchInterior({ w, h });
  return { version: SKETCH_VERSION, w, h, d, root: inside(W, H) };
}
/** Bays across an interior W wide, left to right, their clear widths in proportion to `weights` (equal by default). */
function bays(W: number, nodes: readonly SketchNode[], weights: readonly number[] = nodes.map(() => 1)): SketchNode {
  const total = weights.reduce((a, b) => a + b, 0), clear = W - (nodes.length - 1) * T;
  const edges: number[] = [];
  let x = 0;
  for (let k = 0; k < nodes.length - 1; k++) { x += clear * weights[k]! / total; edges.push(mm(x + k * T + T / 2)); }
  let node = nodes.at(-1)!;
  for (let k = nodes.length - 2; k >= 0; k--) node = { axis: 'v', at: edges[k]!, a: nodes[k]!, b: node };
  return node;
}
/** A board across at `y` (clear height below it), what is below, what is above. */
const across = (y: number, below: SketchNode, above: SketchNode): SketchNode => ({ axis: 'h', at: mm(y + T / 2), a: below, b: above });

/** A wardrobe bay: a top box of `box` cm under the top, and below it `low`. */
const topBox = (H: number, box: number, low: SketchNode, front: SketchCell['front']): SketchNode => across(H - box - T, low, cell('empty', front));

/** A platform preset that opens empty: one with a `layout` of its own (the dressings, B81) is not a template here. */
type EmptyPresetId = Exclude<typeof PIECE_PRESETS[number], { readonly layout: unknown }>['id'];

/** What a storage piece holds as a template, by platform preset id: its layout drawn across the clear interior W × H. */
export const STORAGE_LAYOUTS: Readonly<Record<EmptyPresetId, (W: number, H: number) => SketchNode>> = {
  chest: () => cell('drawers', 'open', { count: 4 }),
  sideboard: W => bays(W, [
    cell('drawers', 'open', { count: 3 }), cell('shelves', 'pair', { count: 1 }), cell('shelves', 'pair', { count: 1 }),
  ]),
  'tv-unit': W => bays(W, [
    cell('drawers', 'open', { count: 2 }), cell('empty'), cell('drawers', 'open', { count: 2 }),
  ]),
  'shoe-cabinet': () => cell('shelves', 'pair', { count: 3 }),
};

/** A storage template: a piece of the preset at the size it starts at, its layout drawn by `STORAGE_LAYOUTS`. */
const storage = (startOf: StartOf, id: EmptyPresetId): SketchTemplate => {
  const { w, h, d } = startOf(id);
  return { id, group: 'storage', name: piecePreset(id)!.name, preset: id, sketch: piece(w, h, d, STORAGE_LAYOUTS[id]) };
};

/** A business's own preset as a template: at the size it starts at, drawn with its own layout, else its base preset's.
 * None when it has neither. */
function ownTemplate(startOf: StartOf, preset: PiecePreset): SketchTemplate | undefined {
  const size = startOf(preset.id), base = preset.basedOn && (STORAGE_LAYOUTS as Partial<Record<PiecePresetId, (W: number, H: number) => SketchNode>>)[preset.basedOn];
  const sketch = preset.layout ? presetLayoutSketch(preset.layout, size) : base ? piece(size.w, size.h, size.d, base) : undefined;
  return sketch && { id: preset.id, group: 'storage', name: preset.name, preset: preset.id, sketch };
}

/** The ready pieces, each storage piece at `startOf(its preset)`, then a template for each of a business's own presets
 * among `presets` (the offered presets; only a business's own, those `basedOn` a platform one, become templates here),
 * in their order. Ids and names never change: a business offers them by id. */
export const sketchCatalog = (startOf: StartOf, presets: readonly PiecePreset[] = []): readonly SketchTemplate[] => [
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
  ...(Object.keys(STORAGE_LAYOUTS) as EmptyPresetId[]).map(id => storage(startOf, id)),
  ...presets.filter(preset => preset.basedOn).flatMap(preset => ownTemplate(startOf, preset) ?? []),
];

/** The platform's catalogue: storage pieces at their presets' own sizes. The collection's items, the marketing page's. */
export const SKETCH_CATALOG: readonly SketchTemplate[] = sketchCatalog(id => piecePreset(id)!.size);

/** A template dropped on the sheet: drawn out with the drawing's boards, a piece of its preset (none for a wardrobe, which
 * clears the preset a storage template left). */
export const templateDrawing = (template: SketchTemplate, boardThickness?: number, plinthHeight?: number): SketchDrawing =>
  drawingFromSketch({ ...template.sketch, preset: template.preset }, { x: 0 }, boardThickness, plinthHeight);

export const sketchTemplate = (id: string, templates: readonly SketchTemplate[] = SKETCH_CATALOG) => templates.find(t => t.id === id);
