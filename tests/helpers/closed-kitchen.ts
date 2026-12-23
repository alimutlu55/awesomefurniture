import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { kitchenUnit, type KitchenUnitKey } from '../../src/design/domain/kitchen/kitchen-units';
import type { StudioContext } from '../../src/catalogue/domain/studio-context';

/** A new kitchen unit with its doors put on, as Fronts puts them on: what a test of a unit's doors starts from, now
 * that a new unit starts open like every piece. An installation strip, an end panel and a worktop fixture take no doors. */
export function closedKitchen(unitKey: KitchenUnitKey, known: StudioContext, presetKey?: string, empty = false): ReturnType<typeof createKitchenDesign> {
  const design = createKitchenDesign(known, unitKey, presetKey, empty), unit = kitchenUnit(design.unit);
  return empty || unit.installation || unit.fixture ? design : { ...design, doors: 'hinged' };
}
