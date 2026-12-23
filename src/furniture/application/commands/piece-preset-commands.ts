import { piecePreset } from '../../domain/piece-presets';
import type { EditorCabinet } from '../../../editing/application/projects/editor-scene';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';

/** Storage pieces named under the studio's items. */
export function createPiecePresetCommands({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createPiecePresetCommands');

  /** Name a new storage piece after its preset before it joins the scene. The design is the preset's from the start
   * (`createPresetDesign`). */
  function namePiece(cabinet: EditorCabinet, id: string): void {
    const preset = piecePreset(studioCtx, id);
    if (preset) cabinet.name = preset.name + ' ' + cabinet.id;
  }
  return { namePiece };
}
