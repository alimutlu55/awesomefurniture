import type { SketchNode } from '../sketch/sketch';
import type { Purpose } from '../wardrobe/purposes';
import type { FurnitureCategoryId } from './furniture-taxonomy';
import type { PieceStand } from './piece-stand';

/** A fitting of a kitchen unit's one opening and its share of the opening's height (and the purpose it starts with where
 * that is not its kind's own in a kitchen: a pan drawer). */
export type PresetPart = readonly [string, number] | readonly [string, number, Purpose];

/**
 * The one preset form (C5), for every cabinet the catalogue offers: a factory default, a carcass with its interior and
 * fronts already fitted. Nothing in it is locked once the piece is added (D5). `KITCHEN_PRESETS` and `PIECE_PRESETS` are
 * written in it, and a business's own storage preset (B63, B74) is one: one builder makes a piece of any of them
 * (preset-builder.ts `buildPreset`).
 *
 * - `category`: where Add furniture files it (furniture-taxonomy.ts).
 * - `stands`: how a new one stands (piece-stand.ts), then the other ways it may; absent: as its kind does.
 * - `size`: its outer size where it is its own (cm).
 * - What is in each opening and how each closes: `layout`, the bays, fixed boards, fills and fronts of a sketch
 *   (sketch.ts; a storage piece's), or `parts`, the fittings of a kitchen unit's one opening sharing its height in
 *   proportion, closed by a door wherever their own fronts leave it open (kitchen-fill.ts). A kitchen unit's height is
 *   its business's, so its parts are shares, re-spread over it, not centimetres.
 * - `drawerFronts`: a drawer with no door over it shows an overlay front (wardrobe/drawer-fronts.ts).
 */
export interface CabinetPresetForm {
  readonly name: string;
  readonly category?: FurnitureCategoryId;
  readonly stands?: readonly PieceStand[];
  readonly size?: { readonly w?: number; readonly h?: number; readonly d?: number };
  readonly layout?: SketchNode;
  readonly parts?: readonly PresetPart[];
  /** What a kitchen preset's storage is for where that is not the fitting's usual (a cleaning cupboard). */
  readonly keeps?: Purpose;
  readonly drawerFronts?: 'overlay';
}
