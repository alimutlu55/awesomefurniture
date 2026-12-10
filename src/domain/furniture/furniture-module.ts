import type { EditorDesign } from '../wardrobe/editor-design';
import type { FurnitureCategoryId } from './furniture-taxonomy';
import type { FittingKind } from '../wardrobe/fittings';
import type { SizeLimitDesign } from './size-limit-values';

export type FurnitureKind = 'wardrobe' | 'kitchen';
export type SizeRange = readonly [number, number];
/** The parts of a design a module reads to decide its rules (its construction holds its saved size limits, B15). */
export type FurnitureDesign = Pick<EditorDesign, 'w' | 'h' | 'n' | 'wt' | 'shape' | 'product' | 'unit' | 'piecePreset'>
  & Pick<SizeLimitDesign, 'construction'>;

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
  /** Doors across the whole front (wardrobes); otherwise each fitting shows its own front. */
  readonly wholeDoors: boolean;
  /** Its top can be reshaped with the Shape tool (wardrobes only). */
  readonly shaped: boolean;
  /** It can be drawn from the front and redrawn with the Sketch tool (domain/sketch; wardrobes and storage pieces). */
  readonly sketch: boolean;
  /** Outer width, height and depth limits in centimetres: today's range narrowed by the piece's saved size limits
   * (furniture/size-limit-values.ts). */
  sizes(design: FurnitureDesign): { readonly w: SizeRange; readonly h: SizeRange; readonly d: SizeRange };
  /** Whether a fitting kind can go inside it. */
  allows(kind: string, design: FurnitureDesign): boolean;
  /** The kinds Add item offers, in menu order. */
  fittingKinds(design: FurnitureDesign): readonly FittingKind[];
  /** A new piece of this kind, as today's creator makes it. The collections read their platform defaults from it (domain/catalog). */
  newDesign(): EditorDesign;
  /** Every piece a new one of this kind can start as (a wardrobe; each kitchen unit). A business default for this kind is
   * checked against them (catalog/business-profile.ts). */
  newDesigns(): readonly EditorDesign[];
  /** The design a duplicate starts from. */
  duplicate<T extends EditorDesign>(design: T): T;
  /** Reset defaults for this kind of furniture. The scene keeps its existing size and shape. */
  reset?(design: EditorDesign): EditorDesign;
}
