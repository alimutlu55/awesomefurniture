import { constructionOf } from '../make/saved-construction';
import { type Construction } from '../../../design/domain/make/make-construction';
import { hardware } from './hardware-registry';
import type { HardwareEntry, HardwareVariantSpec } from './hardware-types';
import type { StudioContext } from '../studio-context';

/** What `pieceVariant` reads of a piece: its saved construction. */
export interface HardwareChoiceDesign { readonly construction?: Partial<Construction> | undefined }

/** The entry's platform product: its default variant, else its first. */
function platformVariant(entry: HardwareEntry): HardwareVariantSpec {
  const variants = entry.variants ?? [];
  const found = variants.find(variant => variant.key === entry.defaultVariant) ?? variants[0];
  if (!found) throw new Error(`Hardware entry "${entry.key}" has no variant`);
  return found;
}

/** An item of the entry's collection by id: for an entry with a collection, `known`'s or the installed catalog's (own
 * products included); for an entry without one, its own variants. Undefined where it is not known. */
function variantById(studioCtx: StudioContext, entry: HardwareEntry, id: string): HardwareVariantSpec | undefined {
  if (entry.collection) return studioCtx.get(entry.collection.key, id)?.item as HardwareVariantSpec | undefined;
  return entry.variants?.find(variant => variant.key === id);
}

/**
 * The variant of an entry a piece uses (B48): the one it saved in `construction.hardware`, looked up in the installed
 * catalog's items, else among the entry's variants; else the entry's default. A saved id no longer known reads as the
 * default (the codec refuses unknown ids on load, so this is only for a design built in memory).
 */
export function pieceVariant(studioCtx: StudioContext, design: HardwareChoiceDesign, entry: HardwareEntry): HardwareVariantSpec {
  const saved = design.construction?.hardware?.[entry.key];
  return (saved !== undefined ? variantById(studioCtx, entry, saved) : undefined) ?? platformVariant(entry);
}

/** The piece with `id` saved as its choice for the entry; the piece unchanged when `pieceVariant` already gives it. Only a
 * choice that differs from the platform's is saved: choosing the platform's again removes the saved one. */
export function withHardwareVariant<Design extends HardwareChoiceDesign>(studioCtx: StudioContext, design: Design, entryKey: string, id: string): Design {
  const entry = hardware(entryKey);
  if (!entry) throw new Error(`Unknown hardware entry "${entryKey}"`);
  if (pieceVariant(studioCtx, design, entry).key === id) return design;
  const construction = constructionOf(design);
  const { [entryKey]: _replaced, ...others } = construction.hardware ?? {};
  const saved = id === platformVariant(entry).key ? others : { ...others, [entryKey]: id };
  return { ...design, construction: constructionOf({ construction: { ...construction, hardware: saved } }) };
}

/** An item of an entry's collection by id, for a list that names it (Make's buy list and panel, the hardware list):
 * installed items first, else the entry's variants. Undefined for an unknown entry or id. */
export function hardwareVariant(studioCtx: StudioContext, entryKey: string, id: string): HardwareVariantSpec | undefined {
  const entry = hardware(entryKey);
  return entry ? variantById(studioCtx, entry, id) : undefined;
}

/** How a list names an own product: its name, and its code beside it (`Sockel 120 · SK120`), as own hinges are named. */
export const hardwareVariantName = (variant: Pick<HardwareVariantSpec, 'name' | 'code'>): string => variant.code ? `${variant.name} · ${variant.code}` : variant.name;

/** The own product an `item` names on a fitting of an entry with a collection (B48); undefined for any other fitting, so
 * hinges and handles keep their own lookups and a platform fitting its label. */
export function ownHardwareItem(studioCtx: StudioContext, kind: string, item: string | undefined): HardwareVariantSpec | undefined {
  return item !== undefined && hardware(kind)?.collection ? hardwareVariant(studioCtx, kind, item) : undefined;
}

/** The product a list gives a line of its own, by name and price: a business's own, of any kind of hardware, or one that
 * states what it costs. Undefined for the rest, which a list adds up by what they are ("Hinge 110°"). */
export function listedProduct(studioCtx: StudioContext, kind: string, item: string | undefined): Pick<HardwareVariantSpec, 'name' | 'code' | 'priceEur'> | undefined {
  const entry = hardware(kind), key = entry?.itemsIn ?? entry?.collection?.key, found = key && item !== undefined ? studioCtx.get(key, item) : undefined;
  // A set made in fixed sizes is no business's choice: the one the opening takes, by name, at its own price.
  if (entry?.variantChoice === 'sizes') return entry.variants?.find(v => v.key === item && v.set);
  const product = found?.item as Pick<HardwareVariantSpec, 'name' | 'code' | 'priceEur'> | undefined;
  return found?.layer === 'own' || product?.priceEur !== undefined ? product : undefined;
}

/** What a list says under the products in it that are set out by a maker's sheet: each once, with the sheet. */
export const sheetNotes = (studioCtx: StudioContext, lines: readonly { readonly kind: string; readonly item?: string | undefined }[]): string[] =>
  [...new Set(lines.map(line => ownHardwareItem(studioCtx, line.kind, line.item)))].flatMap(product => product?.sheet
    ? [`${hardwareVariantName(product)}: set out by its maker's sheet, ${product.sheet}. Check the maker's template before drilling.`] : []);

/** A fitting of an entry with a generated collection (a leg, a flap stay, a rail...) carrying the product the piece uses as
 * its `item` where that is not the platform's (B48), so Make's buy list and the hardware list name it; a platform piece's
 * fittings come back as they are. Hinges and handles name theirs where Make pushes them. */
export function withPieceItem<F extends { readonly kind: string; readonly item?: string | undefined; readonly cargo?: unknown }>(
  studioCtx: StudioContext, design: HardwareChoiceDesign, fitting: F,
): F {
  // A cargo pull-out's slides are the cargo mechanism's own, a part of its set, not the piece's drawer runners.
  const entry = fitting.item === undefined && fitting.cargo === undefined ? hardware(fitting.kind) : undefined;
  if (!entry?.collection) return fitting;
  const variant = pieceVariant(studioCtx, design, entry);
  return variant.key === entry.defaultVariant ? fitting : { ...fitting, item: variant.key };
}
