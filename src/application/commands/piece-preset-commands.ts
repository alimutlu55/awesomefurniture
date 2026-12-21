import { piecePreset } from '../../domain/furniture/piece-presets';
import type { EditorCabinet } from '../projects/editor-scene';
import type { StudioContext } from '../../domain/catalog/studio-context';

/** Name a new storage piece after its preset before it joins the scene. The design is the preset's from the start
 * (`createPresetDesign`). */
export function namePiece(studioCtx: StudioContext, cabinet: EditorCabinet, id: string): void {
  const preset = piecePreset(studioCtx, id);
  if (preset) cabinet.name = preset.name + ' ' + cabinet.id;
}
