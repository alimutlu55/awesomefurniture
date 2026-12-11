import { installedItems } from '../catalog/installed-items';
import { constructionOf, type Construction } from '../make/make-construction';
import { hardware } from './hardware-registry';
import type { HardwareEntry, HardwareVariantSpec } from './hardware-types';

/** What `pieceVariant` reads of a piece: its saved construction. */
export interface HardwareChoiceDesign { readonly construction?: Partial<Construction> | undefined }

/** The entry's platform product: its default variant, else its first. */
function platformVariant(entry: HardwareEntry): HardwareVariantSpec {
  const variants = entry.variants ?? [];
  const found = variants.find(variant => variant.key === entry.defaultVariant) ?? variants[0];
  if (!found) throw new Error(`Hardware entry "${entry.key}" has no variant`);
  return found;
}

/** An item of the entry's collection by id: the installed catalog's (own products included) first, else the entry's own
 * variants. Undefined where neither knows it. */
function variantById(entry: HardwareEntry, id: string): HardwareVariantSpec | undefined {
  const installed = entry.collection ? installedItems()?.get(entry.collection.key, id)?.item as HardwareVariantSpec | undefined : undefined;
  return installed ?? entry.variants?.find(variant => variant.key === id);
}

/**
 * The variant of an entry a piece uses (B48): the one it saved in `construction.hardware`, looked up in the installed
 * catalog's items, else among the entry's variants; else the entry's default. A saved id no longer known reads as the
 * default (the codec refuses unknown ids on load, so this is only for a design built in memory).
 */
export function pieceVariant(design: HardwareChoiceDesign, entry: HardwareEntry): HardwareVariantSpec {
  const saved = design.construction?.hardware?.[entry.key];
  return (saved !== undefined ? variantById(entry, saved) : undefined) ?? platformVariant(entry);
}

/** The piece with `id` saved as its choice for the entry; the piece unchanged when `pieceVariant` already gives it. Only a
 * choice that differs from the platform's is saved: choosing the platform's again removes the saved one. */
export function withHardwareVariant<Design extends HardwareChoiceDesign>(design: Design, entryKey: string, id: string): Design {
  const entry = hardware(entryKey);
  if (!entry) throw new Error(`Unknown hardware entry "${entryKey}"`);
  if (pieceVariant(design, entry).key === id) return design;
  const construction = constructionOf(design);
  const { [entryKey]: _replaced, ...others } = construction.hardware ?? {};
  const saved = id === platformVariant(entry).key ? others : { ...others, [entryKey]: id };
  return { ...design, construction: constructionOf({ construction: { ...construction, hardware: saved } }) };
}

/** An item of an entry's collection by id, for a list that names it (Make's buy list and panel, the hardware list):
 * installed items first, else the entry's variants. Undefined for an unknown entry or id. */
export function hardwareVariant(entryKey: string, id: string): HardwareVariantSpec | undefined {
  const entry = hardware(entryKey);
  return entry ? variantById(entry, id) : undefined;
}
