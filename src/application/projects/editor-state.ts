import { stampNewPiece, storagePieceStart } from '../../domain/catalog/stamp';
import { isCoverUnit } from '../../domain/kitchen/kitchen-design';
import { installationKind } from '../../domain/kitchen/kitchen-units';
import { isStockBacked } from '../../domain/make/board-values';
import { createInitialDesign, createPresetDesign } from '../../domain/wardrobe/default-design';
import type { EditorCabinet, EditorState } from './editor-scene';
import { defaultMaterials } from '../../domain/materials/configured-materials';
import { furnitureModule } from '../../domain/furniture/furniture';
import type { PiecePresetId } from '../../domain/furniture/piece-presets';

const initialSelection = { sel: 0, item: -1, divider: -1, space: null, open: false };

/** A new piece, stamped: a wardrobe, or the storage piece `preset` names, as itself at its own starting size. */
export function createEditorState(preset?: PiecePresetId): EditorState {
  const design = preset === undefined ? createInitialDesign()
    : createPresetDesign(preset);
  const fresh = { ...design, materials: defaultMaterials() };
  return { ...stampNewPiece(fresh, undefined, preset === undefined ? {} : storagePieceStart(preset)).design, ...initialSelection };
}

/** What the editor shows when every wardrobe is removed: a detached, empty design that no command saves. */
export const emptyCabinet = (): EditorCabinet => ({ id: 0, name: '', x: 0, y: 0, z: 0, angle: 0, state: createEditorState() });

/** Reset design defaults inside the original cabinet envelope. A storage piece is stamped as itself. */
export function resetCabinetState(current: EditorState, initialDesign: (preset?: PiecePresetId) => EditorState): EditorState {
  const fresh = furnitureModule(current).reset?.(current);
  const inherits = installationKind(current) || isCoverUnit(current);
  const design = fresh && (inherits ? { ...fresh, fin: current.fin, materials: current.materials } : stampNewPiece(fresh).design);
  const defaults = design ? { ...design, ...initialSelection } : initialDesign(current.piecePreset);
  const { w, h, d, shape } = current;
  // Steps in a fitted top can follow the partitions between sections.
  const fittedSections = shape ? { n: current.n, wt: current.wt } : {};
  const state = { ...current, ...defaults, w, h, d, shape, ...fittedSections, open: false };
  // The reset finish and its stock-backed construction are one choice, including an unset construction.
  if (!inherits && isStockBacked(current)) state.construction = defaults.construction;
  return state;
}
