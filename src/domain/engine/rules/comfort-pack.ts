import { makePlacedPiece } from '../../make/make-parts';
import { verifyPiece } from '../../make/make-verify';
import { derivingOnce } from '../../drawings/derive-once';
import { boardSlot } from '../../drawings/manufacturing-rules/board-slot';
import { type DrawingInput, placedOnce } from '../../drawings/room-pieces';
import type { StudioContext } from '../../catalog/studio-context';
import { buildPiece, type BuiltPiece } from '../build-model';
import type { ComfortContext, ComfortNote, ComfortRule } from './comfort-context';
import { HEIGHT_RULES } from './comfort-heights';
import { REACH_RULES } from './comfort-reach';
import { type RulePack, showPiece } from './engine-rules';

/**
 * Comfort: whether the person the home is for can see into its drawers, reach its rails and cabinets, and work and sit at
 * its worktops, desks and benches without strain. Everything here is advice: the design is built and issued as it is.
 *
 * How high is best comes from how tall they are (ergonomics/working-heights.ts), and how far off it is let be from
 * ergonomics/comfort.ts. A button is offered only where the change was worked out on the design and it builds as well as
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
  return { studioCtx, model, input: model.input, person: model.input.person, builds };
}

/** What the rules say of one piece where it stands, nothing else built: what is asked right after an edit of it (the offer
 * over the toolbar). A few milliseconds; the piece is taken down to its parts only where a note's help is asked for. */
export function comfortOfPiece(studioCtx: StudioContext, input: DrawingInput, id: number): readonly { readonly rule: string; readonly note: ComfortNote }[] {
  return derivingOnce(() => {
    const placed = placedOnce(studioCtx, input), piece = placed.find(p => p.id === id);
    if (!piece || piece.fixture) return [];
    let whole: BuiltPiece | null = null;
    const made = () => whole ??= buildPiece(studioCtx, piece, placed)!;
    const built: BuiltPiece = { piece, get make() { return made().make; }, get contents() { return made().contents; }, get loads() { return made().loads; }, get kg() { return made().kg; } };
    const context = contextOf(studioCtx, { input, placed, pieces: [built], revision: '', runs: [], construction: undefined });
    return COMFORT_RULES.flatMap(rule => rule.evaluate(context).map(note => ({ rule: rule.key, note })));
  });
}

export const comfortPack: RulePack = {
  key: 'comfort', label: 'Comfort',
  evaluate: (model, studioCtx) => {
    const context = contextOf(studioCtx, model), mm = (cm: number) => ({ value: Math.round(cm * 10), unit: 'mm' as const });
    return COMFORT_RULES.flatMap(rule => rule.evaluate(context).flatMap(({ piece: { piece: { id: piece, mark } }, at, title, why, measured, limit, help }) => {
      const found = help();
      return found ? [{
        id: ['comfort', mark, rule.key, ...at === undefined ? [] : [at]].join(':'), pack: 'comfort' as const, severity: 'advice' as const, title, why: why + (found.more ?? ''), piece, mark,
        measured: mm(measured), ...limit === undefined ? {} : { limit: mm(limit) }, fixes: [...found.fixes, showPiece(piece)],
      }] : [];
    }));
  },
};
