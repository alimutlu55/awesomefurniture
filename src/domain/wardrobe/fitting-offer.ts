import { fitting, type FittingKind } from './fittings';

/** Whether a fitting kind is offered: asked by every place that creates a fitting (B23). */
export type OffersFitting = (kind: string) => boolean;

/**
 * The one rule for whether a business offers a fitting kind, over the kinds it narrows to (`limit`, a business's
 * `fittingLimit`; undefined when it offers every kind, which is every kind the fittings registry knows: a kind it does not
 * know is never offered). Free space (`void`) is never refused: it has no menu and is not a choice.
 * `furnitureOffer.offersFitting`, Auto design (`plannerTakes`) and the add command all ask it.
 */
export function fittingOffered(limit: readonly FittingKind[] | undefined, kind: string): boolean {
  return kind === 'void' || (limit ? (limit as readonly string[]).includes(kind) : fitting(kind) !== undefined);
}

/** The kinds a business narrows its fittings to, from its offered and known `fittings` entries: undefined when it offers
 * every known kind. `furnitureOffer.fittingLimit` and the catalog checks read it, so both ask `fittingOffered` alike. */
export function fittingLimitOf(offered: readonly { readonly item: { readonly key: string } }[], known: readonly unknown[]): readonly FittingKind[] | undefined {
  return offered.length < known.length ? Object.freeze(offered.map(entry => entry.item.key as FittingKind)) : undefined;
}
