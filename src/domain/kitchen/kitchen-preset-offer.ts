import { givesWay } from '../wardrobe/fittings';
import type { KitchenPreset } from './kitchen-design';

/**
 * Whether a business offers a kitchen preset (B23): it allows the preset, the preset's unit type, and every fitting in
 * the preset's parts, the fittings a new unit of it is created with (but Shelves, which a unit goes without: `givesWay`); and a worktop fixture's appliance (B47: a sink or hob
 * on the worktop is offered only with its fitting). Derived, never an error: a business that narrows
 * its fittings need not list presets too. A leaf, so the catalog checks (which the server reaches) share the rule with
 * `furnitureOffer` without reaching it.
 */
export interface KitchenPresetChoices {
  presets(key: string): boolean;
  units(key: string): boolean;
  fittings(kind: string): boolean;
  /** The fitting a unit stands for when it is an appliance on its own (`unitAppliance`, kitchen-design.ts), else undefined. */
  appliance(unit: string): string | undefined;
}

export const kitchenPresetOffered = (preset: KitchenPreset, offered: KitchenPresetChoices): boolean => {
  const appliance = offered.appliance(preset.unit);
  return offered.presets(preset.key) && offered.units(preset.unit) && (appliance === undefined || offered.fittings(appliance))
    && (preset.parts as readonly (readonly [string, number])[]).every(([kind]) => offered.fittings(kind) || givesWay(kind));
};

/** A new unit's contents under the business: Shelves it does not offer are left out (the unit is empty behind its door);
 * every other part is one the preset is offered with. */
export function offeredContents<D extends { readonly secs: readonly (readonly { readonly k: string }[])[] }>(design: D, offersFitting: (kind: string) => boolean): D {
  return { ...design, secs: design.secs.map(items => items.filter(it => offersFitting(it.k) || !givesWay(it.k))) };
}
