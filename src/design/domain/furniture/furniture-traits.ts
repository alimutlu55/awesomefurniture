/**
 * Furniture traits: what is fixed about each kind of furniture, its names, marks and yes-or-no answers.
 *
 * Low-level code asks these, so it need not load the wardrobe's and the kitchen's modules (furniture.ts), which import much of
 * what asks. A kind's module (furniture-module.ts) spreads its traits and adds what it does. `FURNITURE_TRAITS` is a
 * `Record<FurnitureKind, …>`, so the compiler asks for one record per kind.
 */
import type { Construction } from '../make/make-construction';
import type { EditorDesign } from '../wardrobe/editor-design';
import type { FurnitureCategoryId } from './furniture-taxonomy';

export interface FurnitureTraits {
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
  /** How its hinged doors sit on its carcass (door-fit.ts doorFit): `ends`, the share of a reveal left between a door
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
  /** It can be drawn from the front and redrawn with the Sketch tool (ideas/domain/sketch; wardrobes and storage pieces). */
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
}

export const FURNITURE_TRAITS: Readonly<Record<FurnitureKind, FurnitureTraits>> = {
  wardrobe: {
    key: 'wardrobe', category: 'wardrobe', label: 'Wardrobe', noun: 'wardrobe', mark: 'W', addLabel: 'New wardrobe', autoDesign: true, doorFit: { ends: 1, onEdge: false },
    fittingFronts: 'inner', shaped: true, sketch: true, sharedPlinth: false, slidingDoors: true, wallStrips: true,
  },
  kitchen: {
    key: 'kitchen', category: 'kitchen', label: 'Cabinets', noun: 'cabinet', mark: 'K', addLabel: 'Add cabinet', autoDesign: false, doorFit: { ends: .5, onEdge: true },
    fittingFronts: 'overlay', shaped: false, sketch: false, sharedPlinth: true, slidingDoors: false, wallStrips: false,
  },
};

/** What kind of furniture a design is. Older projects have no product: they are wardrobes. */
export const furnitureKind = (design: Pick<FurnitureDesign, 'product'>): FurnitureKind => design.product ?? 'wardrobe';
export const isKitchen = (design: { readonly product?: string | undefined }) => design.product === 'kitchen';

/** The traits of a design's kind; a kind nothing here knows answers as a wardrobe, as its module does (`furnitureModule`). */
export const furnitureTraits = (design: Pick<FurnitureDesign, 'product'>): FurnitureTraits => {
  const kind = furnitureKind(design);
  return Object.hasOwn(FURNITURE_TRAITS, kind) ? FURNITURE_TRAITS[kind] : FURNITURE_TRAITS.wardrobe;
};

/** Whether a piece's fittings show their own fronts over its carcass, no door of the piece over them (FurnitureTraits
 * .fittingFronts `overlay`: a kitchen unit's), rather than behind its doors. */
export const fittingsShowFronts = (design: Pick<FurnitureDesign, 'product'>): boolean => furnitureTraits(design).fittingFronts === 'overlay';
/** Whether a piece stands in a run with its neighbours, under one plinth (FurnitureTraits.sharedPlinth: kitchen units). */
export const standsInRuns = (design: Pick<FurnitureDesign, 'product'>): boolean => furnitureTraits(design).sharedPlinth;
/** Whether a piece of this kind may have sliding doors (FurnitureTraits.slidingDoors). */
export const takesSlidingDoors = (design: Pick<FurnitureDesign, 'product'>): boolean => furnitureTraits(design).slidingDoors;

export type FurnitureKind = 'wardrobe' | 'kitchen';

/** The parts of a design a module reads to decide its rules (its construction holds its saved size limits, B15). */
export type FurnitureDesign = Pick<EditorDesign, 'w' | 'h' | 'n' | 'wt' | 'shape' | 'product' | 'unit' | 'piecePreset'> & { readonly construction?: Partial<Construction> | undefined };
