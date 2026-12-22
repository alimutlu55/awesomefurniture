import type { StudioContext } from '../../domain/catalog/studio-context';
import type { Method } from '../../domain/construction/method-registry';
import { METHODS } from '../../domain/construction/methods';
import { pieceMethods, withMethod } from '../../domain/construction/piece-methods';
import { SKIRTING } from '../../domain/construction/skirting-methods';
import { furnitureModule } from '../../domain/furniture/furniture';
import { skirtingToCut } from '../../domain/pieces/piece-skirting';
import { createSkirtingFollow } from '../projects/skirting-follow';
import type { EditorCabinet, EditorScene } from '../projects/editor-scene';

interface SkirtingOptions {
  checkpoint(): void;
  report(message: string): void;
  active(): EditorCabinet;
}

/** What happens to the skirting board behind the chosen piece (domain/construction/skirting-methods.ts): taken off, or the
 * piece's sides cut round it, one undo step; refused with the reason where they cannot be cut. */
export function createSkirtingCommands(studioCtx: StudioContext, getScene: () => EditorScene, { checkpoint, report, active }: SkirtingOptions) {
  const { followSkirting } = createSkirtingFollow({ studioCtx });
  const behind = () => { const cabinet = active(); return skirtingToCut(studioCtx, getScene().studio, { ...cabinet, design: cabinet.state }); };
  const chosen = () => active().state.skirtingCut ? 'cut-round' : 'taken-off';
  return {
    /** The ways the business offers for the skirting behind the chosen piece, and the one it is built with; nothing where no
     * skirting is behind it that it stands in. */
    skirtingOffer(): { readonly methods: readonly Method[]; readonly chosen: string } | undefined {
      if (!SKIRTING.appliesTo(furnitureModule(active().state)) || !behind()) return undefined;
      const is = chosen(), offered = new Set(studioCtx.offeredMethods(SKIRTING.key).map(m => m.key));
      return { methods: METHODS.methodsOf(SKIRTING.key).filter(m => offered.has(m.key) || m.key === is), chosen: is };
    },
    setSkirtingBehind(method: string): boolean {
      const { state } = active(), answer = SKIRTING.appliesTo(furnitureModule(state)) ? behind() : undefined, offered = studioCtx.offeredMethods(SKIRTING.key).find(m => m.key === method);
      if (!answer) { report('This piece stands in no skirting board: there is nothing to take off or cut round behind it.'); return false; }
      if (chosen() === method && pieceMethods(state)[SKIRTING.key] === method) return false;
      if (!offered) { report('That is not offered here.'); return false; }
      if (method === 'cut-round' && answer.problem) { report(answer.problem); return false; }
      checkpoint();
      state.construction = withMethod(state, SKIRTING.key, method).construction;
      followSkirting(getScene());
      return true;
    },
  };
}
