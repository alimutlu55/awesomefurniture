import type { KitchenPreset } from './kitchen-design';

/**
 * Whether a business offers a kitchen preset (B23): it allows the preset, the preset's unit type, and every fitting in
 * the preset's parts, the fittings a new unit of it is created with. Derived, never an error: a business that narrows
 * its fittings need not list presets too. A leaf, so the catalog checks (which the server reaches) share the rule with
 * `furnitureOffer` without reaching it.
 */
export interface KitchenPresetChoices {
  presets(key: string): boolean;
  units(key: string): boolean;
  fittings(kind: string): boolean;
}

export const kitchenPresetOffered = (preset: KitchenPreset, offered: KitchenPresetChoices): boolean =>
  offered.presets(preset.key) && offered.units(preset.unit) && (preset.parts as readonly (readonly [string, number])[]).every(([kind]) => offered.fittings(kind));
