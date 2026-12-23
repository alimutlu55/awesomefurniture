import { z } from 'zod';
import type { Parameter } from '../../../furniture/domain/construction/parameter-registry';
import { onStep } from '../../../basics/domain/construction/step-grid';

/** The saved-file rule for one parameter, read from its entry. Whole-millimetre stock is accepted only inside its range;
 * a setting that opens older values at its minimum accepts anything from 0 up and raises it (a saved 0 stays 0 where the
 * entry says it means "not set"). A millimetre setting is accepted on its steps only (a handle height in 10 mm, a saw kerf
 * in 0.1 mm), by the one step rule (`onStep`). */
export function parameterSchema(parameter: Parameter) {
  const { min, max } = parameter.platform, finite = z.number().finite();
  if (parameter.belowMin === 'raise') {
    return finite.min(0).max(max).transform(v => parameter.zeroMeansUnset && v === 0 ? v : Math.max(min, v)).optional();
  }
  if (parameter.unit === 'mm') {
    const { step } = parameter.platform;
    return finite.min(min).max(max).refine(v => onStep(v, min, step), `Use a multiple of ${step} mm from ${min} mm.`).optional();
  }
  return finite.min(min).max(max).optional();
}
