import { FITTING_HARDWARE_KEYS } from '../../../catalogue/domain/hardware/fitting-hardware';
import { hardware } from '../../../catalogue/domain/hardware/hardware-registry';
import { fitting, type FittingKind } from '../../../design/domain/wardrobe/fittings';

/** Whether a fitting kind is offered: asked by every place that creates a fitting (B23). */
export type OffersFitting = (kind: string) => boolean;

/**
 * The one rule for whether a business offers a fitting kind, over the kinds it narrows to (`limit`, a business's
 * `fittingLimit`; undefined when it offers every kind, which is every kind the fittings registry knows: a kind it does not
 * know is never offered). Free space (`void`) is never refused: it has no menu and is not a choice.
 * Auto design (`plannerTakes`), the add command and the catalog checks ask it; `furnitureOffer.offersFitting` reads the
 * offered entries themselves, which answers the same for the platform's registry (the collection's items are `FITTINGS`).
 */
export function fittingOffered(limit: readonly FittingKind[] | undefined, kind: string): boolean {
  return kind === 'void' || (limit ? (limit as readonly string[]).includes(kind) : fitting(kind) !== undefined);
}

/** The kinds a business narrows its fittings to, from its offered and known `fittings` entries: undefined when it offers
 * every known kind. `furnitureOffer.fittingLimit` (what Auto design and the add command are told) and the catalog checks
 * read it and ask `fittingOffered`. */
export function fittingLimitOf(offered: readonly { readonly item: { readonly key: string } }[], everyItem: readonly unknown[]): readonly FittingKind[] | undefined {
  return offered.length < everyItem.length ? Object.freeze(offered.map(entry => entry.item.key as FittingKind)) : undefined;
}

/** A business's offered items of a collection, by its key; undefined where the collection narrows nothing (one the
 *  registries do not hold, in a check run with a test's own registries). */
export type OfferedItems = (collection: string) => readonly unknown[] | undefined;

/** Whether the business offers what a fitting is built with: every alternatives entry it names that has a collection
 *  offers at least one item. Parts and sizes have no collection and come with their set (B48). */
export function fittingHardwareOffered(kind: string, offered: OfferedItems): boolean {
  return (fitting(kind)?.hardware ?? []).every(name => {
    const entry = hardware(FITTING_HARDWARE_KEYS[name]);
    if (entry?.variantChoice !== 'alternatives' || !entry.collection) return true;
    const items = offered(entry.collection.key);
    return items === undefined || items.length > 0;
  });
}

/** The one answer to which fittings a business offers (B48): its offered `fittings` entries whose hardware it offers
 *  (`fittingHardwareOffered`). `furnitureOffer` and the catalog checks read it, and derive `fittingLimitOf` from it. */
export function offeredFittings<E extends { readonly item: { readonly key: string } }>(entries: readonly E[], offered: OfferedItems): readonly E[] {
  return entries.filter(entry => fittingHardwareOffered(entry.item.key, offered));
}
