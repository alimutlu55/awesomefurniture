import type { StudioContext } from '../catalog/studio-context';
import { BASE } from '../construction/base-methods';
import { METHODS } from '../construction/methods';
import { builtMethodKeys, pieceMethods } from '../construction/piece-methods';
import { FURNITURE_LEG_ENTRY } from '../hardware/furniture-legs-hardware';
import type { HardwareVariantSpec } from '../hardware/hardware-types';
import type { EditorDesign } from '../wardrobe/editor-design';
import { hasPlinth } from '../wardrobe/plinth-values';
import { furnitureModule } from './furniture';
import { STAND_LABELS, standOf, type PieceStand } from './piece-stand';

/**
 * How a piece stands as a person chooses it in Size and an agent sets it: a plinth's piece may stand on legs in sight
 * instead. That one is a base method (`construction.methods.base`), the piece raised on its base as on a plinth (`stands` stays `plinth`,
 * `plinthOf` is the legs' height), so everything that reads how high the carcass stands reads it as it always has.
 */
export type StandChoice = PieceStand | 'legs';
export const STAND_CHOICES = ['plinth', 'legs', 'floor', 'wall'] as const satisfies readonly StandChoice[];
export const STAND_CHOICE_LABELS: Readonly<Record<StandChoice, string>> = { ...STAND_LABELS, legs: 'On legs' };

/** The base method of legs in sight. */
export const LEGS_METHOD = 'open-legs';

/** Whether a piece stands on furniture legs, the floor under it in sight: the one place that says so. */
export const onFurnitureLegs = (design: EditorDesign): boolean => hasPlinth(design) && builtMethodKeys(design)[BASE.key] === LEGS_METHOD;
/** Whether it is set to stand on them, even where it cannot as it is now. */
export const setOnLegs = (design: EditorDesign): boolean => hasPlinth(design) && pieceMethods(design)[BASE.key] === LEGS_METHOD;
/** Why a piece set on legs can stand on them no longer (a section opened to the floor, a bottom corner rounded, made too
 * shallow), with what to do, or nothing: the gate every edit passes asks it (application/projects/misfit.ts). */
export const legsLost = (design: EditorDesign): string | undefined => setOnLegs(design) ? METHODS.method(BASE.key, LEGS_METHOD).cannotBuild?.(design) : undefined;
export const standChoiceOf = (design: EditorDesign): StandChoice => onFurnitureLegs(design) ? 'legs' : standOf(design);

/** The furniture legs the business offers, in its order. */
export const offeredLegs = (studioCtx: Pick<StudioContext, 'offered'>): readonly HardwareVariantSpec[] =>
  studioCtx.offered(FURNITURE_LEG_ENTRY.collection!.key).map(entry => entry.item as HardwareVariantSpec);

/** Whether the business stands a piece on legs in sight at all: it offers both the way of building and a leg. */
export const offersLegs = (studioCtx: StudioContext): boolean =>
  offeredLegs(studioCtx).length > 0 && studioCtx.offeredMethods(BASE.key).some(method => method.key === LEGS_METHOD);

/** The ways the piece may stand here: its kind's (`FurnitureModule.stands`), and on legs where it may stand on a plinth and the
 * business offers both the way of building and a leg. */
export function standChoices(studioCtx: StudioContext, design: EditorDesign): StandChoice[] {
  const module = furnitureModule(design), stands = module.stands(design, studioCtx);
  const legs = !module.sharedPlinth && stands.includes('plinth') && offersLegs(studioCtx);
  return STAND_CHOICES.filter(choice => choice === 'legs' ? legs || onFurnitureLegs(design) : stands.includes(choice));
}
