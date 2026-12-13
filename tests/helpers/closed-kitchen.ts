import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { kitchenUnit } from '../../src/domain/kitchen/kitchen-units';

/** A new kitchen unit with its doors put on, as Doors & handles puts them on: what a test of a unit's doors starts from, now
 * that a new unit starts open like every piece. An installation strip, an end panel and a worktop fixture take no doors. */
export function closedKitchen(...args: Parameters<typeof createKitchenDesign>): ReturnType<typeof createKitchenDesign> {
  const design = createKitchenDesign(...args), unit = kitchenUnit(design.unit);
  return args[2] || unit.installation || unit.fixture ? design : { ...design, doors: 'hinged' };
}
