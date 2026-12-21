import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { kitchenUnit, type KitchenUnitKey } from '../../src/domain/kitchen/kitchen-units';
import type { StudioContext } from '../../src/domain/catalog/studio-context';

/** A new kitchen unit with its doors put on, as Doors & handles puts them on: what a test of a unit's doors starts from, now
 * that a new unit starts open like every piece. An installation strip, an end panel and a worktop fixture take no doors. */
export function closedKitchen(unitKey: KitchenUnitKey, known: StudioContext, presetKey?: string, empty = false): ReturnType<typeof createKitchenDesign> {
  const design = createKitchenDesign(known, unitKey, presetKey, empty), unit = kitchenUnit(design.unit);
  return empty || unit.installation || unit.fixture ? design : { ...design, doors: 'hinged' };
}
