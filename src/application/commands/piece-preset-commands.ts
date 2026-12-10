import { piecePreset } from '../../domain/furniture/piece-presets';
import type { EditorCabinet } from '../projects/editor-scene';

/** Name a new storage piece after its preset before it joins the scene. The design is the preset's from the start
 * (`createPresetDesign`). */
export function namePiece(cabinet: EditorCabinet, id: string): void {
  const preset = piecePreset(id);
  if (preset) cabinet.name = preset.name + ' ' + cabinet.id;
}
