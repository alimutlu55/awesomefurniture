import { DEFAULT_STYLE, IMAGE_VIEWS, type DecorSwatchReference, type DesignReferenceImage, type RenderPromptConfig, type RenderStyle } from '../../application/projects/design-image.ts';
import { createDecorSwatchInputs } from './decor-swatch-inputs';
import { createDesignImageContract } from './design-image-contract';
import { renderCategory, createConfigurationSummary, type ConfigurationForImage } from '../../application/projects/configuration-summary.ts';
import { stylePrompt } from './design-image-styles.ts';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';

export const GEMINI_IMAGE_MODEL = 'gemini-nano-banana-2.1';

export interface WrittenOrder { readonly style: RenderStyle; readonly designId: string | null; readonly order: string }

/** Orders for the image provider, written under the studio's items (B90): its own materials, front styles, handles and
 * finishes are described. An order is complete, so whoever sends it needs neither the design nor the catalog. */
export function createDesignImageOrders({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createDesignImageOrders');
  const { serializeConfigurationSummary } = createConfigurationSummary({ studioCtx });
  const { decorSwatchInputs } = createDecorSwatchInputs({ studioCtx });
  const { parseDesignImageRequest } = createDesignImageContract({ studioCtx });

  /** The body of the request that makes this design's image. */
  function designImageOrder(input: { references: DesignReferenceImage[]; specification: ConfigurationForImage; renderConfig?: RenderPromptConfig | undefined;
    decorSwatches?: DecorSwatchReference[] | undefined }): string {
    // Validation accepts views in any order. Keep the numbered image roles stable at the provider boundary.
    const references = [...input.references].sort((a, b) => IMAGE_VIEWS.indexOf(a.view) - IMAGE_VIEWS.indexOf(b.view));
    const renderConfig = input.renderConfig ?? { category: renderCategory(input.specification), stagingLevel: 2 };
    const prompt = stylePrompt(renderConfig);
    return JSON.stringify({
      model: GEMINI_IMAGE_MODEL, store: false,
      // Medium thinking: about a fifth cheaper per image than high; raise it if photographs suffer.
      generation_config: { thinking_level: 'medium' },
      system_instruction: prompt.systemInstruction(renderConfig),
      input: [
        ...references.flatMap(image => [
          { type: 'text', text: prompt.referenceLabels[image.view] },
          { type: 'image', mime_type: image.mimeType, data: image.data },
        ]),
        ...decorSwatchInputs(input.specification, input.decorSwatches),
        { type: 'text', text: `${prompt.request}\n${serializeConfigurationSummary(input.specification)}\n${prompt.completion}` },
      ],
      // ImageResponseFormat accepts JPEG output; PNG remains valid as an input image format.
      // Do not send `delivery`: Nano Banana 2.1 rejects it and returns inline data by default.
      // Match the canonical 1024 × 768 reference aspect ratio to prevent reframing at the edges.
      response_format: [
        { type: 'text' },
        { type: 'image', mime_type: 'image/jpeg', image_size: '2K', aspect_ratio: '4:3' },
      ],
    });
  }
  /** The order for what the page sent; null when that is no design this studio can make. */
  function orderFrom(sent: unknown): WrittenOrder | null {
    const input = parseDesignImageRequest(sent);
    return input && { style: input.renderConfig?.style ?? DEFAULT_STYLE, designId: input.designId ?? null, order: designImageOrder(input) };
  }
  return { designImageOrder, orderFrom };
}
