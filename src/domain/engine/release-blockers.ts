import type { ManufacturingFinding } from '../drawings/manufacturing-validation';
import type { DrawingInput } from '../drawings/room-pieces';
import { buildModel } from './build-model';
import type { RulePack } from './rules/engine-rules';
import { evaluate, RULE_PACKS } from './rules/rule-packs';

import type { KnownItems } from '../catalog/known-items';
/**
 * B32: every blocker the assembly gate holds, as findings the drawing release fails closed on. The release reads
 * `validateForManufacture`; this adds what the engine's other packs block (drilling that cannot be made, a piece that
 * cannot be built), so no drawing set is issued for a piece the gate refuses. `manufacturing` is left out because it is
 * `validateForManufacture` itself; any future pack is read by default. In the engine, not in the drawings: the engine
 * already imports the drawings, and the reverse would be a cycle.
 */
export function engineBlockers(
  input: DrawingInput, known: KnownItems, packs: readonly RulePack[] = RULE_PACKS.filter(p => p.key !== 'manufacturing'),
): ManufacturingFinding[] {
  return evaluate(buildModel(input, known), known, packs).findings.filter(f => f.severity === 'blocking')
    .map(f => ({ id: f.id, severity: 'critical', area: 'assembly', marks: f.mark ? [f.mark] : [], message: f.title, rule: f.why }));
}
