import type { DecorSwatchReference } from '../../application/projects/design-image';
import type { ConfigurationForImage } from '../../application/projects/configuration-summary';
import { createSelectedDecors } from '../../application/projects/selected-decors';
import { decorCode } from '../../../catalogue/domain/materials/decor-catalog';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';

/** The decor swatches an image request sends, under the studio's items. */
export function createDecorSwatchInputs({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createDecorSwatchInputs');
  const { selectedDecors } = createSelectedDecors({ studioCtx });

  /** Geometry images always come first; swatches supply material appearance and never a camera or layout. `known` is the
   * request's catalog (B90), so a business's own material is named by its own code and name. */
  function decorSwatchInputs(specification: ConfigurationForImage, swatches: readonly DecorSwatchReference[] = []) {
    const selected = selectedDecors(specification);
    // Number the swatches actually sent: a skipped swatch must not shift the next one onto the wrong image.
    let image = 3;
    return swatches.flatMap(swatch => {
      const entry = selected.find(({ sku }) => sku.id === swatch.decorId);
      if (!entry?.sku.pbr.textureUrl) return [];
      const { sku, zones } = entry;
      return [
        { type: 'text', text: `Image ${++image} is the exact 2D manufacturer board swatch for ${decorCode(sku)} ${sku.name}. `
          + `Apply this color, grain pattern and ${sku.surfaceStructure} surface only to ${zones.join('; ')} in Image 1. `
          + `Respect Grain: ${sku.grainDirection}; rotate the swatch grain to follow that direction. `
          + 'This is a material reference only; preserve the Image 1 camera and geometry.' },
        { type: 'image', mime_type: swatch.mimeType, data: swatch.data },
      ];
    });
  }
  return { decorSwatchInputs };
}
