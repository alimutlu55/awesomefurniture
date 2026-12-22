import { withoutFittingFrontSettings } from '../../domain/kitchen/fitting-fronts';
import { stampNewPiece, storagePieceStart } from '../../domain/catalog/stamp';
import { furnitureOffer } from '../../domain/furniture/furniture-offer';
import { presetLayoutDesign, withPresetLayout } from '../../domain/furniture/preset-layout';
import { isCoverUnit } from '../../domain/kitchen/kitchen-design';
import { installationKind } from '../../domain/kitchen/kitchen-units';
import { isStockBacked } from '../../domain/make/board-values';
import { createInitialDesign, createPresetDesign } from '../../domain/wardrobe/default-design';
import type { EditorCabinet, EditorState } from './editor-scene';
import { defaultMaterials } from '../../domain/materials/configured-materials';
import { furnitureModule } from '../../domain/furniture/furniture';
import { emptyCarcass, piecePreset } from '../../domain/furniture/piece-presets';
import type { StudioContext } from '../../domain/catalog/studio-context';
import { requireStudioCtx } from '../../domain/catalog/studio-context';

/** A piece's state reset under the studio's items. */
export function createCabinetStates({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createCabinetStates');

  /** The materials the business offers: a layout's glass fronts take their decor from them (B78). */
  const offeredMaterials = () => studioCtx.offered('materials').map(entry => entry.item);

  /** Reset design defaults inside the original cabinet envelope. A storage piece is stamped as itself; one whose preset
   * nothing knows is reset as a plain design and keeps its preset, size and kind. An own preset's layout (B74) is laid out
   * again at the size the piece keeps; where it does not fit that size, the reset is refused with the reason. */
  function resetCabinetState(current: EditorState, initialDesign: (preset?: string) => EditorState): EditorState | { readonly refused: string } {
    const fresh = furnitureModule(current).reset?.(studioCtx, current);
    const inherits = installationKind(current) || isCoverUnit(current);
    const design = fresh && (inherits ? { ...fresh, fin: current.fin, materials: current.materials } : stampNewPiece(studioCtx, fresh).design);
    const preset = piecePreset(studioCtx, current.piecePreset) ? current.piecePreset : undefined;
    const defaults = design ? { ...design, ...initialSelection } : initialDesign(preset);
    const { w, h, d, shape } = current;
    // Steps in a fitted top can follow the partitions between sections.
    const fittedSections = shape ? { n: current.n, wt: current.wt } : {};
    // The fronts the old fittings hung go with them (kitchen/fitting-fronts.ts).
    const state = { ...withoutFittingFrontSettings(studioCtx, current), ...defaults, w, h, d, shape, ...fittedSections, open: false };
    // The reset finish and its stock-backed construction are one choice, including an unset construction.
    if (!inherits && isStockBacked(current)) state.construction = defaults.construction;
    const own = design ? undefined : piecePreset(studioCtx, preset);
    if (!own?.layout || shape || (w === defaults.w && h === defaults.h && d === defaults.d)) return state;
    const laid = presetLayoutDesign(studioCtx, own, own.layout, state, furnitureOffer(studioCtx).offersFitting, offeredMaterials());
    return laid.problems.length
      ? { refused: `The ${own.name.toLowerCase()} opens with a layout that does not fit ${w} × ${h} × ${d} cm (${laid.problems[0]!.message}). Give it the size it starts at to reset it.` }
      : { ...state, ...laid.design };
  }
  return { offeredMaterials, resetCabinetState };
}

const initialSelection = { sel: 0, item: -1, divider: -1, space: null, open: false };

/** A new piece, stamped: a wardrobe, or the storage piece `preset` names, as itself at its own starting size. A preset
 * nothing knows gives a plain wardrobe. A business's own preset then opens with its layout, front style and handle
 * (B74), applied once to the stamped piece at its stamped size, with the fittings the business offers. `catalog`: the
 * business's, which stamps the piece and offers the fittings (B78). `width`: the one asked for, so a platform preset is laid
 * out at it and its fittings reach their boards; where its layout does not go in that width, at its own. */
export function createEditorState(studioCtx: StudioContext, preset?: string, empty = false, width?: number): EditorState {
  const { offeredMaterials } = createCabinetStates({ studioCtx });
  const piece = preset === undefined ? undefined : createPresetDesign(studioCtx, preset);
  const fresh = { ...piece ?? createInitialDesign(), materials: defaultMaterials() };
  const stamped = stampNewPiece(studioCtx, fresh, piece ? storagePieceStart(studioCtx, preset!) : {}).design;
  const own = piece && piecePreset(studioCtx, preset);
  // Every preset opens built as the one preset builder makes it (its layout, stand and drawer fronts), then its own front
  // style and handle (preset-layout.ts withPresetLayout).
  // `empty`: its empty carcass, which every category offers, standing as its preset does, with nothing in it.
  const laid = (design: typeof stamped) => own ? withPresetLayout(studioCtx, design, empty ? emptyCarcass(own) : own, furnitureOffer(studioCtx).offersFitting, offeredMaterials()) : design;
  const holds = (design: typeof stamped) => design.secs.some(bay => bay.length) || !!design.dividers?.length;
  const opened = laid(stamped), asked = own && !own.basedOn && !empty && width !== undefined && width !== stamped.w ? laid({ ...stamped, w: width }) : opened;
  return { ...(holds(asked) || !holds(opened) ? asked : opened), ...initialSelection };
}

/** What the editor shows when every wardrobe is removed: a detached piece of the new design given, which no command saves. */
export const emptyCabinet = (state: EditorState): EditorCabinet => ({ id: 0, name: '', x: 0, y: 0, z: 0, angle: 0, state });
