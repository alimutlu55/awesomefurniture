import { nothingChosen } from '../../editing/application/projects/editor-scene';
import type { DrawingInput } from '../../furniture/domain/placed-piece';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { createMisfit } from '../../build/application/projects/misfit';
import type { EngineFinding, Evaluation, Fix, FixAction } from '../domain/rules/engine-rules';
import { planBayParts } from '../../furniture/domain/geometry/wardrobe-rules/bay-split';
import { noPartition } from '../domain/rules/split-fix';
import { createSceneCommands } from '../../layout/application/commands/scene-commands';

/**
 * The design check's fixes as they are offered, to a person as a button and to an agent as an action. The rules name a
 * filler strip wherever a door needs one beside a wall, and a partition wherever the bay can be parted; whether the piece
 * can be made with it, where it stands, is the editor's to say. So it is asked, on a copy, as the button would do it: one
 * that would be refused (equal doors, what stands inside, what hangs from the worktop) is left as words, with nothing to tap.
 */
export function createOfferedFixes({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createOfferedFixes');
  const { newMisfit } = createMisfit({ studioCtx });

  /** The design as the editor has it, with this piece chosen: a copy to try a fix on. */
  const sceneOf = ({ pieces, studio }: DrawingInput, piece: number) => structuredClone({ studio, activeWardrobe: piece, nextWardrobeId: 0,
    wardrobes: pieces.map(({ design, ...at }) => ({ ...at, state: design, chosen: nothingChosen() })) });
  /** Whether the editor puts this strip on the piece as the design stands. */
  function takesStrip(input: DrawingInput, { piece, side, width }: Extract<FixAction, { kind: 'wall-strip' }>): boolean {
    const scene = sceneOf(input, piece);
    return createSceneCommands(() => scene, { studioCtx }).setWallStrip(side, width);
  }
  /** Why the editor would not keep this bay parted as the design stands; null where it would. */
  function whyNotSplit(input: DrawingInput, { piece, bay, parts = 2 }: Extract<FixAction, { kind: 'split-bay' }>): string | null {
    const before = sceneOf(input, piece), after = structuredClone(before), one = after.wardrobes.find(({ id }) => id === piece)!, plan = planBayParts(studioCtx, one.state, bay, parts);
    if (plan.ok === false) return plan.reason;
    one.state = plan.design;
    return newMisfit(before, after)?.what ?? null;
  }
  /** A finding with this fix in words only: `said`, after what it says already. */
  const inWords = (finding: EngineFinding, fix: Fix, said: string): EngineFinding =>
    ({ ...finding, fixes: finding.fixes.filter(one => one !== fix), why: `${finding.why}${finding.why.endsWith('.') ? '' : '.'}${said && ` ${said}.`}` });
  /** What the rules found in this design, with the fixes that can be made. Every shelf of a bay names the same split: it is
   * tried once. */
  function offered(input: DrawingInput, evaluation: Evaluation): Evaluation {
    const tried = new Map<string, string | null>();
    const splitRefused = (action: Extract<FixAction, { kind: 'split-bay' }>): string | null => {
      const split = `${action.piece}.${action.bay}.${action.parts}`;
      if (!tried.has(split)) tried.set(split, whyNotSplit(input, action));
      return tried.get(split) ?? null;
    };
    /** A finding with this fix as it can be made. A `why` that ends in a full stop names the strip already. */
    const asOffered = (finding: EngineFinding, fix: Fix): EngineFinding => {
      const { action } = fix;
      if (action.kind === 'wall-strip' && !takesStrip(input, action)) return inWords(finding, fix, finding.why.endsWith('.') ? '' : fix.label);
      const why = action.kind === 'split-bay' ? splitRefused(action) : null;
      return why === null ? finding : inWords(finding, fix, noPartition(why));
    };
    return { ...evaluation, findings: evaluation.findings.map(finding => finding.fixes.reduce(asOffered, finding)) };
  }
  return { offered };
}
