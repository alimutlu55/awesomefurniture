import { DEFAULT_LEG_FINISH, isLegFinish } from '../../../design/domain/hardware/leg-finishes';
import { BACK_FIXINGS } from '../construction/back-methods';
import { JOINT_SYSTEMS } from '../construction/joint-methods';
import { DEFAULT_BOARD_MM, validBoardMillimetres, validDrawerWallMillimetres } from '../../../design/domain/make/board-stock';
import { type BackFixing, type Construction, DEFAULT_CONSTRUCTION, type JointSystem, normalizeStockBacked, validFittingHeightsMm, validMillimetres, validShelfThickness, validSizeLimitsMm } from '../../../design/domain/make/make-construction';

/** A saved record of text keys to text keys (a piece's methods, its hardware choices), in its saved order; nothing when
 * none is left. Whether the registries know them is the codec's, `pieceMethods`'s and `pieceVariant`'s question. */
export function validKeyRecord(saved: unknown): Readonly<Record<string, string>> | undefined {
  if (typeof saved !== 'object' || saved === null || Array.isArray(saved)) return undefined;
  const entries = Object.entries(saved).filter(([family, method]) => family && typeof method === 'string' && method);
  return entries.length ? Object.freeze(Object.fromEntries(entries)) : undefined;
}

/** The answers `constructionOf` has given, each by the saved record it was read from. A saved record is never changed in
 * place: every writer puts a new one on the piece (its type is readonly), so an answer is good for as long as its record
 * is. One answer goes to many readers, so it is frozen through and through. */
export const readings = new WeakMap<object, Construction>();

export const NOTHING_SAVED = Object.freeze({});

/** A piece's construction, its saved choices over the defaults: one frozen answer per saved record. */
export function constructionOf(design: { construction?: Partial<Construction> | undefined }): Construction {
  const saved = typeof design.construction === 'object' && design.construction ? design.construction : NOTHING_SAVED;
  let known = readings.get(saved);
  if (!known) readings.set(saved, known = frozen(readConstruction(saved)));
  return known;
}

/** `value` and the records and lists in it, frozen. */
export function frozen<T extends object>(value: T): T {
  for (const inner of Object.values(value)) if (typeof inner === 'object' && inner !== null) frozen(inner);
  return Object.freeze(value);
}

/** A saved construction read against what the saved format accepts, over the defaults. */
export function readConstruction(saved: Partial<Construction>): Construction {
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
    ...validMillimetres(saved),
    ...(fittingHeightsMm ? { fittingHeightsMm } : {}),
    ...(sizeLimitsMm ? { sizeLimitsMm } : {}),
    ...(isLegFinish(saved.legFinish) && saved.legFinish !== DEFAULT_LEG_FINISH ? { legFinish: saved.legFinish } : {}),
    ...(methods ? { methods } : {}),
    ...(hardware ? { hardware } : {}),
  };
}
