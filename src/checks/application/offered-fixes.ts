import { nothingChosen } from '../../editing/application/projects/editor-scene';
import type { DrawingInput } from '../../furniture/domain/placed-piece';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import type { EngineFinding, Evaluation, Fix, FixAction } from '../domain/rules/engine-rules';
import { createSceneCommands } from '../../layout/application/commands/scene-commands';

/**
 * The design check's fixes as they are offered, to a person as a button and to an agent as an action. The rules name a
 * filler strip wherever a door needs one beside a wall; whether the piece can be made that much narrower is the editor's
 * to say, with everything a new width moves (the bays, equal doors, what stands inside). So it is asked, on a copy, by the
 * command the button runs: a strip that would be refused is left as words, with nothing to tap.
 */
export function createOfferedFixes({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createOfferedFixes');

  /** Whether the editor puts this strip on the piece as the design stands. */
  function takesStrip({ pieces, studio }: DrawingInput, { piece, side, width }: Extract<FixAction, { kind: 'wall-strip' }>): boolean {
    const scene = structuredClone({ studio, activeWardrobe: piece, nextWardrobeId: 0,
      wardrobes: pieces.map(({ design, ...at }) => ({ ...at, state: design, chosen: nothingChosen() })) });
    return createSceneCommands(() => scene, { studioCtx }).setWallStrip(side, width);
  }
  /** A finding with this fix in words only. A `why` that is the rule alone, without a full stop, does not say it yet. */
  const inWords = (finding: EngineFinding, fix: Fix): EngineFinding =>
    ({ ...finding, fixes: finding.fixes.filter(one => one !== fix), why: finding.why.endsWith('.') ? finding.why : `${finding.why}. ${fix.label}.` });

  /** What the rules found in this design, with the fixes that can be made. */
  function offered(input: DrawingInput, evaluation: Evaluation): Evaluation {
    return { ...evaluation, findings: evaluation.findings.map(finding => finding.fixes.reduce((left, fix) =>
      fix.action.kind === 'wall-strip' && !takesStrip(input, fix.action) ? inWords(left, fix) : left, finding)) };
  }
  return { offered };
}
