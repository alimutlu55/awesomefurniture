import { methodRegistry } from './method-registry';
import { BASE, BASE_METHODS } from './base-methods';

/** Every method family the platform knows and its methods, in a stable order. Declare a family and its methods next to
 * what they describe and list them here (docs/adding-a-construction-method.md). B28: the base (plinth frame or legs).
 * Never copy these lists: ask `METHODS`. */
export const METHODS = methodRegistry([BASE], [...BASE_METHODS]);
