import type { CreditCurrency } from '../../domain/credits/credit-catalog';
import { buildModel } from '../../domain/engine/build-model';
import { builderProfile } from '../../domain/engine/catalog/builder-profiles';
import { quote } from '../../domain/engine/catalog/quote';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import type { EditorScene, EditorState } from '../projects/editor-scene';
import { designInput } from './engine-service';

/** Who builds it in the price beside a quality level: a workshop that makes and fits it, as someone choosing how well a
 * piece is made has it made. That workshop grooves every back, so the back a level names is not in the difference. */
const PRICED_FOR = builderProfile('workshop')!;

/**
 * What pieces cost to have built as they are, or as they would be (`as`, by piece): the quote Make and Design check show,
 * for these pieces together with what stands on them, so a sheet of board they share is counted once.
 */
export function createQualityPrices({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createQualityPrices');
  return function priceOf(scene: EditorScene, ids: readonly number[], currency: CreditCurrency, as: ReadonlyMap<number, EditorDesign> = new Map()): number {
    const wardrobes = as.size ? scene.wardrobes.map(c => as.has(c.id) ? { ...c, state: as.get(c.id) as EditorState } : c) : scene.wardrobes;
    const input = designInput({ ...scene, wardrobes }), pieces = input.pieces.filter(p => ids.includes(p.id) || p.attachedTo !== undefined && ids.includes(p.attachedTo));
    return quote(studioCtx, buildModel(studioCtx, { ...input, pieces }, { construction: PRICED_FOR.construction }), PRICED_FOR, currency).total;
  };
}
