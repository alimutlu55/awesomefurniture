import type { EditorDesign } from '../wardrobe/editor-design';
import type { FurnitureCategoryId } from './furniture-taxonomy';
import type { SizeLimitDesign } from './size-limit-values';
import type { PieceStand } from './piece-stand';

import type { StudioContext } from '../catalog/studio-context';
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

/** What kind of furniture a design is. Older projects have no product: they are wardrobes. */
export const furnitureKind = (design: Pick<FurnitureDesign, 'product'>): FurnitureKind => design.product ?? 'wardrobe';
export const isKitchen = (design: { readonly product?: string | undefined }) => design.product === 'kitchen';

/**
 * What makes one kind of furniture different from another. The editor's shared tools (moving,
 * resizing, shaping, sections, undo, the room) ask the module of the selected furniture instead of
 * knowing wardrobes or kitchens. A new kind of furniture is one module and one entry in furniture.ts.
 */
export interface FurnitureModule {
  readonly key: FurnitureKind;
  /** Where the Add sheet files it (furniture-taxonomy.ts). */
  readonly category: FurnitureCategoryId;
  /** Toolbar and panel name, and the word for one of them in messages. */
  readonly label: string;
  readonly noun: string;
  /** The letter of its mark on technical drawings (W1, K3). */
  readonly mark: string;
  /** The More menu entry that adds another one ("New wardrobe", "Add cabinet"). */
  readonly addLabel: string;
  /** Auto design can plan its contents. */
  readonly autoDesign: boolean;
  /** How its hinged doors sit on its carcass (door-layout.ts doorFit): `ends`, the share of a reveal left between a door
   * and the plinth or the top (a whole reveal on a wardrobe; half on a kitchen unit, whose doors reach over its bottom and
   * top boards as its fittings' fronts do); `onEdge`, a door whose middle stands half its thickness in front of the
   * carcass edge (a kitchen front) rather than at its hinge's standoff. */
  readonly doorFit: { readonly ends: number; readonly onEdge: boolean };
  /** How its fittings show their fronts (C2: the overlay is a default of its kind). `overlay`: a fitting that carries a
   * front shows it over the carcass boards round it (kitchen-fronts.ts kitchenFrontRect), the piece's fronts are cut to
   * the widths it shows along a corner (clipToFaceWidths), and a fitting over another stands on a fixed shelf of its own
   * (kitchen-seats.ts). `inner`: a fitting's front is set inside the carcass, behind the piece's doors (carcass.ts
   * innerFront), and the drawings show the fitting itself. */
  readonly fittingFronts: 'overlay' | 'inner';
  /** Its top can be reshaped with the Shape tool (wardrobes only). */
  readonly shaped: boolean;
  /** It can be drawn from the front and redrawn with the Sketch tool (domain/sketch; wardrobes and storage pieces). */
  readonly sketch: boolean;
  /** Its floor units stand in runs that share one plinth board, drawn and listed by the run (kitchen cabinets); otherwise
   * each piece's base is its own (B28). */
  readonly sharedPlinth: boolean;
  /** Its pieces may have sliding doors (sliding-doors.ts): a wardrobe's or storage piece's; a kitchen unit takes hinged
   * or lift-up fronts. */
  readonly slidingDoors: boolean;
  /** A piece standing on the floor may have filler strips against the walls beside it and the ceiling (wardrobe/wall-strips.ts): a
   * wardrobe or storage piece; a run of kitchen units has its own installation strips. */
  readonly wallStrips: boolean;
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
