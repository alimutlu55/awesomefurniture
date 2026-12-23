import { createWorktopSettling } from '../application/projects/worktop-settling';
import type { EditorCabinet, EditorScene } from '../../editing/application/projects/editor-scene';
import type { Pose } from '../domain/pieces/piece-model';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

interface WorktopRidersPorts {
  readonly studioCtx: StudioContext;
  readonly model: { readonly scene: EditorScene };
  readonly renderState: { readonly wardrobeGroups?: readonly import('three').Object3D[] };
  /** Puts a drawn piece at a place in the room. */
  readonly placeDrawn: (group: import('three').Object3D, at: Pose) => void;
}

/** The sinks and hobs drawn on a cabinet's worktop go along with it while it is dragged or turned. Only what is drawn
 * moves: the design takes their places when the cabinet is let go (worktop-settling.ts), as part of the same step. */
export function createWorktopRiders({ studioCtx, model, renderState, placeDrawn }: WorktopRidersPorts) {
  requireStudioCtx(studioCtx, 'createWorktopRiders');
  const { riding } = createWorktopSettling({ studioCtx });
  let at: ReturnType<typeof riding> = () => [];
  return {
    begin(cabinet: EditorCabinet) { at = riding(model.scene, cabinet.id); },
    follow(cabinet: EditorCabinet) {
      for (const { id, pose } of at(cabinet)) {
        const group = renderState.wardrobeGroups?.find(one => one.userData.wardrobe === id);
        if (group) placeDrawn(group, pose);
      }
    },
  };
}
