import type { EditorCabinet } from '../projects/editor-scene';
import type { CatalogPort } from '../../domain/catalog/catalog-port';
import { CORNER_MAKING } from '../../domain/construction/corner-methods';
import { pieceMethods, withMethod } from '../../domain/construction/piece-methods';
import { METHODS } from '../../domain/construction/methods';
import { allows } from '../../domain/construction/parameter-limit';
import type { ParameterKey } from '../../domain/construction/parameters';
import { furnitureModule } from '../../domain/furniture/furniture';
import { constructionOf } from '../../domain/make/make-construction';
import { cornerBlocked, cornerProblem } from '../../domain/geometry/wardrobe-rules/corner-fit';
import { fieldChoices, type FieldChoices } from '../../domain/construction/field-choices';
import { CORNER_CURVES, cornerCurve } from '../../domain/wardrobe/shape/corners';
import { CARCASS_CORNERS, type CarcassCorner, type PieceCorners, cornerCurveOf, cornerRadiusOf, hasRoundedCorner } from '../../domain/wardrobe/shape/piece-corners';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';

interface CornerOptions {
  checkpoint(): void;
  report(message: string): void;
  active(): EditorCabinet;
  catalog: Pick<CatalogPort, 'offeredMethods' | 'limits' | 'stamp'>;
}

/** A change to a piece's corners: any of its leg, its curve and which corners are rounded. */
export type CornerChange = PieceCorners;

/** The rounded methods a business offers that make `curve`, in the family's order (corner-methods.ts). */
export function roundedMethods(catalog: Pick<CatalogPort, 'offeredMethods'>, curve: string): string[] {
  return catalog.offeredMethods('corner').filter(method => {
    const making = method.parts ? CORNER_MAKING[method.parts] : undefined;
    return making && (!making.curves || making.curves.includes(curve));
  }).map(method => method.key);
}

/**
 * The piece's rounded corners as `change` would set them (D11), refused with the reason: a business that makes no rounded
 * corner of that curve, a leg its limits or its method's bend leave out, a corner the piece cannot round. Rounding a
 * corner sets the piece to the first rounded method the business offers that makes the curve (or keeps its own, when it
 * makes it); returning every corner to square takes the corners and the method off, so the piece saves as before.
 */
export function cornerChange(design: EditorDesign, change: CornerChange, catalog: CornerOptions['catalog']): { design: EditorDesign } | { refusal: string } {
  const merged = { ...design.corners, ...change }, flags = CARCASS_CORNERS.filter(at => merged[at]);
  if (!flags.length) {
    const { corners: _gone, ...square } = design, methods = { ...design.construction?.methods };
    if (!design.construction || !('corner' in methods)) return { design: square };
    delete methods['corner'];
    return { design: { ...square, construction: { ...constructionOf(design), methods: Object.keys(methods).length ? methods : undefined } } };
  }
  const curve = cornerCurve(merged.curve ?? cornerCurveOf(design)).key, offered = roundedMethods(catalog, curve);
  if (!offered.length) return { refusal: `Your workshop does not make ${cornerCurve(curve).label.toLowerCase()} corners.` };
  const own = pieceMethods(design)['corner'], method = own && offered.includes(own) ? own : offered[0]!;
  const corners: PieceCorners = { r: merged.r ?? startingLeg(catalog, design), curve, ...Object.fromEntries(flags.map(at => [at, true])) };
  const next = withMethodDefaults(withMethod({ ...design, corners }, 'corner', method), method, catalog);
  const refused = catalog.limits.refusal('cornerRadius', next, corners.r!);
  if (refused) return { refusal: refused.message };
  const problem = cornerProblem(next, corners);
  return problem ? { refusal: problem } : { design: next };
}

/** The leg a piece's corners start at: its own, else the business's default for its kind, else the platform's. */
function startingLeg(catalog: CornerOptions['catalog'], design: EditorDesign): number {
  if (design.corners?.r !== undefined) return design.corners.r;
  return catalog.stamp.parameters.get('cornerRadius').defaultFor(furnitureModule(design).key) ?? cornerRadiusOf(design);
}
/** The method's own parameters at the business's defaults, as a new piece built that way would be stamped (stamp-defaults.ts):
 * a corner rounded later still takes the workshop's blade, skin and least bends. A value the piece saves is kept. */
function withMethodDefaults(design: EditorDesign, method: string, catalog: CornerOptions['catalog']): EditorDesign {
  const kind = furnitureModule(design).key;
  let next = design;
  for (const key of METHODS.method('corner', method).parameters ?? []) {
    const setting = catalog.stamp.parameters.get(key as ParameterKey), entry = setting.parameter, value = setting.defaultFor(kind);
    if (key === 'cornerRadius' || value === undefined || !entry.assign || entry.saved(next) !== undefined) continue;
    if (value === entry.fallback(next) || !allows(setting.limitFor(next), value)) continue;
    next = entry.assign(next, value) ?? next;
  }
  return next;
}

/** What a business lets a piece's corners be (D11, D13): the curves it makes (none: nothing about corners shows), why each
 * corner cannot be rounded where it cannot, and what the size field offers for a curve (its limits on this piece). */
export interface CornerOffer {
  readonly curves: readonly { readonly key: string; readonly label: string }[];
  readonly blocked: Readonly<Record<CarcassCorner, string | null>>;
  size(curve: string, r: number): FieldChoices;
  /** The leg a rounding starts at: the business's default for the piece's kind, else the platform's. */
  readonly start: number;
}
export function cornerOffer(catalog: CornerOptions['catalog'], design: EditorDesign): CornerOffer {
  const curves = CORNER_CURVES.filter(c => roundedMethods(catalog, c.key).length).map(c => ({ key: c.key, label: c.label }));
  const r = cornerRadiusOf(design), curve = cornerCurveOf(design);
  const blocked = Object.fromEntries(CARCASS_CORNERS.map(at => [at, cornerBlocked({ ...design, corners: { r, curve, [at]: true } }, at)])) as Record<CarcassCorner, string | null>;
  return {
    curves, blocked, start: startingLeg(catalog, design),
    size(key, leg) {
      const method = roundedMethods(catalog, key)[0];
      const next = method ? withMethod({ ...design, corners: { ...design.corners, r: leg, curve: key, topLeft: true } }, 'corner', method) : design;
      return method ? fieldChoices(catalog.limits.limitFor('cornerRadius', next), leg) : { kind: 'list', values: [], title: '', disabled: true };
    },
  };
}

/** The corner command: one undo step, or a refusal reported with its reason. */
export function createCornerCommands(options: CornerOptions) {
  const { checkpoint, report, active, catalog } = options;
  return {
    setPieceCorners(change: CornerChange): boolean {
      const cabinet = active(), result = cornerChange(cabinet.state, change, catalog);
      if ('refusal' in result) { report(result.refusal); return false; }
      const before = JSON.stringify({ c: cabinet.state.corners, m: cabinet.state.construction?.methods });
      if (before === JSON.stringify({ c: result.design.corners, m: result.design.construction?.methods })) return false;
      checkpoint();
      const { corners, construction } = result.design;
      if (corners) cabinet.state.corners = corners; else delete cabinet.state.corners;
      if (construction) cabinet.state.construction = construction;
      return true;
    },
    /** Whether the piece rounds any corner. */
    roundsCorners: () => hasRoundedCorner(active().state),
  };
}
