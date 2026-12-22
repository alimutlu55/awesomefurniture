import { parameterRegistry } from './parameter-registry';
import { gateByMethods } from './method-parameters';
import { HOOD_GAP_PARAMETERS, KITCHEN_PARAMETERS } from '../kitchen/kitchen-parameters';
import { BOARD_PARAMETERS } from '../make/board-parameters';
import { BACK_PARAMETERS } from '../make/back-parameters';
import { FRONT_PARAMETERS } from '../make/front-parameters';
import { INTERIOR_PARAMETERS } from '../make/interior-parameters';
import { STOCK_PARAMETERS } from '../make/stock-parameters';
import { CORNER_PARAMETERS } from '../make/corner-parameters';
import { CARCASS_PARAMETERS } from '../make/carcass-parameters';
import { STRIP_PARAMETERS } from '../make/strip-parameters';
import { TOP_PARAMETERS } from '../make/top-parameters';
import { FITTING_HEIGHT_PARAMETERS } from '../make/fitting-size-parameters';
import { SIZE_LIMIT_PARAMETERS } from '../furniture/size-limit-parameters';
import { STARTING_PARAMETERS } from '../furniture/starting-size-parameters';

/** Every construction parameter the platform knows, in a stable order. Declare a new one next to what it describes
 * and list it here. Never copy this list: ask `PARAMETERS`, `parameter(key)`. */
// A method's own parameters apply only while it is the piece's (B26); with no method declaring one, nothing is gated.
export const { PARAMETERS, parameter, param, parameterRange, applies } = parameterRegistry(gateByMethods([
  ...KITCHEN_PARAMETERS, ...BOARD_PARAMETERS, ...BACK_PARAMETERS, ...FRONT_PARAMETERS, ...INTERIOR_PARAMETERS, ...STOCK_PARAMETERS, ...CORNER_PARAMETERS,
  // How high a hood hangs over each kind of hob: read, saved on no piece.
  ...CARCASS_PARAMETERS, ...HOOD_GAP_PARAMETERS, ...STRIP_PARAMETERS, ...TOP_PARAMETERS,
  // Generated from the fitting entries (B50); last, so each kind's lowest height stamps before its highest.
  ...FITTING_HEIGHT_PARAMETERS,
  // What size a new piece starts at (B51): after everything that changes a unit's height or boards, before the limits.
  ...STARTING_PARAMETERS,
  // Generated from the size kinds (B15): each axis's minimum stamps before its maximum.
  ...SIZE_LIMIT_PARAMETERS,
] as const));
export type ParameterKey = typeof PARAMETERS[number]['key'];
