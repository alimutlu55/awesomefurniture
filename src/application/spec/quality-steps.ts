import { pieceCapabilities } from '../../domain/furniture/part-capabilities';
import { choosesQuality, offeredLevels } from '../../domain/quality/offered-levels';
import type { EditorScene, EditorState } from '../projects/editor-scene';
import { createPieceLevels } from '../quality/piece-levels';
import { createQualityOffer, type LevelCard } from '../quality/quality-offer';
import type { SpecStepDef, StepOffer } from './spec-step-types';

/** This piece, or every piece there is. */
const WHERE = ['piece', 'room'];

/** What a level costs against the piece as it is, in a sentence. */
function costs({ more }: LevelCard, currency: string): string {
  const whole = Math.round(more!), against = 'than the piece as it is now, built and fitted by a workshop, before VAT (the back costs the same at every level).';
  return !whole ? 'Costs the same as the piece does now.' : `Costs about ${Math.abs(whole)} ${currency.toUpperCase()} ${whole > 0 ? 'more' : 'less'} ${against}`;
}

/** What each level makes of a piece and costs, as the Quality tool's cards say it. */
function levelNotes(design: EditorState, offer: StepOffer): Readonly<Record<string, string>> {
  const { prices } = offer;
  const alone: EditorScene = { wardrobes: [{ id: 1, name: '', x: 0, y: 0, z: 0, angle: 0, state: design }], activeWardrobe: 1, nextWardrobeId: 2 };
  const { cards, at } = createQualityOffer({ studioCtx: offer.studioCtx }).offer(alone, [1], prices);
  return Object.fromEntries(cards.map(card => [card.id, [
    card.id === at ? 'As the piece is now.' : '', `${card.lines.join('. ')}.`, `${card.trade.join('; ')}.`,
    card.kept ? `Not taken here: ${card.kept}` : '', card.more !== undefined && card.id !== at ? costs(card, prices!) : '',
  ].filter(Boolean).join(' ')]));
}

/** The quality levels (domain/quality), as the Quality tool sets them on a piece or on all of them. */
export const QUALITY_STEPS: readonly SpecStepDef[] = [
  { key: 'quality', sets: true, room: true, does: 'Sets how well a piece is made, all at once, as the Quality tool does: its drawer runners and boxes, its hinges, the tape on the edges people touch, and its back. '
      + 'Its size, what is in it, its finish and its door style stay. What a piece cannot take is left as it is and named in its report (`quality.notTaken`). With `"on": "room"` it is done to every piece there is.',
    fields: {
      level: { is: 'choice', what: 'The level', topic: 'quality', of: (_d, offer) => offeredLevels(offer.studioCtx).map(level => level.id), notes: levelNotes },
      on: { is: 'choice', what: 'This piece alone (left out), or every piece in the room', of: () => WHERE, names: WHERE, optional: true },
    }, tools: ['piece:quality', 'all:all-quality'],
    applies: (design, offer) => !choosesQuality(offer.studioCtx) ? 'This studio makes its furniture in one way: there is no level to choose.'
      : pieceCapabilities(offer.studioCtx, design).quality ? true : 'A board or an appliance on its own has no level: it is made one way.',
    already: ({ design, value, offer }) => createPieceLevels({ studioCtx: offer.studioCtx }).read([design]).at?.id === value.level,
    run: ({ piece, value }) => {
      const { scene, cabinet, commands, listen } = piece!;
      // What some of them could not take is in each one's report; it is no refusal.
      if (commands.setQuality(value.on === 'room' ? scene.wardrobes.map(c => c.id) : [cabinet.id], String(value.level))) listen();
    } },
];
