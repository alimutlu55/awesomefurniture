import { setOffer, type SetOffer } from '../domain/sets/set-offer';
import { type StudioContext, studioContext, type CatalogForStudio } from '../../catalogue/domain/studio-context';
import { furnitureOffer, type FurnitureOffer } from '../../furniture/domain/furniture-offer';
import type { CatalogForKnownItems } from '../../catalogue/domain/known-items';
import type { ParameterLimits } from '../../catalogue/domain/parameter-limits-port';

/**
 * What a spec is held to: what the business offers, the items it knows and the sizes it allows, read from its catalog once
 * and handed to everything that builds a spec, checks one or lists what a spec can ask for.
 */

/** What a business offers that a spec is held to (B23), and the items it knows (B67): its own hinges, styles and decors
 * pass the fronts checks, and their texts name what it offers. Made by `specOffer`, from one catalog. */
export type SpecOffer = Pick<FurnitureOffer, 'offersKind' | 'offersShape' | 'offersFitting' | 'fittingLimit' | 'offersPreset' | 'storagePresets' | 'kitchenPresets' | 'offersKitchenPreset'> & SetOffer & {
  /** The studio context: the build's scene commands and new pieces are made under it (B78). */
  readonly studioCtx: StudioContext;
  /** What the business allows each setting to be (B69): a spec's reveal keeps to it, as the editor's commands do. */
  readonly limits: ParameterLimits;
};

const specOffers = new WeakMap<object, SpecOffer>();

/** What a spec is held to under `catalog`: its offer (B23) and the items it knows, from the same catalog. */
export function specOffer(catalog: CatalogForStudio & CatalogForKnownItems): SpecOffer {
  const existing = specOffers.get(catalog);
  if (existing) return existing;
  const offer = createSpecOffer(studioContext(catalog));
  specOffers.set(catalog, offer);
  return offer;
}

/** The same, from a catalog's port: the page's, which carries the source its workers resolve their own catalog from. */
export function createSpecOffer(studioCtx: StudioContext): SpecOffer {
  const existing = specOffers.get(studioCtx);
  if (existing) return existing;
  const furniture = furnitureOffer(studioCtx), offer: SpecOffer = Object.freeze({ ...furniture, ...setOffer(studioCtx, furniture), studioCtx, limits: studioCtx.limits });
  specOffers.set(studioCtx, offer);
  return offer;
}
