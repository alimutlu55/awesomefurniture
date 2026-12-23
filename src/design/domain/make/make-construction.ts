import { BOARD_MM, DEFAULT_BOARD_MM, validBoardMillimetres, validDrawerWallMillimetres } from './board-stock';
import { HEIGHT_SET_KINDS, fittingHeightPlatformMm, type FittingKind } from '../wardrobe/fittings';
import { VENT_GRILLE_ENTRY } from '../../../catalogue/domain/hardware/kitchen-hardware';
import { DEFAULT_LEG_FINISH, isLegFinish, type LegFinishKey } from '../hardware/leg-finishes';
import { onStep } from '../../../basics/domain/construction/step-grid';
import type { TargetZone } from '../../../catalogue/domain/materials/decor-types';
import { JOINT_METHODS } from '../../../catalogue/domain/construction/joint-methods';
import { BACK_METHODS } from '../../../catalogue/domain/construction/back-methods';

/**
 * How a piece is put together, chosen per piece in Make and saved with the design. Outside size stays fixed;
 * back joinery changes the back position, internal board depths and machining.
 */
/** The joint and back methods' keys (construction/joint-methods.ts, back-methods.ts): what `joints` and `back` save. */
export type JointSystem = typeof JOINT_METHODS[number]['key'];
export const JOINT_SYSTEMS = JOINT_METHODS.map(method => method.key) as unknown as readonly [JointSystem, ...JointSystem[]];
export type BackFixing = typeof BACK_METHODS[number]['key'];
export const BACK_FIXINGS = BACK_METHODS.map(method => method.key) as unknown as readonly [BackFixing, ...BackFixing[]];
export const BOARD_STOCK_ROLES = ['carcass', 'shelf', 'drawer', 'back', 'front'] as const;
export type BoardStockRole = typeof BOARD_STOCK_ROLES[number];
/** The material zone each stock role is cut from: the zone `resolveBoardStock` is asked for (a shelf is cut from the
 * carcass's material, a drawer box from the drawers', a back from the backing). */
export const BOARD_STOCK_ZONES = {
  carcass: 'carcass', shelf: 'carcass', drawer: 'drawers', back: 'backing', front: 'fronts',
} as const satisfies Record<BoardStockRole, TargetZone>;

/** Whole millimetres inside the board stock range the saved format accepts (board-stock.ts declares it). */
export const validShelfThickness = (mm: number) => validBoardMillimetres(mm);

export interface Construction {
  /** Carcass joints: one-piece connectors screwed through the face (confirmat), cam and dowel (flat-pack), or glued dowels. */
  readonly joints: JointSystem;
  /** The back: nailed into a rebate, or slid into a groove in the boards around it. */
  readonly back: BackFixing;
  /** Finished thickness of the piece's interior shelf boards, in whole millimetres. */
  readonly shelfThicknessMm?: number | undefined;
  /** Finished board stock for the carcass when set on the piece. */
  readonly panelThicknessMm?: number | undefined;
  /** Finished board stock for drawer-box walls (sides and back, plus applied-front box front), in whole millimetres. */
  readonly drawerThicknessMm?: number | undefined;
  /** Board roles that explicitly opted into stock-backed selection (keeping independent fronts and backing). */
  readonly stockBacked?: readonly BoardStockRole[] | undefined;
  /** Finished thickness of the back board, in whole millimetres (the backing material's stock). */
  readonly backThicknessMm?: number | undefined;
  /** How far a grooved back stands in from the rear edge of the boards around it, in whole millimetres. */
  readonly backLipMm?: number | undefined;
  /** How far the base and partitions stop behind the front edge, in whole millimetres. */
  readonly partitionSetbackMm?: number | undefined;
  /** How far shelves and fitting boards stop behind the front edge, in whole millimetres. */
  readonly fittingSetbackMm?: number | undefined;
  /** How far a drawer's own front inside the carcass stands behind the front edge, in whole millimetres. */
  readonly innerFrontGapMm?: number | undefined;
  /** The reveal between stacked inner drawer fronts, in whole millimetres. */
  readonly innerFrontRevealMm?: number | undefined;
  /** The gap each side of an inner drawer front, in whole millimetres. */
  readonly innerFrontSideGapMm?: number | undefined;
  /** The door handle's height from the floor, in whole millimetres. */
  readonly handleHeightMm?: number | undefined;
  /** How far a hanging rail's centre sits below the top of its space, in whole millimetres. */
  readonly railDropMm?: number | undefined;
  /** The clear fitting depth a side-facing hanging rail needs, in whole millimetres. */
  readonly minHangingDepthMm?: number | undefined;
  /** How far a kitchen shelf stands in front of the back's face, in whole millimetres. */
  readonly kitchenShelfBackGapMm?: number | undefined;
  /** How far a kitchen shelf stops behind the carcass's front edge, in whole millimetres. */
  readonly kitchenShelfFrontInsetMm?: number | undefined;
  /** The gap each side of a kitchen shelf, in whole millimetres. */
  readonly kitchenShelfSideGapMm?: number | undefined;
  /** How far a kitchen unit's worktop stands out past the carcass front, in whole millimetres. */
  readonly worktopOverhangMm?: number | undefined;
  /** How thick a kitchen unit's end panel is when it is added with no thickness of its own, in whole millimetres. */
  readonly endPanelThicknessMm?: number | undefined;
  /** The width a kitchen unit's vent grille takes when it is switched on, in whole millimetres. */
  readonly ventGrilleWidthMm?: number | undefined;
  /** The height a kitchen unit's vent grille takes when it is switched on, in whole millimetres. */
  readonly ventGrilleHeightMm?: number | undefined;
  /** The length of the stock sheet the piece's boards are cut from (its grain direction), in whole millimetres. */
  readonly stockLengthMm?: number | undefined;
  /** The width of the stock sheet the piece's boards are cut from, in whole millimetres. */
  readonly stockWidthMm?: number | undefined;
  /** The saw kerf between parts on the sheet, in millimetres on a 0.1 mm step (a 3.2 mm blade). */
  readonly sawKerfMm?: number | undefined;
  /** How much is trimmed off each edge of the sheet before parts are cut, in whole millimetres. */
  readonly stockTrimMm?: number | undefined;
  /** What the edgebander mills off each straight edge before it glues the tape on (pre-milling), in millimetres on a
   * 0.1 mm step: the saw cuts that much over on each banded edge (stock-parameters.ts). None saved: none. */
  readonly edgePreMillMm?: number | undefined;
  /** The least radius the piece's contour edgebander tapes with 1 mm tape, in whole millimetres (corner-parameters.ts). */
  readonly contourLeastRadiusMm?: number | undefined;
  /** A kerfed corner's slot width (the blade) and the skin left behind its slots, in millimetres on a 0.1 mm step, and
   * the least radius its inner face is bent to, in whole millimetres (corner-parameters.ts). */
  readonly kerfWidthMm?: number | undefined;
  readonly kerfSkinMm?: number | undefined;
  readonly kerfLeastRadiusMm?: number | undefined;
  /** A laminated corner's layer thickness, on a 0.5 mm step, and the least radius its inner face is pressed to, whole mm. */
  readonly laminateLayerMm?: number | undefined;
  readonly laminateLeastRadiusMm?: number | undefined;
  /** How deep each of a rail top's two rails is, front to back, in whole millimetres (carcass-parameters.ts). */
  readonly topRailDepthMm?: number | undefined;
  /** How much wider than its gap a filler strip is cut, to cut away on site, in whole millimetres (strip-parameters.ts). */
  readonly wallStripOverMm?: number | undefined;
  /** The piece's own top (make/top-parameters.ts), in whole millimetres: its thickness where it is not the carcass's; how
   * far it stands out past the fronts and past each side; a rounded edge's radius and a slanted edge's visible height. */
  readonly topThicknessMm?: number | undefined;
  readonly topFrontReachMm?: number | undefined;
  readonly topSideReachMm?: number | undefined;
  readonly topEdgeRadiusMm?: number | undefined;
  readonly topSlantEdgeMm?: number | undefined;
  /** The lowest and highest height a piece takes for each fitting kind with height settings (B50), in whole millimetres. */
  readonly fittingHeightsMm?: FittingHeightsMm | undefined;
  /** The narrowest and widest outer sizes a piece of one size kind may take (B15), in whole millimetres. */
  readonly sizeLimitsMm?: SizeLimitsMm | undefined;
  /** The colour of the wooden legs it stands on, where it is not oak (hardware/leg-finishes.ts). */
  readonly legFinish?: LegFinishKey | undefined;
  /** The piece's own method in each method family it saved one for (B26: family key → method key). */
  readonly methods?: PieceMethodKeys | undefined;
  /** The piece's own hardware product for each entry it chose one for, where it differs from the platform's (B48: entry
   * key → item id of the entry's collection; `pieceVariant`). */
  readonly hardware?: PieceHardwareKeys | undefined;
}
/** A piece's saved methods, by family key (construction/method-registry.ts). */
export type PieceMethodKeys = Readonly<Record<string, string>>;
/** A piece's saved hardware choices, by hardware entry key (hardware/piece-variants.ts). */
export type PieceHardwareKeys = Readonly<Record<string, string>>;
/** One axis of a piece's saved size limits, in whole millimetres; a missing side reads the platform's. */
export interface SizeLimitMm { readonly min?: number; readonly max?: number }
/** A piece's saved size limits, named by the size kind they were written for (furniture/size-kinds.ts), so a record
 * never binds a piece of another kind. Axes in w, h, d order. */
export interface SizeLimitsMm {
  readonly kind: string;
  readonly w?: SizeLimitMm;
  readonly h?: SizeLimitMm;
  readonly d?: SizeLimitMm;
}
/** A fitting kind's saved lowest and highest height, in whole millimetres; a missing side reads the entry's. */
export interface FittingHeightLimitsMm { readonly min?: number; readonly max?: number }
export type FittingHeightsMm = Readonly<Partial<Record<FittingKind, FittingHeightLimitsMm>>>;
export const DEFAULT_CONSTRUCTION: Construction = { joints: 'confirmat', back: 'nailed' };

/** What the saved format accepts for the back and the setbacks, in whole millimetres: the platform ranges of the
 * parameters that set them (back-parameters.ts). A back reaches 40 mm for a grooved back; the nail entry narrows a nailed
 * back to 8 mm. An old whole-piece stock does not use this field: its back follows the carcass. */
export const BACK_CONSTRUCTION_MM = {
  backThicknessMm: { min: 3, max: 40, step: 1 },
  backLipMm: { min: 4, max: 20, step: 1 },
  partitionSetbackMm: { min: 0, max: 30, step: 1 },
  fittingSetbackMm: { min: 0, max: 50, step: 1 },
} as const;
/** What the saved format accepts for a drawer's own front behind the doors and the door handle's height, in whole
 * millimetres: the platform ranges of the parameters that set them (front-parameters.ts). */
export const FRONT_CONSTRUCTION_MM = {
  innerFrontGapMm: { min: 1, max: 10, step: 1 },
  innerFrontRevealMm: { min: 2, max: 6, step: 1 },
  innerFrontSideGapMm: { min: 1, max: 5, step: 1 },
  handleHeightMm: { min: 800, max: 1200, step: 10 },
} as const;
/** What the saved format accepts for the inside of a piece, in whole millimetres: a hanging rail's drop and the depth a
 * side-facing rail needs (wardrobes and storage pieces), and a kitchen shelf's insets. The platform ranges of the
 * parameters that set them (interior-parameters.ts). */
export const INTERIOR_CONSTRUCTION_MM = {
  railDropMm: { min: 40, max: 100, step: 5 },
  minHangingDepthMm: { min: 450, max: 600, step: 10 },
  kitchenShelfBackGapMm: { min: 0, max: 50, step: 1 },
  kitchenShelfFrontInsetMm: { min: 0, max: 80, step: 1 },
  kitchenShelfSideGapMm: { min: 0, max: 10, step: 1 },
} as const;
/** What the saved format accepts for a kitchen unit's own values, in whole millimetres: the platform ranges of the
 * parameters that set them (kitchen-parameters.ts). The worktop overhang: 0 is a flush worktop, 60 mm a deep stone edge
 * (a breakfast bar is a separate top, not an overhang). An end panel's default thickness: the Size field's 10 cm
 * without 0, because a default of "no panel" means nothing. A vent grille's height: the grille entry gives none, so it is
 * the vent height field's 30 cm, from a 1 cm slot. */
export const KITCHEN_CONSTRUCTION_MM = {
  worktopOverhangMm: { min: 0, max: 60, step: 1 },
  endPanelThicknessMm: { min: 1, max: 100, step: 1 },
  ventGrilleHeightMm: { min: 10, max: 300, step: 1 },
} as const;
/** What the saved format accepts for the stock sheet a piece's boards are cut from, in millimetres: the platform ranges
 * of the parameters that set them (stock-parameters.ts). The kerf takes a 0.1 mm step (a 3.2 mm panel saw blade); the
 * others are whole millimetres. Every pair leaves a trimmed sheet of at least 500 × 500 mm, so no rule joins them. The
 * length is the grain direction, not the longer side, so it may be shorter than the width. */
export const STOCK_CONSTRUCTION_MM = {
  stockLengthMm: { min: 1000, max: 6000, step: 1 },
  stockWidthMm: { min: 600, max: 2200, step: 1 },
  sawKerfMm: { min: 1, max: 10, step: 0.1 },
  stockTrimMm: { min: 0, max: 50, step: 1 },
} as const;
/** What the saved format accepts for the edgebander's pre-milling, in millimetres on a 0.1 mm step: none, up to the
 * 3 mm a diamond pre-mill unit takes off at most (stock-parameters.ts). */
export const EDGE_CONSTRUCTION_MM = {
  edgePreMillMm: { min: 0, max: 3, step: 0.1 },
} as const;
/** What the saved format accepts for rounded parts, in millimetres: the platform ranges of the parameters that set them
 * (corner-parameters.ts). A contour edgebander's least radius for 1 mm tape; a kerfed corner's blade, the skin it leaves
 * and the least radius it is bent to; a laminated corner's layer and the least radius it is pressed to. */
export const CORNER_CONSTRUCTION_MM = {
  contourLeastRadiusMm: { min: 1, max: 100, step: 1 },
  kerfWidthMm: { min: 1, max: 6, step: 0.1 },
  kerfSkinMm: { min: 0.5, max: 6, step: 0.1 },
  kerfLeastRadiusMm: { min: 10, max: 1000, step: 1 },
  laminateLayerMm: { min: 1.5, max: 12, step: 0.5 },
  laminateLeastRadiusMm: { min: 10, max: 2000, step: 1 },
} as const;
/** What the saved format accepts for the carcass methods' own numbers, in whole millimetres: the platform ranges of the
 * parameters that set them (carcass-parameters.ts). A top rail from a narrow 50 mm strip to a 200 mm one. */
export const CARCASS_CONSTRUCTION_MM = {
  topRailDepthMm: { min: 50, max: 200, step: 1 },
} as const;
/** What the saved format accepts for a filler strip's cut, in whole millimetres: the platform range of the parameter that
 * sets it (strip-parameters.ts). Under 5 mm leaves nothing to follow a wall with; 30 mm is a wall no strip hides. */
export const STRIP_CONSTRUCTION_MM = {
  wallStripOverMm: { min: 5, max: 30, step: 1 },
} as const;
/** What the saved format accepts for a piece's own top, in whole millimetres: the platform ranges of the parameters that set
 * them (top-parameters.ts). Its thickness is any board's; it stands out as far as a shadow line or a classic top does, a
 * reach that needs no support of its own. To confirm with a workshop: 30 mm past the fronts and the sides at most, an edge
 * rounded from 2 mm to half a 40 mm board, a slanted edge that leaves 6 to 30 mm to see. */
export const TOP_CONSTRUCTION_MM = {
  topThicknessMm: BOARD_MM,
  topFrontReachMm: { min: 0, max: 30, step: 1 },
  topSideReachMm: { min: 0, max: 30, step: 1 },
  topEdgeRadiusMm: { min: 2, max: 20, step: 1 },
  topSlantEdgeMm: { min: 6, max: 30, step: 1 },
} as const;
/** A vent grille's width when it is switched on, in whole millimetres: the grille entry's sizes (D5), read from the entry. */
const grilleSizesMm = VENT_GRILLE_ENTRY.sizesMm ?? [];
export const VENT_GRILLE_WIDTH_MM = { min: Math.min(...grilleSizesMm), max: Math.max(...grilleSizesMm), step: 1 } as const;
const MM_RANGES = { ...BACK_CONSTRUCTION_MM, ...FRONT_CONSTRUCTION_MM, ...INTERIOR_CONSTRUCTION_MM, ...KITCHEN_CONSTRUCTION_MM,
  ventGrilleWidthMm: VENT_GRILLE_WIDTH_MM, ...STOCK_CONSTRUCTION_MM, ...EDGE_CONSTRUCTION_MM, ...CORNER_CONSTRUCTION_MM,
  ...CARCASS_CONSTRUCTION_MM, ...STRIP_CONSTRUCTION_MM, ...TOP_CONSTRUCTION_MM } as const;
export type MmConstructionField = keyof typeof MM_RANGES;
const MM_FIELDS = Object.keys(MM_RANGES) as MmConstructionField[];
const validMmField = (field: MmConstructionField, mm: unknown): mm is number => {
  const { min, max, step } = MM_RANGES[field];
  return typeof mm === 'number' && Number.isFinite(mm) && mm >= min && mm <= max && onStep(mm, min, step);
};

/** A saved height on its kind's platform: whole millimetres, on the step, inside the entry's heights. */
const validHeightMm = (kind: FittingKind, mm: unknown): mm is number => {
  const { min, max, step } = fittingHeightPlatformMm(kind);
  return typeof mm === 'number' && Number.isInteger(mm) && mm >= min && mm <= max && (mm - min) % step === 0;
};
/** The saved fitting heights the piece keeps: kinds with height settings, valid values, lowest no higher than highest
 * (a missing side read as the entry's), in FITTINGS order with `min` before `max`. Undefined when nothing is left.
 * Always a new record. */
export function validFittingHeightsMm(saved: unknown): FittingHeightsMm | undefined {
  if (!saved || typeof saved !== 'object') return undefined;
  const record = saved as Readonly<Record<string, unknown>>;
  const entries = HEIGHT_SET_KINDS.flatMap(kind => {
    const limits = Object.hasOwn(record, kind) ? record[kind] : undefined;
    if (!limits || typeof limits !== 'object') return [];
    const { min, max } = limits as { min?: unknown; max?: unknown };
    const keep = { ...(validHeightMm(kind, min) ? { min } : {}), ...(validHeightMm(kind, max) ? { max } : {}) };
    const platform = fittingHeightPlatformMm(kind);
    if (keep.min === undefined && keep.max === undefined) return [];
    if ((keep.min ?? platform.min) > (keep.max ?? platform.max)) return [];
    return [[kind, keep] as const];
  });
  return entries.length ? Object.fromEntries(entries) as FittingHeightsMm : undefined;
}

const SIZE_LIMIT_AXES = ['w', 'h', 'd'] as const;
const positiveWholeMm = (mm: unknown): mm is number => typeof mm === 'number' && Number.isInteger(mm) && mm > 0;
/** The saved size limits a piece keeps: a non-empty kind, each side a positive whole millimetre, the lowest no higher than
 * the highest on each axis; empty axes dropped, axes in w, h, d order with `min` before `max`. Undefined when no axis is
 * left. Whether the values fit the kind is the leaf's to say (furniture/size-limit-values.ts). Always a new record. */
export function validSizeLimitsMm(saved: unknown): SizeLimitsMm | undefined {
  if (!saved || typeof saved !== 'object') return undefined;
  const record = saved as Readonly<Record<string, unknown>>;
  const kind = record['kind'];
  if (typeof kind !== 'string' || !kind.trim()) return undefined;
  const axes = SIZE_LIMIT_AXES.flatMap(axis => {
    const limits = Object.hasOwn(record, axis) ? record[axis] : undefined;
    if (!limits || typeof limits !== 'object') return [];
    const { min, max } = limits as { min?: unknown; max?: unknown };
    const keep = { ...(positiveWholeMm(min) ? { min } : {}), ...(positiveWholeMm(max) ? { max } : {}) };
    if (keep.min === undefined && keep.max === undefined) return [];
    if (keep.min !== undefined && keep.max !== undefined && keep.min > keep.max) return [];
    return [[axis, keep] as const];
  });
  return axes.length ? { kind, ...Object.fromEntries(axes) } as SizeLimitsMm : undefined;
}

/** Canonicalize stock-backed roles into registry order without duplicates. */
export function normalizeStockBacked(roles: readonly BoardStockRole[] | undefined): readonly BoardStockRole[] | undefined {
  if (!roles?.length) return undefined;
  const set = new Set(roles);
  const normalized = BOARD_STOCK_ROLES.filter(role => set.has(role));
  return normalized.length ? normalized : undefined;
}

/** Add one board role to a piece's stock-backed role list. */
export function withStockBackedRole(roles: readonly BoardStockRole[] | undefined, role: BoardStockRole): readonly BoardStockRole[] {
  return normalizeStockBacked([...(roles ?? []), role])!;
}

/** A saved record of text keys to text keys (a piece's methods, its hardware choices), in its saved order; nothing when
 * none is left. Whether the registries know them is the codec's, `pieceMethods`'s and `pieceVariant`'s question. */
function validKeyRecord(saved: unknown): Readonly<Record<string, string>> | undefined {
  if (typeof saved !== 'object' || saved === null || Array.isArray(saved)) return undefined;
  const entries = Object.entries(saved).filter(([family, method]) => family && typeof method === 'string' && method);
  return entries.length ? Object.freeze(Object.fromEntries(entries)) : undefined;
}

/** The answers `constructionOf` has given, each by the saved record it was read from. A saved record is never changed in
 * place: every writer puts a new one on the piece (its type is readonly), so an answer is good for as long as its record
 * is. One answer goes to many readers, so it is frozen through and through. */
const readings = new WeakMap<object, Construction>();
const NOTHING_SAVED = Object.freeze({});

/** A piece's construction, its saved choices over the defaults: one frozen answer per saved record. */
export function constructionOf(design: { construction?: Partial<Construction> | undefined }): Construction {
  const saved = typeof design.construction === 'object' && design.construction ? design.construction : NOTHING_SAVED;
  let known = readings.get(saved);
  if (!known) readings.set(saved, known = frozen(readConstruction(saved)));
  return known;
}

/** `value` and the records and lists in it, frozen. */
function frozen<T extends object>(value: T): T {
  for (const inner of Object.values(value)) if (typeof inner === 'object' && inner !== null) frozen(inner);
  return Object.freeze(value);
}

/** A saved construction read against what the saved format accepts, over the defaults. */
function readConstruction(saved: Partial<Construction>): Construction {
  const shelf = saved.shelfThicknessMm;
  const panel = validBoardMillimetres(saved.panelThicknessMm) ? saved.panelThicknessMm : undefined;
  const drawer = validDrawerWallMillimetres(saved.drawerThicknessMm) ? saved.drawerThicknessMm : undefined;
  const stockBacked = normalizeStockBacked(saved.stockBacked);
  const fittingHeightsMm = validFittingHeightsMm(saved.fittingHeightsMm);
  const sizeLimitsMm = validSizeLimitsMm(saved.sizeLimitsMm);
  const methods = validKeyRecord(saved.methods);
  const hardware = validKeyRecord(saved.hardware);
  const keepMatchingShelf = stockBacked?.includes('shelf') ?? false;
  return {
    joints: JOINT_SYSTEMS.includes(saved.joints as JointSystem) ? saved.joints as JointSystem : DEFAULT_CONSTRUCTION.joints,
    back: BACK_FIXINGS.includes(saved.back as BackFixing) ? saved.back as BackFixing : DEFAULT_CONSTRUCTION.back,
    ...(shelf !== undefined && validShelfThickness(shelf) && (keepMatchingShelf || shelf !== (panel ?? DEFAULT_BOARD_MM))
      ? { shelfThicknessMm: shelf } : {}),
    ...(panel !== undefined ? { panelThicknessMm: panel } : {}),
    ...(drawer !== undefined ? { drawerThicknessMm: drawer } : {}),
    ...(stockBacked ? { stockBacked } : {}),
    ...Object.fromEntries(MM_FIELDS.flatMap(field => validMmField(field, saved[field]) ? [[field, saved[field]]] : [])),
    ...(fittingHeightsMm ? { fittingHeightsMm } : {}),
    ...(sizeLimitsMm ? { sizeLimitsMm } : {}),
    ...(isLegFinish(saved.legFinish) && saved.legFinish !== DEFAULT_LEG_FINISH ? { legFinish: saved.legFinish } : {}),
    ...(methods ? { methods } : {}),
    ...(hardware ? { hardware } : {}),
  };
}

/** Whether a construction saves nothing beyond the defaults, so a piece need not keep it. Every saved field counts, so a
 * field added later cannot be forgotten. */
export function isDefaultConstruction(construction: Construction): boolean {
  return Object.entries(construction).every(([key, value]) => value === undefined
    || (key === 'joints' || key === 'back') && value === DEFAULT_CONSTRUCTION[key]);
}
