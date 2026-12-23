import { furnitureOffer } from '../../furniture/domain/furniture-offer';
import { buildPreset } from '../../furniture/domain/preset-builder';
import type { PiecePreset } from '../../furniture/domain/piece-presets';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import type { DesignSpec, SpecProblem } from '../domain/design-spec';
import { presetDesign } from '../../furniture/domain/wardrobe/default-design';
import { createCabinetStates } from '../../furniture/application/projects/editor-state';

/** How far from the width asked for another is looked for, cm. */
const REACH = 100;

/**
 * Storage pieces an assistant asks for at a width their inside does not go in (a glass door over 60 cm, a rail in a bay of
 * 40): the reason, and the nearest width it does. Asked of an assistant's spec only, as planningProblems is: a design a
 * person already has opens as it did.
 */
export function createPresetWidths({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createPresetWidths');
  function presetWidthProblems(spec: DesignSpec): SpecProblem[] {
    const pieces = spec.storage ?? [];
    if (!pieces.some(p => p.width !== undefined && !p.empty)) return [];
    const offer = furnitureOffer(studioCtx), takes = { offersFitting: offer.offersFitting, materials: createCabinetStates({ studioCtx }).offeredMaterials() };
    const wrongAt = (preset: PiecePreset, w: number) => buildPreset(studioCtx, preset, { ...presetDesign(preset), w }, takes).problems[0]?.message;
    return pieces.flatMap((piece, i) => {
      const preset = offer.storagePresets.find(p => p.id === piece.piece), width = piece.width;
      // A business's own preset is drawn at its own size, and one that opens empty at its own width is not stopped by another.
      if (!preset?.layout || preset.basedOn || piece.empty || width === undefined || Math.abs(width - preset.size.w) < .05 || wrongAt(preset, preset.size.w)) return [];
      const reason = wrongAt(preset, width);
      if (!reason) return [];
      // Towards its own width first: that one goes.
      const towards = Math.sign(preset.size.w - width);
      let nearest = preset.size.w;
      for (let by = 1; by <= REACH && Math.abs(preset.size.w - width) > by; by++) {
        const at = Math.round(width) + towards * by;
        if (!wrongAt(preset, at)) { nearest = at; break; }
      }
      return [{ path: `storage[${i}].width`, message: `What a ${preset.name.toLowerCase()} comes with does not go in ${width} cm: ${reason} Nearest width it goes in: ${nearest}. Or give "empty": true and set it out yourself.` }];
    });
  }
  return { presetWidthProblems };
}
