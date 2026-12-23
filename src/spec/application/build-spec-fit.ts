import type { StudioContext } from '../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
import { standsInRuns } from '../../design/domain/furniture/furniture-traits';
import { createRunFit } from '../../layout/application/commands/run-fit';
import { createSceneCommands } from '../../layout/application/commands/scene-commands';
import type { EditorCabinet, EditorScene } from '../../editing/application/projects/editor-scene';
import type { RoomBuild } from './build-spec-room';

/**
 * Pieces made as long as their wall has room for (`fit`), after everything else a change does: a kitchen cabinet's whole
 * row as Fit to wall makes it (run-fit.ts: the cabinets share the length, a gap a whole cabinet fits in gets one, the
 * wall cabinets follow), any other piece between two walls or neighbours as Fit between walls does (fill-commands.ts: a filler
 * strip at each wall, equal doors).
 */
export function createSpecFit({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSpecFit');
  const { runGap, fitRunToWall } = createRunFit({ studioCtx });

  /** The scene with a piece fitted, worked out on a copy, or why it cannot be. */
  function fitted(source: EditorScene, cabinet: EditorCabinet): { readonly scene: EditorScene } | { readonly refused: string } {
    const chosen = source.activeWardrobe, shown = { ...source, activeWardrobe: cabinet.id };
    if (standsInRuns(cabinet.state)) {
      if (!runGap(shown)) return { refused: 'Its row has no free wall at either end: it reaches the walls, or ends at a door or window or another piece.' };
      const fit = fitRunToWall(shown);
      return fit.ok === false ? { refused: fit.message } : { scene: { ...fit.scene, activeWardrobe: chosen } };
    }
    const scene = structuredClone(shown);
    let said = 'There is no gap beside it to fill.';
    if (!createSceneCommands(() => scene, { report: m => { said = m; }, studioCtx }).fillSpace()) return { refused: said };
    return { scene: { ...scene, activeWardrobe: chosen } };
  }
  /** Why a piece cannot be fitted as it stands; null where it can. */
  const whyNotFitted = (scene: EditorScene, cabinet: EditorCabinet): string | null => {
    const fit = fitted(scene, cabinet);
    return 'refused' in fit ? fit.refused : null;
  };

  /** `before`: the ids of the pieces the design had, in the order of their numbers; what the change adds is numbered on from them. */
  function buildFits({ scene, problems }: RoomBuild, fit: readonly number[] | undefined, before: readonly number[]): void {
    const numbered = [...before, ...scene.wardrobes.map(c => c.id).filter(id => !before.includes(id))];
    for (const [k, piece] of (fit ?? []).entries()) {
      const path = `fit[${k}]`, id = numbered[piece - 1], cabinet = scene.wardrobes.find(c => c.id === id);
      if (!cabinet) {
        problems.push({ path, message: id === undefined ? `The design has no piece ${piece}: it has ${numbered.length}.` : `Piece ${piece} is taken out by this change.` });
        continue;
      }
      const made = fitted(scene, cabinet);
      if ('refused' in made) problems.push({ path, message: made.refused });
      else Object.assign(scene, made.scene);
    }
  }
  return { buildFits, whyNotFitted };
}
