import { installedItems } from '../catalog/installed-items';
import type { KnownItems } from '../catalog/known-items';
import type { SizeAxis } from '../furniture/size-kinds';
import type { KitchenPreset } from './kitchen-design';
import { KITCHEN_UNITS, kitchenUnit, type KitchenUnitKey } from './kitchen-units';

/**
 * A kitchen unit type as a business offers it (B73): a platform unit (`id === unit`), or a business's own unit type, a
 * platform unit under its own name, maker's code and starting size (`id` is `b:<business>:<id>`, `unit` the platform
 * unit it is based on). The `kitchen-units` collection holds these. A piece is always built, fitted and checked as its
 * platform `unit`; a piece of an own type saves its id beside `unit` as `unitType`, read only where a name or code is shown.
 */
export interface KitchenUnitType {
  readonly id: string;
  /** The platform unit a piece of this type is made, fitted and sized as. */
  readonly unit: KitchenUnitKey;
  readonly name: string;
  readonly description: string;
  /** A maker's catalogue code ("B45"), shown before the name. */
  readonly code?: string | undefined;
  /** The size a new one starts at (cm), on the axes the business set: wins over the base unit's starting size. */
  readonly ownSize?: Readonly<Partial<Record<SizeAxis, number>>> | undefined;
}

/** The platform's unit types: one per `KITCHEN_UNITS` entry, made once from the registry. */
export const KITCHEN_UNIT_TYPES: readonly KitchenUnitType[] = Object.freeze(KITCHEN_UNITS.map((unit): KitchenUnitType =>
  Object.freeze({ id: unit.key, unit: unit.key, name: unit.name, description: unit.description })));

/** The narrowest design `unitTypeOf` reads. */
export interface UnitTypeDesign {
  readonly unit?: string | undefined;
  readonly unitType?: string | undefined;
}

/** A kitchen piece's unit type: its own unit type (`unitType`), found among the installed catalog's known items so a
 * retired one is found too, else its platform unit's. An own type nothing knows (no catalog installed, as on the server),
 * or one not based on the piece's unit, shows as the platform unit. */
export function unitTypeOf(design: UnitTypeDesign, known?: KnownItems): KitchenUnitType {
  const platform = KITCHEN_UNIT_TYPES.find(type => type.id === kitchenUnit(design.unit).key)!;
  if (design.unitType === undefined) return platform;
  const own = (known ?? installedItems())?.get('kitchen-units', design.unitType)?.item;
  return own && own.unit === platform.unit ? own : platform;
}

/** How a unit type is named on a piece, a card or a drawing: `<code> <name>` when it has a code, else its name. */
export const unitTypeName = (type: Pick<KitchenUnitType, 'name' | 'code'>) => type.code ? `${type.code} ${type.name}` : type.name;

/** The Cabinets card of a business's own unit type (B73): a plain preset of its base unit under the own type's id and
 * name, carrying that id (`unitType`) and the size a new one starts at. A new unit of it is its base unit with `unitType`
 * set (`addKitchenUnit`). It declares no preset `size`: its own size reaches the stamp through `unitTypeStartingValues`,
 * never a preset size parameter, which only a registered preset has. */
export interface OwnUnitPreset {
  readonly key: string;
  readonly unit: KitchenUnitKey;
  readonly name: string;
  readonly parts: readonly [];
  readonly size?: undefined;
  readonly unitType: string;
  readonly ownSize: Readonly<Partial<Record<SizeAxis, number>>>;
}

/** A card in the Cabinets panel: a platform kitchen preset, or a business's own unit type. */
export type CabinetPreset = KitchenPreset | OwnUnitPreset;

export const ownUnitPreset = (type: KitchenUnitType): OwnUnitPreset =>
  Object.freeze({ key: type.id, unit: type.unit, name: type.name, parts: [] as const, unitType: type.id, ownSize: type.ownSize ?? {} });

export const isOwnUnitPreset = (preset: CabinetPreset): preset is OwnUnitPreset => 'unitType' in preset;
