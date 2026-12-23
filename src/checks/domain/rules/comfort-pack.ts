import { makePlacedPiece } from '../../../build/domain/make-parts';
import { verifyPiece } from '../../../build/domain/make-verify';
import { boardSlot } from '../drawings/manufacturing-rules/board-slot';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import type { ComfortContext, ComfortRule } from './comfort-context';
import { HEIGHT_RULES } from './comfort-heights';
import { REACH_RULES } from './comfort-reach';
import { type RulePack, showPiece } from './engine-rules';

/**
 * Comfort: whether people can see into the drawers of a home, reach its rails and cabinets, and work and sit at its
 * worktops, desks and benches without strain. Everything here is advice: the design is built and issued as it is.
 *
 * How high is best comes from ergonomics/working-heights.ts, and how far off it is let be from ergonomics/comfort.ts. A button is offered only where the change was worked out on the design and it builds as well as
 * before, so taking it never ends in a refusal and its note is gone.
 *
 * TO ADD A RULE: one entry in REACH_RULES or HEIGHT_RULES (its key, what it measures, its evaluate). tests/architecture/
 * comfort-pack.test.ts holds every fix to doing what it says and every preset to having nothing to say about; `npm run
 * check:starters` holds every ready-made room to the same.
 */
export const COMFORT_RULES: readonly ComfortRule[] = [...REACH_RULES, ...HEIGHT_RULES];

/** The rules' context over `model`: a piece's own Make is taken from it only where a fix is tried. */
function contextOf(studioCtx: StudioContext, model: ComfortContext['model']): ComfortContext {
  const builds: ComfortContext['builds'] = ({ piece, make }, design) => {
    const placed = { ...piece, design }, made = makePlacedPiece(studioCtx, placed, model.placed.map(p => p.id === piece.id ? placed : p));
    if (!made) return false;
    // No note is answered by two boards left almost touching (drawings/manufacturing-rules/board-slot.ts).
    const slots = (of: typeof piece) => boardSlot(studioCtx, model.input, [of]).length;
    if (slots(placed) > slots(piece)) return false;
    const faults = verifyPiece(studioCtx, made).length;
    return !faults || faults <= verifyPiece(studioCtx, make).length;
  };
  return { studioCtx, model, input: model.input, builds };
}

export const comfortPack: RulePack = {
  key: 'comfort', label: 'Comfort',
  evaluate: (model, studioCtx) => {
    const context = contextOf(studioCtx, model), mm = (cm: number) => ({ value: Math.round(cm * 10), unit: 'mm' as const });
    return COMFORT_RULES.flatMap(rule => rule.evaluate(context).flatMap(({ piece: { piece: { id: piece, mark } }, at, title, why, measured, limit, help }) => {
      const found = help();
      return [{
        id: ['comfort', mark, rule.key, ...at === undefined ? [] : [at]].join(':'), pack: 'comfort' as const, severity: 'advice' as const, title, why: why + (found.more ?? ''), piece, mark,
        measured: mm(measured), ...limit === undefined ? {} : { limit: mm(limit) }, fixes: [...found.fixes, showPiece(piece)],
      }];
    }));
  },
};
