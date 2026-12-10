import { methodRegistry } from './method-registry';

/** Every method family the platform knows and its methods, in a stable order. Declare a family and its methods next to
 * what they describe and list them here (docs/adding-a-construction-method.md). Empty until the first family (B28:
 * plinth and legs): with nothing listed, nothing is stamped, saved, drawn or gated. Never copy these lists: ask `METHODS`. */
export const METHODS = methodRegistry([], []);
