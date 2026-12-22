import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import type { CreditCurrency } from '../../domain/credits/credit-catalog';
import { type PieceMaking, pieceMaking } from '../../domain/quality/piece-making';
import { type QualityWords, qualityWords } from '../../domain/quality/quality-words';
import { createQualityPrices } from '../engine/quality-prices';
import type { EditorScene } from '../projects/editor-scene';
import { keptSaid } from './kept-said';
import { createPieceLevels, type LevelTaken } from './piece-levels';

/** A level as it would be for some pieces: what someone gets, in the trade's words too, and what the pieces cannot take. */
export interface LevelCard extends QualityWords {
  readonly id: string; readonly label: string;
  /** What the pieces cannot take of it, in one line. */
  readonly kept?: string | undefined;
  /** The level before it that makes exactly this of these pieces. */
  readonly sameAs?: string | undefined;
  /** What it costs more (or less: under 0) than the pieces as they are now; absent where no price is shown. */
  readonly more?: number | undefined;
}
/** The levels for some pieces, and where the pieces are now: at one of them, or a mix nearest to one. */
export interface QualityOffer {
  readonly cards: readonly LevelCard[]; readonly at?: string | undefined; readonly near?: string | undefined;
  /** Whether a level changes the back of a piece, which the price does not count (quality-prices.ts). */
  readonly backs: boolean;
}

const alike = (a: QualityWords, b: QualityWords) => JSON.stringify([a.lines, a.trade]) === JSON.stringify([b.lines, b.trade]);

/**
 * What each quality level would make of some pieces, and what it costs against how they are now. A whole kitchen takes
 * a while to work out, so it is given step by step: each `next()` does one piece, one price or one reading, and the last
 * returns the offer. The panel takes the steps between frames; whoever can wait takes them all (`done`).
 */
export function createQualityOffer({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createQualityOffer');
  const levels = createPieceLevels({ studioCtx }), priceOf = createQualityPrices({ studioCtx });

  /** `currency`: what the prices are in; left out, there are none. */
  function* working(scene: EditorScene, ids: readonly number[], currency?: CreditCurrency): Generator<void, QualityOffer> {
    const pieces = scene.wardrobes.filter(c => ids.includes(c.id)), offered = levels.offered();
    const cards: (LevelCard & { readonly taken: readonly LevelTaken[] })[] = [];
    for (const { id, label, level } of offered) {
      const taken: LevelTaken[] = [], makings: PieceMaking[] = [];
      for (const piece of pieces) { const one = levels.take(piece.state, level); taken.push(one); makings.push(pieceMaking(studioCtx, one.design)); yield; }
      const words = qualityWords(makings), same = cards.find(card => alike(card, words));
      cards.push({ id, label, ...words, taken, kept: keptSaid(taken.map(one => one.kept.map(k => k.why))), sameAs: same?.label });
    }
    const at = cards.find(card => card.taken.every((one, i) => one.design === pieces[i]!.state));
    let near: string | undefined;
    if (!at) { near = levels.read(pieces.map(piece => piece.state)).near?.label; yield; }
    const backs = cards.some(card => card.taken.some(one => one.changed.includes('back')));
    const more: (number | undefined)[] = [];
    if (currency) {
      const now = priceOf(scene, ids, currency);
      yield;
      for (const { taken } of cards) {
        more.push(taken.every((one, i) => one.design === pieces[i]!.state) ? 0 : priceOf(scene, ids, currency, new Map(taken.map((one, i) => [pieces[i]!.id, one.design]))) - now);
        yield;
      }
    }
    return { cards: cards.map(({ taken: _taken, ...card }, i) => ({ ...card, more: more[i] })), at: at?.id, near, backs };
  }

  /** The offer at once. */
  function offer(scene: EditorScene, ids: readonly number[], currency?: CreditCurrency): QualityOffer {
    const steps = working(scene, ids, currency);
    for (;;) { const step = steps.next(); if (step.done) return step.value; }
  }
  return { working, offer };
}
