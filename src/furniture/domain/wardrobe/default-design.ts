import { bayContents, bayWeights } from '../../../design/domain/wardrobe/bays';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { defaultNeeds } from '../../../design/domain/wardrobe/possessions';
import { piecePreset, presetProfile, type PiecePreset } from '../piece-presets';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** A fresh design for each new cabinet. */
export function createInitialDesign(): EditorDesign {
 return {w:200,h:230,d:60,n:1,wt:bayWeights(),secs:bayContents(),dividers:[],fin:'Oak',doors:'none',profile:{needs:defaultNeeds(),reach:185,longDrop:160,upper:'fill',drawers:'auto',allowLift:false,density:'comfort',growth:15,jackets:6,coats:2,accessible:false,reachStd:185,engaged:false},proposal:null};
}

/** A fresh storage piece (piece-presets.ts): a new design with its preset's size, fronts and plan, made that piece before
 * anything stamps it, so the stamp gives it its own kind's values. Undefined for a preset nothing knows: the caller
 * decides (Reset keeps the piece as it is, `presetChoice` asks for none). */
export function createPresetDesign(studioCtx: StudioContext, id: string): EditorDesign | undefined {
  const preset = piecePreset(studioCtx, id);
  return preset && presetDesign(preset);
}

/** A fresh storage piece of a preset already in hand (`createPresetDesign`), for readers that hold a resolved preset
 * before any catalog is installed (the catalog checks). */
export function presetDesign(preset: PiecePreset): EditorDesign {
  const initial = createInitialDesign();
  return { ...initial, ...preset.size, doors: preset.doors, profile: presetProfile(initial.profile, preset), piecePreset: preset.id };
}
