import { limitValues, type ParameterLimit } from './parameter-limit';
import type { ParameterDesign } from '../../../furniture/domain/construction/parameter-registry';
import type { StudioContext } from '../studio-context';

/** What answers a setting's limit on a piece: a catalog's `ParameterLimits` (catalog/parameter-limits-port.ts). */
type LimitSource = { limitFor(studioCtx: StudioContext, key: string, design: ParameterDesign): ParameterLimit };

/** The reveals this piece may take, smallest first: the business's frontReveal limit on it (`limits.limitFor`), a list's
 * values or a range's steps (2, 3, 4 mm on the platform). The door-style picker's buttons and the command that sets the
 * reveal read it. Mm. Kept out of make/front-parameters.ts, which parameters.ts imports. */
export const frontRevealChoices = (studioCtx: StudioContext, design: ParameterDesign, limits: LimitSource): number[] =>
  limitValues(limits.limitFor(studioCtx, 'frontReveal', design));
