import { makePlacedPiece } from '../../make/make-parts';
import { verifyPiece } from '../../make/make-verify';
import type { ComfortContext, ComfortRule } from './comfort-context';
import { HEIGHT_RULES } from './comfort-heights';
import { REACH_RULES } from './comfort-reach';
import type { RulePack } from './engine-rules';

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

export const comfortPack: RulePack = {
  key: 'comfort', label: 'Comfort',
  evaluate: (model, studioCtx) => {
    const builds: ComfortContext['builds'] = ({ piece, make }, design) => {
      const placed = { ...piece, design }, made = makePlacedPiece(studioCtx, placed, model.placed.map(p => p.id === piece.id ? placed : p));
      return !!made && verifyPiece(studioCtx, made).length <= verifyPiece(studioCtx, make).length;
    };
    const context: ComfortContext = { studioCtx, model, input: model.input, person: model.input.person, builds }, mm = (cm: number) => ({ value: Math.round(cm * 10), unit: 'mm' as const });
    return COMFORT_RULES.flatMap(rule => rule.evaluate(context).map(({ piece: { piece: { id: piece, mark } }, at, title, why, measured, limit, fixes }) => ({
      id: ['comfort', mark, rule.key, ...at === undefined ? [] : [at]].join(':'), pack: 'comfort' as const, severity: 'advice' as const, title, why, piece, mark,
      measured: mm(measured), ...limit === undefined ? {} : { limit: mm(limit) }, fixes,
    })));
  },
};
