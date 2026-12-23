import { constructionOf } from '../../../catalogue/domain/make/saved-construction';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { BASE } from '../construction/base-methods';
import { familyDefault } from '../../../catalogue/domain/construction/method-registry';
import { choiceRefusal } from '../construction/method-choice';
import { allows } from '../../../catalogue/domain/construction/parameter-limit';
import { withMethod } from '../construction/piece-methods';
import { furnitureTraits } from '../../../design/domain/furniture/furniture-traits';
import { kindStand, type PieceStand } from '../../../design/domain/furniture/piece-stand';
import { LEGS_METHOD, offeredLegs, onFurnitureLegs } from '../stand-choice';
import { FURNITURE_LEG_ENTRY, legForm, legSpec } from '../../../catalogue/domain/hardware/furniture-legs-hardware';
import { HARDWARE_PIECES_SLOT } from '../../../catalogue/domain/hardware/hardware-collections';
import type { HardwareVariantSpec } from '../../../catalogue/domain/hardware/hardware-types';
import { DEFAULT_LEG_FINISH, type LegFinishKey } from '../../../design/domain/hardware/leg-finishes';
import { pieceVariant, withHardwareVariant } from '../../../catalogue/domain/hardware/piece-variants';
import { isDefaultConstruction, type Construction } from '../../../design/domain/make/make-construction';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { withInside } from './inside-change';
import { plinthOf } from './plinth-values';

/** What of a piece's legs is set: the product (a leg of the studio's collection), how tall, and a wooden one's colour. */
export interface LegsChange { readonly style?: string | undefined; readonly heightMm?: number | undefined; readonly finish?: LegFinishKey | undefined }
export type LegsChanged = { readonly design: EditorDesign } | { readonly refusal: string };

/** The height a piece is first put on legs at, millimetres; a leg not sold in it, at its nearest. */
const START_MM = 150;

/** The heights a leg is sold in that the studio lets this piece stand at, millimetres. */
export function legHeights(studioCtx: StudioContext, design: EditorDesign, product: HardwareVariantSpec): number[] {
  const limit = studioCtx.limits.limitFor(studioCtx, 'plinthHeight', onLegs(studioCtx, design, product.key));
  return legSpec(product).heightsMm.filter(mm => allows(limit, mm / 10));
}

/** Its saved construction, or none where it says nothing beyond the defaults. */
const saved = (construction: Partial<Construction>) => { const full = constructionOf({ construction }); return isDefaultConstruction(full) ? undefined : full; };
const withConstruction = (design: EditorDesign, construction: Construction | undefined): EditorDesign => {
  const { construction: _was, ...rest } = design;
  return construction ? { ...rest, construction } : rest;
};

/** The piece saved as standing on the leg `style`, nothing inside it changed yet. */
function onLegs(studioCtx: StudioContext, design: EditorDesign, style: string): EditorDesign {
  const { stands: _stands, ...rest } = design, raised: EditorDesign = kindStand(design) === 'plinth' ? rest : { ...rest, stands: 'plinth' };
  return withHardwareVariant(studioCtx, withMethod(raised, BASE.key, LEGS_METHOD), FURNITURE_LEG_ENTRY.key, style);
}

/**
 * The piece on legs, or on other ones: the one way they are set, by a person or an agent. The piece keeps its outer height:
 * longer legs take from the inside at its top, as a taller plinth does (inside-change.ts), so shorter ones give it back.
 * Refused, with what to do, where legs cannot carry the piece or the inside cannot give them their height.
 */
export function withLegs(studioCtx: StudioContext, design: EditorDesign, change: LegsChange = {}): LegsChanged {
  const offered = offeredLegs(studioCtx), now = pieceVariant(studioCtx, design, FURNITURE_LEG_ENTRY), standing = onFurnitureLegs(design);
  const product = change.style === undefined ? standing || offered.some(leg => leg.key === now.key) ? now : offered[0] : offered.find(leg => leg.key === change.style);
  if (!product) return { refusal: change.style === undefined ? 'Legs are not offered here.' : 'These legs are not offered here.' };
  const stood = onLegs(studioCtx, design, product.key), cannot = choiceRefusal(studioCtx, stood, BASE.key, LEGS_METHOD);
  if (cannot) return { refusal: `${cannot[0]!.toUpperCase()}${cannot.slice(1)}.` };
  const heights = legHeights(studioCtx, design, product), wanted = change.heightMm ?? (standing ? Math.round(plinthOf(design) * 10) : START_MM);
  if (!heights.length) return { refusal: `${product.name}: none of its heights can be used here.` };
  if (change.heightMm !== undefined && !heights.includes(wanted)) return { refusal: `${product.name}: it comes ${list(heights)} cm tall here.` };
  const nearest = heights.reduce((best, mm) => Math.abs(mm - wanted) < Math.abs(best - wanted) ? mm : best);
  const wooden = legForm(product).material === 'wood', { legFinish, ...construction } = constructionOf(stood);
  if (change.finish !== undefined && !wooden) return { refusal: `${product.name}: it is metal and takes the colour of the piece's handles.` };
  const finish = change.finish ?? legFinish ?? DEFAULT_LEG_FINISH;
  const fits = (heightMm: number) => {
    const next: EditorDesign = { ...stood, plinthHeight: heightMm / 10, construction: constructionOf({ construction: { ...construction, legFinish: finish } }) };
    return withInside(studioCtx, design, next);
  };
  // A low piece whose inside cannot give up the usual height is put on the tallest shorter legs it can.
  const shorter = heights.filter(mm => mm < nearest).sort((a, b) => b - a);
  for (const heightMm of standing || change.heightMm !== undefined ? [nearest] : [nearest, ...shorter]) {
    const fitted = fits(heightMm);
    if ('design' in fitted) return fitted;
  }
  const heightMm = change.heightMm === undefined && !standing ? shorter.at(-1) ?? nearest : nearest, by = Math.round((heightMm / 10 - plinthOf(design)) * 10) / 10;
  return { refusal: `Legs ${heightMm / 10} cm tall take ${by} cm from the inside, and what stands in it cannot give that. Make it taller first${heights.some(mm => mm < heightMm) ? ', or choose shorter legs' : ''}.` };
}
const list = (heights: readonly number[]) => heights.map(mm => String(mm / 10)).join(', ').replace(/, ([^,]+)$/, ' or $1');

/** The piece off its legs, standing as `stand`: its base, its plinth's height and the leg a new piece would have as the studio
 * makes a new piece of its kind, so a piece put on legs and back is as it was. */
export function withoutLegs(studioCtx: StudioContext, design: EditorDesign, stand: PieceStand): LegsChanged {
  const kind = furnitureTraits(design).key, { plinthHeight: _legs, stands: _stands, ...rest } = design;
  const { methods, hardware, legFinish: _finish, ...construction } = constructionOf(design);
  const { [BASE.key]: _base, ...others } = methods ?? {}, { [FURNITURE_LEG_ENTRY.key]: _leg, ...products } = hardware ?? {};
  const base = studioCtx.defaultMethod(BASE.key, kind), leg = studioCtx.stamp.collections.get(FURNITURE_LEG_ENTRY.collection!.key as never).defaultFor(HARDWARE_PIECES_SLOT, kind);
  const plinth = studioCtx.stamp.parameters.get('plinthHeight').defaultFor(kind), plain: EditorDesign = stand === kindStand(design) ? rest : { ...rest, stands: stand };
  const next: EditorDesign = withConstruction({ ...plain, ...(plinth !== undefined && plinth !== plinthOf({ ...plain, stands: 'plinth' }) ? { plinthHeight: plinth } : {}) }, saved({ ...construction,
    methods: base === undefined || base === familyDefault(BASE, kind) ? others : { ...others, [BASE.key]: base },
    hardware: leg === undefined || leg === FURNITURE_LEG_ENTRY.defaultVariant ? products : { ...products, [FURNITURE_LEG_ENTRY.key]: leg } }));
  const fitted = withInside(studioCtx, design, next);
  return 'design' in fitted ? fitted : { refusal: `A plinth ${plinthOf(next)} cm high takes more from the inside than its legs did, and what stands in it cannot give that. Make it taller first.` };
}
