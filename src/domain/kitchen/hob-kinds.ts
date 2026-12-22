import type { EditorDesign } from '../wardrobe/editor-design';
import { fitting } from '../wardrobe/fittings';
import { kitchenUnit } from './kitchen-units';

/**
 * The kinds of hob, and how far over each the underside of a cooker hood hangs at the least (cm, from the top of the
 * worktop the hob sits in). THIS IS THE ONLY PLACE THAT DEFINES ONE: the Size panel's buttons, how the hob is drawn, a
 * design spec and the hood's rules (hood-over-hob.ts) read it. A business may offer fewer of them (the `hob-kinds`
 * collection) and set its own distances (kitchen-parameters.ts).
 *
 * The distances: Bosch gives 50 cm over induction and 65 cm over gas
 * (https://bosch-home.co.uk/customer-service/get-support/installation-hub/chimney-hoods-tips); Teka gives 55 to 60 cm over
 * induction or ceramic and 65 to 70 cm over gas (https://www.teka.com/global/?p=151642), so ceramic, which Bosch leaves out,
 * takes Teka's 55. The sheet of the hood that is bought always wins, and what a person reads says so.
 */
export interface HobKindDef {
  readonly key: string;
  readonly label: string;
  /** The least clear height from the worktop to the hood. */
  readonly hood: number;
  /** What stands on its glass: rings of light, or gas burners under pan supports. */
  readonly look: 'rings' | 'burners';
}

export const HOB_KINDS = [
  { key: 'induction', label: 'Induction', hood: 50, look: 'rings' },
  { key: 'ceramic', label: 'Ceramic', hood: 55, look: 'rings' },
  { key: 'gas', label: 'Gas', hood: 65, look: 'burners' },
] as const satisfies readonly HobKindDef[];
export type HobKind = typeof HOB_KINDS[number]['key'];
/** What a hob saved without its kind is: every hob made before there was a choice. */
export const UNSAVED_HOB_KIND: HobKind = 'induction';

type HobDesign = Pick<EditorDesign, 'secs' | 'n' | 'unit' | 'product'> & { readonly hobKind?: HobKind | undefined };
const HOB = 'hob';
/** Whether a fitting of this kind is a hob set in the worktop over it (a cabinet with its hob built in). */
export const isHobFitting = (kind: string) => kind === HOB;
/** Whether a piece is a hob on a worktop, or a cabinet with one built in: what has a kind of hob to choose. */
export const hasHob = (design: Pick<HobDesign, 'secs' | 'n' | 'unit' | 'product'>): boolean => design.product === 'kitchen'
  && (kitchenUnit(design.unit).fixture === HOB || design.secs.slice(0, design.n).flat().some(item => isHobFitting(item.k)));
export const hobKindOf = (design: { readonly hobKind?: HobKind | undefined }): HobKindDef & { readonly key: HobKind } =>
  HOB_KINDS.find(kind => kind.key === (design.hobKind ?? UNSAVED_HOB_KIND))!;
/** The same piece with another kind of hob; the kind an unsaved one is leaves nothing saved. */
export function withHobKind<D extends HobDesign>(design: D, kind: HobKind): D {
  const { hobKind: _was, ...rest } = design;
  return hasHob(design) && kind !== UNSAVED_HOB_KIND ? { ...rest, hobKind: kind } as D : rest as D;
}

/** Whether a piece is a cooker hood: it holds a fitting that hangs on the wall with nothing under it. */
export const holdsHood = (design: Pick<EditorDesign, 'secs' | 'n'>): boolean =>
  design.secs.slice(0, design.n).flat().some(item => fitting(item.k)?.fits.stands === 'hung');
