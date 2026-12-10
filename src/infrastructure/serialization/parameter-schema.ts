import { z } from 'zod';
import type { Parameter } from '../../domain/construction/parameter-registry';

/** The saved-file rule for one parameter, read from its entry. Whole-millimetre stock is accepted only inside its range;
 * a setting that opens older values at its minimum accepts anything from 0 up and raises it (a saved 0 stays 0 where the
 * entry says it means "not set"). A whole-millimetre setting is accepted on its steps only (a handle height in 10 mm). */
export function parameterSchema(parameter: Parameter) {
  const { min, max } = parameter.platform, finite = z.number().finite();
  if (parameter.belowMin === 'raise') {
    return finite.min(0).max(max).transform(v => parameter.zeroMeansUnset && v === 0 ? v : Math.max(min, v)).optional();
  }
  if (parameter.unit === 'mm') {
    const { step } = parameter.platform;
    return z.number().int().min(min).max(max).refine(v => (v - min) % step === 0, `Use a multiple of ${step} mm from ${min} mm.`).optional();
  }
  return finite.min(min).max(max).optional();
}
