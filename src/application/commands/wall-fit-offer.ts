import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import type { EditorScene } from '../projects/editor-scene';
import { createSceneCommands } from './scene-commands';
import { createWallFit } from './wall-fit';

/** With less than this free between two walls, a piece stands there to fill the space: nobody passes beside it and no other
 * piece goes there. Centimetres. */
const TO_SPARE = 60;
const tried = new WeakMap<EditorScene, { key: string; can: boolean }>();

/** Fit between walls offered without being looked for (next-steps.ts). */
export function createWallFitOffer({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createWallFitOffer');
  const { across } = createWallFit({ studioCtx });
  /** The space between the two walls the selected piece all but fills, where Fit between walls would fit it, with a key of
   * the piece as it stands there; else null. Whether it can is worked out once for each state of the piece, so this can be
   * asked on every redraw: nothing is offered that would be refused. */
  function fitBetweenWalls(scene: EditorScene): { readonly space: number; readonly key: string } | null {
    const piece = scene.wardrobes.find(w => w.id === scene.activeWardrobe), fit = piece && across(scene, piece);
    if (!piece || !fit || 'refused' in fit || fit.stands || fit.second || fit.between !== 'walls' || fit.space - piece.state.w > TO_SPARE) return null;
    const key = JSON.stringify([piece, fit.space, fit.shift]);
    let known = tried.get(scene);
    if (known?.key !== key) {
      const trial = structuredClone(scene);
      tried.set(scene, known = { key, can: createSceneCommands(() => trial, { studioCtx }).fillSpace() });
    }
    return known.can ? { space: fit.space, key: [piece.id, piece.state.w, fit.space].join(':') } : null;
  }
  return { fitBetweenWalls };
}
