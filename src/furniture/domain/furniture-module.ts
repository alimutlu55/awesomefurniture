import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import type { FurnitureTraits } from '../../design/domain/furniture/furniture-traits';
import type { SizeLimitDesign } from './size-limit-values';
import type { PieceStand } from '../../design/domain/furniture/piece-stand';

import type { StudioContext } from '../../catalogue/domain/studio-context';
export type FurnitureKind = 'wardrobe' | 'kitchen';
export type SizeRange = readonly [number, number];
/** A size on some of a piece's axes, in centimetres. */
export type StartingSize = Partial<Record<'w' | 'h' | 'd', number>>;
/** The parts of a design a module reads to decide its rules (its construction holds its saved size limits, B15). */
export type FurnitureDesign = Pick<EditorDesign, 'w' | 'h' | 'n' | 'wt' | 'shape' | 'product' | 'unit' | 'piecePreset'>
  & Pick<SizeLimitDesign, 'construction'>;

/** The axes of `size` a piece must change to start at it (null when one lies outside the piece's `sizes`, or the piece is
 * shaped: a new piece has no shape). Each module's `startAt` changes only these. */
export function startingChanges(studioCtx: StudioContext, module: Pick<FurnitureModule, 'sizes'>, design: EditorDesign, size: StartingSize): StartingSize | null {
  const changes: StartingSize = {};
  const sizes = module.sizes(studioCtx, design);
  for (const axis of ['w', 'h', 'd'] as const) {
    const value = size[axis];
    if (value === undefined || Math.abs(value - design[axis]) < 1e-9) continue;
    const [lo, hi] = sizes[axis];
    if (design.shape || value < lo - 1e-9 || value > hi + 1e-9) return null;
    changes[axis] = value;
  }
  return changes;
}

/**
 * What makes one kind of furniture different from another. The editor's shared tools (moving,
 * resizing, shaping, sections, undo, the room) ask the module of the selected furniture instead of
 * knowing wardrobes or kitchens. What is fixed about a kind is its traits (furniture-traits.ts); the module adds what it does.
 * A new kind of furniture is one trait record there, one module and one entry in furniture.ts.
 */
export interface FurnitureModule extends FurnitureTraits {
  /** The ways a piece of this kind may stand (piece-stand.ts), the one it stands as when nothing is saved first: what Size
   * offers. A kitchen unit stands as its unit does; a wardrobe on its plinth or on the floor; a storage piece as its preset
   * allows (a sideboard may hang). */
  stands(design: FurnitureDesign, studioCtx: StudioContext): readonly PieceStand[];
  /** Outer width, height and depth limits in centimetres: today's range narrowed by the piece's saved size limits
   * (furniture/size-limit-values.ts). */
  sizes(studioCtx: StudioContext, design: FurnitureDesign): { readonly w: SizeRange; readonly h: SizeRange; readonly d: SizeRange };
  /** A new piece of this kind, as today's creator makes it. The collections read their platform defaults from it (domain/catalog). */
  newDesign(studioCtx: StudioContext): EditorDesign;
  /** Every piece a new one of this kind can start as (a wardrobe; each kitchen unit). A business default for this kind is
   * checked against them (catalog/business-profile.ts). */
  newDesigns(studioCtx: StudioContext): readonly EditorDesign[];
  /** A new piece at a starting size on the given axes (B51; only the stamp calls it). Null when the piece cannot take it. */
  startAt(studioCtx: StudioContext, design: EditorDesign, size: StartingSize): EditorDesign | null;
  /** The design a duplicate starts from. */
  duplicate<T extends EditorDesign>(design: T): T;
  /** Reset defaults for this kind of furniture. The scene keeps its existing size and shape. */
  reset?(studioCtx: StudioContext, design: EditorDesign): EditorDesign;
}
