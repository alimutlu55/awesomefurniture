import type { ImageDesignSpecification } from './image-design-specification.ts';

// Canonical 1K reference renders, independent of the editor viewport size.
export const DESIGN_REFERENCE_WIDTH = 1024;
export const DESIGN_REFERENCE_HEIGHT = 768;
export const DESIGN_REFERENCE_JPEG_QUALITY = .97;

export const IMAGE_VIEWS = ['front', 'left', 'right'] as const;
/** The looks an image can have, which the person chooses from; each has its own prompt (src/pictures/infrastructure/gemini/design-image-styles.ts). */
export const RENDER_STYLES = ['realistic', 'studio', 'concept'] as const;
export type RenderStyle = typeof RENDER_STYLES[number];
/** The look of an image nobody chose one for. */
export const DEFAULT_STYLE: RenderStyle = 'realistic';
export interface RenderPromptConfig {
  category: 'wardrobe' | 'kitchen';
  /** Omitted means `DEFAULT_STYLE`. */
  style?: RenderStyle | undefined;
  /** Foreground props of the realistic photo; the studio and concept looks set their own. */
  stagingLevel: 1 | 2 | 3;
  hasIntegratedLed?: boolean | undefined;
  hasCeilingBulkhead?: boolean | undefined;
}
export interface DesignReferenceImage {
  view: typeof IMAGE_VIEWS[number];
  mimeType: 'image/jpeg';
  data: string;
  width: number;
  height: number;
  camera: { position: number[]; target: number[]; fov: number };
}
export interface DesignImageRequest {
  /** The design it is made of, by its id, so that the person's list can say which. */
  designId?: string;
  specification: ImageDesignSpecification;
  references: DesignReferenceImage[];
  renderConfig?: RenderPromptConfig;
  decorSwatches?: DecorSwatchReference[];
}
export interface DecorSwatchReference { decorId: string; mimeType: 'image/webp' | 'image/jpeg' | 'image/png'; data: string }
/** Where the server answers about AI images: the page orders, lists and fetches them here. */
export const DESIGN_IMAGES = '/api/design-images';
/** How many days a finished image waits for its owner. The pricing, privacy and terms pages say so too. */
export const IMAGE_DAYS = 7;
/** The kinds of picture an image may come as. */
export const GENERATED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export type GeneratedImageType = typeof GENERATED_IMAGE_TYPES[number];
/** How an ordered image is doing. */
export const IMAGE_STATES = ['making', 'ready', 'failed'] as const;
export type ImageState = typeof IMAGE_STATES[number];
/** An ordered image as its owner sees it: what `/api/design-images` answers. */
export interface DesignImageView {
  id: string;
  style: RenderStyle;
  /** The design it was made of; null when that is not known. The design may be deleted since. */
  designId: string | null;
  status: ImageState;
  /** Why there is no image, when it failed: a code the page has its own words for. */
  failure: string | null;
  createdAt: string;
  /** Until when it can be fetched, once it is ready. */
  availableUntil: string | null;
}
/** `credits`: the balance after this image was paid for, and what it cost. */
export interface DesignImageOrdered { image: DesignImageView; credits: { balance: number; cost: number } }
