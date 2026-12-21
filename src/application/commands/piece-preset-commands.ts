import { piecePreset } from '../../domain/furniture/piece-presets';
import type { EditorCabinet } from '../projects/editor-scene';
import type { StudioContext } from '../../domain/catalog/studio-context';
import { requireStudioCtx } from '../../domain/catalog/studio-context';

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
