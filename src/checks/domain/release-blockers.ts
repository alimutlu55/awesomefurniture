import type { DrawingInput } from '../../furniture/domain/placed-piece';
import type { ManufacturingFinding } from './drawings/manufacturing-validation';
import { buildModel } from '../../build/domain/build-model';
import type { RulePack } from './rules/engine-rules';
import { evaluate, RULE_PACKS } from './rules/rule-packs';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/**
 * B32: every blocker the assembly gate holds, as findings the drawing release fails closed on. The release reads
 * `validateForManufacture`; this adds what the engine's other packs block (drilling that cannot be made, a piece that
 * cannot be built), so no drawing set is issued for a piece the gate refuses. `manufacturing` is left out because it is
 * `validateForManufacture` itself; any future pack is read by default. In the engine, not in the drawings: the engine
 * already imports the drawings, and the reverse would be a cycle.
 */
export function engineBlockers(
  studioCtx: StudioContext, input: DrawingInput, packs: readonly RulePack[] = RULE_PACKS.filter(p => p.key !== 'manufacturing'),
): ManufacturingFinding[] {
  return evaluate(studioCtx, buildModel(studioCtx, input), packs).findings.filter(f => f.severity === 'blocking')
    .map(f => ({ id: f.id, severity: 'critical', area: 'assembly', marks: f.mark ? [f.mark] : [], message: f.title, rule: f.why }));
}
