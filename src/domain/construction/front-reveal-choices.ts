import { parameter, parameterRange } from './parameters';
import { frontRevealSteps } from '../wardrobe/front-values';
import type { ParameterDesign } from './parameter-registry';

/** The reveals this piece may take, smallest first: the frontReveal parameter's range for it, by the platform's step
 * (2, 3, 4 mm on the platform). The door-style picker's buttons and the command that sets the reveal read it. Mm.
 * Kept out of make/front-parameters.ts, which parameters.ts imports. */
export const frontRevealChoices = (design: ParameterDesign): number[] =>
  frontRevealSteps({ ...parameterRange(design, 'frontReveal'), step: parameter('frontReveal').platform.step });
