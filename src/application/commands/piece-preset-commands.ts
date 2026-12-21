import { piecePreset } from '../../domain/furniture/piece-presets';
import type { EditorCabinet } from '../projects/editor-scene';
import type { KnownItems } from '../../domain/catalog/known-items';

/** Name a new storage piece after its preset before it joins the scene. The design is the preset's from the start
 * (`createPresetDesign`). */
export function namePiece(cabinet: EditorCabinet, id: string, known: KnownItems): void {
  const preset = piecePreset(id, known);
  if (preset) cabinet.name = preset.name + ' ' + cabinet.id;
}
