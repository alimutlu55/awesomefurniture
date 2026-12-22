import { insertChoices, type InsertChoice } from '../../domain/make/insert-fit';
import { takesInsert } from '../../domain/wardrobe/drawer-inserts';
import type { EditorState } from '../projects/editor-scene';
import type { GivenFields, StepField, StepOffer } from './spec-step-types';

/** No insert, as an agent names it. */
export const NO_INSERT = 'none';
const choicesOf = (design: EditorState, offer: StepOffer, bay: number, { fitting }: GivenFields): readonly InsertChoice[] =>
  insertChoices(offer.studioCtx, design, { bay, item: Number(fitting) - 1 });

/** `change-fitting`'s insert: those that go in this drawer, the best for it first, and each other with what stops it. */
export const INSERT_FIELD: StepField = {
  is: 'choice', what: `What stands in a drawer: a loose insert of thin dividers, or "${NO_INSERT}"`, optional: true, topic: 'fittings', has: it => takesInsert(it.k),
  of: (design, offer, bay, given) => [NO_INSERT, ...choicesOf(design, offer, bay, given).filter(one => !one.refused).map(one => one.key)],
  refused: (design, offer, bay, given) => Object.fromEntries(choicesOf(design, offer, bay, given).flatMap(one => one.refused ? [[one.key, one.refused]] : [])),
};
