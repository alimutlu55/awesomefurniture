import type { CreditCurrency } from '../../catalogue/domain/credits/credit-catalog';
import { buildModel } from '../domain/build-model';
import { BUILDER_PROFILES } from '../domain/catalog/builder-profiles';
import { type Quote, quote } from '../domain/catalog/quote';
import type { EditorScene } from '../../editing/application/projects/editor-scene';
import { drawingInputOf } from '../../layout/application/scene-input';
import type { StudioContext } from '../../catalogue/domain/studio-context';

/**
 * What one piece costs to have built, under every builder profile: the same quote as Design check's Price tab, for that
 * piece alone (with what stands on it), so Make can say what the piece in front of the person costs. Worked out again
 * only when the piece or the currency changed.
 */
export function createPieceQuotes(studioCtx: StudioContext) {
  let last: { key: string; quotes: readonly Quote[] } | null = null;
  return (scene: EditorScene, piece: number, currency: CreditCurrency): readonly Quote[] => {
    const input = drawingInputOf(scene), only = input.pieces.filter(p => p.id === piece || p.attachedTo === piece);
    if (!only.length) return [];
    const one = { ...input, pieces: only }, key = JSON.stringify(one) + '|' + currency;
    if (last?.key !== key) {
      last = { key, quotes: BUILDER_PROFILES.map(profile => quote(studioCtx, buildModel(studioCtx, one, { construction: profile.construction }), profile, currency)) };
    }
    return last.quotes;
  };
}
