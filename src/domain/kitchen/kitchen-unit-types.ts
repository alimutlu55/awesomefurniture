import type { SizeAxis } from '../furniture/size-kinds';
import { KITCHEN_UNITS, type KitchenUnitKey } from './kitchen-units';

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
