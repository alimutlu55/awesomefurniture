import { defineParameter, nameInSentence, type ParameterAssignContext, type ParameterDesign, type ParameterRange } from '../construction/parameter-registry';
import { fitting, fittingHeightPlatformMm, suits, HEIGHT_SET_KINDS, type FittingDef, type HeightSetKind } from '../wardrobe/fittings';
import { fittingHeightFallbackMm, savedFittingHeightMm, type HeightSide } from '../wardrobe/fitting-size-values';
import { isCabinetPiece, isKitchenCarcass } from './board-values';
import { constructionOf, type Construction } from './make-construction';

/**
 * Each fitting kind's lowest and highest height as parameters (B50), generated from the fitting entries: two for every
 * kind with height settings (`hasHeightSettings`: a kind with an Add item menu that is not an appliance), so a new fitting
 * brings its own. Whole mm on the 5 mm step inside the entry's heights; saved together under
 * `construction.fittingHeightsMm` and read through wardrobe/fitting-size-values.ts. No editor field: a business sets them
 * and new pieces are stamped with them, lowest before highest so a valid pair always stamps.
 */

const SIDE_KEY = { min: 'MinHeight', max: 'MaxHeight' } as const;
const SIDE_LABEL = { min: 'lowest height', max: 'highest height' } as const;
const SIDE_HELP = { min: 'lowest', max: 'highest' } as const;
const other = (side: HeightSide): HeightSide => side === 'min' ? 'max' : 'min';

/** The piece's value on one side in mm: saved, else the entry's. */
const heightMm = (design: ParameterDesign, kind: HeightSetKind, side: HeightSide) =>
  savedFittingHeightMm(design, kind, side) ?? fittingHeightFallbackMm(kind, side, design);
/** The lowest height may not rise above the piece's highest, nor the highest fall below its lowest. */
const pairRange = (kind: HeightSetKind, side: HeightSide) => (design: ParameterDesign, platform: ParameterRange): ParameterRange =>
  side === 'min' ? { min: platform.min, max: Math.min(platform.max, heightMm(design, kind, 'max')) }
    : { min: Math.max(platform.min, heightMm(design, kind, 'min')), max: platform.max };
/** Items of this kind in the piece whose height the new limits would leave outside them (cm). */
function itemsOutside(design: ParameterDesign, kind: HeightSetKind, min: number, max: number): number[] {
  return design.secs.slice(0, design.n).flat().filter(item => item.k === kind).map(item => item.h)
    .filter(h => h * 10 < min - .1 || h * 10 > max + .1);
}

/** A fitting entry with height settings, as these parameters read it. */
type HeightSetDef<Kind extends HeightSetKind> = FittingDef & { readonly key: Kind };

function heightParameter<const Kind extends HeightSetKind, const Side extends HeightSide>(def: HeightSetDef<Kind>, side: Side) {
  const kind = def.key;
  const platform = fittingHeightPlatformMm(def);
  // Its heights are set where it suits (D4): a drawer or a shelf in wardrobes and kitchen units alike, each kind of furniture
  // with its own default; a kind at home in one (a rail, a cargo pull-out) there, its entry's elsewhere.
  const appliesTo = suits(kind, 'wardrobe') && suits(kind, 'kitchen') ? (design: ParameterDesign) => isCabinetPiece(design) || isKitchenCarcass(design)
    : suits(kind, 'wardrobe') ? isCabinetPiece : isKitchenCarcass;
  const range = pairRange(kind, side);
  const key = `${kind}${SIDE_KEY[side]}` as `${Kind}${typeof SIDE_KEY[Side]}`;
  const assign = (design: ParameterDesign, mm: number, context?: ParameterAssignContext): ParameterDesign | null => {
    if (!appliesTo(design)) return null;
    const allowed = range(design, platform);
    if (mm < allowed.min || mm > allowed.max) {
      context?.onReject?.('outside-range', `${key} ${mm} mm is outside ${allowed.min}–${allowed.max} mm`);
      return null;
    }
    const limits = { [side]: mm, [other(side)]: heightMm(design, kind, other(side)) } as { min: number; max: number };
    const outside = itemsOutside(design, kind, limits.min, limits.max);
    if (outside.length) {
      context?.onReject?.('does-not-fit', `${key} ${mm} mm leaves a ${def.name.toLowerCase()} of ${outside[0]} cm in the piece outside ${limits.min}–${limits.max} mm`);
      return null;
    }
    const saved = constructionOf(design).fittingHeightsMm ?? {};
    const heights = { ...saved, [kind]: { ...saved[kind], [side]: mm } };
    const construction: Construction = constructionOf({ construction: { ...constructionOf(design), fittingHeightsMm: heights } });
    return { ...structuredClone(design), construction };
  };
  return defineParameter({
    key, unit: 'mm', platform, levels: ['business', 'piece'], group: 'fittingHeights', field: false,
    label: `${def.name}: ${SIDE_LABEL[side]}`,
    // No article before the name: "a open shelf" and "a upper boxes" would read wrong.
    help: `The ${SIDE_HELP[side]} height this business allows for the ${nameInSentence(def.name)} fitting.`,
    ...(side === 'min' ? { atMost: `${kind}${SIDE_KEY.max}` } : {}),
    // A kind added after profiles were written: one written before reads its heights as the platform's, where it suits.
    ...(def.addedLater ? { addedLater: { defaults: { ...(suits(kind, 'wardrobe') ? { wardrobe: platform[side] } : {}),
      ...(suits(kind, 'kitchen') ? { kitchen: platform[side] } : {}) } } } : {}),
    ...(def.formerKeys?.length ? { formerKeys: def.formerKeys.map(former => `${former}${SIDE_KEY[side]}`) } : {}),
    // A profile written before C4: the kinds merged into this one fold into it, and a kitchen default it does not state
    // (a kind that now suits kitchen units too) is the merged kinds' lowest or highest, else its wardrobe default.
    ...(suits(kind, 'wardrobe') && suits(kind, 'kitchen') ? { merges: { keys: (def.mergedKeys ?? []).map(m => `${m}${SIDE_KEY[side]}`),
      defaults: side === 'min' ? 'least' as const : 'most' as const, from: { kitchen: 'wardrobe' } } } : {}),
    saved: design => appliesTo(design) ? savedFittingHeightMm(design, kind, side) : undefined,
    fallback: design => fittingHeightFallbackMm(kind, side, design),
    range, assign, appliesTo,
  });
}

/** A fitting entry's two height parameters, its lowest then its highest. */
export const fittingHeightParameters = <const Kind extends HeightSetKind>(def: HeightSetDef<Kind>) =>
  [heightParameter(def, 'min'), heightParameter(def, 'max')] as const;
/** Every generated height parameter: for each kind with height settings, its lowest then its highest. */
export const FITTING_HEIGHT_PARAMETERS = HEIGHT_SET_KINDS.flatMap(kind => fittingHeightParameters(fitting(kind) as HeightSetDef<typeof kind>));
/** The keys of a kind's two height parameters. */
export const fittingHeightKeys = <const Kind extends HeightSetKind>(kind: Kind) =>
  ({ min: `${kind}${SIDE_KEY.min}`, max: `${kind}${SIDE_KEY.max}` }) as { readonly min: `${Kind}MinHeight`; readonly max: `${Kind}MaxHeight` };
