import type { FittingHardware } from '../../../design/domain/wardrobe/fittings';
import { CARGO_MECHANISM_ENTRY, CORNER_MECHANISM_ENTRY, LIFT_FITTING_ENTRY, PULL_DOWN_RAIL_ENTRY, RAIL_ENTRY, RUNNER_ENTRY, SHELF_PIN_ENTRY, TROUSER_RACK_ENTRY, WASTE_BINS_ENTRY, WIRE_BASKET_ENTRY } from './hardware-registry';

/** Hardware a fitting is built with, for the hardware list. Runner length follows the cabinet's depth, a rail's
 * length the fitting's width; shelf supports go four to each of a cupboard's shelves. */
export const FITTING_HARDWARE = Object.freeze({
  runners: `${RUNNER_ENTRY.display.listLine.label}, one ${RUNNER_ENTRY.display.listLine.unit}`,
  rail: `${RAIL_ENTRY.name.replace(', oval', '')} with two end supports`,
  pullDownRail: PULL_DOWN_RAIL_ENTRY.display.listLine.label,
  trouserRack: TROUSER_RACK_ENTRY.display.listLine.label,
  basket: WIRE_BASKET_ENTRY.display.listLine.label,
  wasteBins: WASTE_BINS_ENTRY.display.listLine.label,
  liftFitting: `${LIFT_FITTING_ENTRY.display.listLine.label}, one ${LIFT_FITTING_ENTRY.display.listLine.unit}`,
  shelfSupports: `${SHELF_PIN_ENTRY.display.listLine.label}s, four to a shelf`,
  cornerMechanism: CORNER_MECHANISM_ENTRY.display.listLine.label,
  cargoMechanism: CARGO_MECHANISM_ENTRY.display.listLine.label,
} satisfies Record<FittingHardware, string>);

/** The hardware registry's entry for each. */
export const FITTING_HARDWARE_KEYS = Object.freeze({
  runners: RUNNER_ENTRY.key,
  rail: RAIL_ENTRY.key,
  pullDownRail: PULL_DOWN_RAIL_ENTRY.key,
  trouserRack: TROUSER_RACK_ENTRY.key,
  basket: WIRE_BASKET_ENTRY.key,
  wasteBins: WASTE_BINS_ENTRY.key,
  liftFitting: LIFT_FITTING_ENTRY.key,
  shelfSupports: SHELF_PIN_ENTRY.key,
  cornerMechanism: CORNER_MECHANISM_ENTRY.key,
  cargoMechanism: CARGO_MECHANISM_ENTRY.key,
} satisfies Record<FittingHardware, string>);
