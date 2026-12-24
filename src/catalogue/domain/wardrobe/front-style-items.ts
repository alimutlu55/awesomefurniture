import type { DecorCategory } from '../materials/decor-types';
import type { BoardDecorSKU } from '../materials/decor-catalog';

/** A style's numbers: its geometry's number fields and choices, by field key. */
export type FrontNumbers = Readonly<Record<string, number | string>>;

export interface FrontStyleDef {
  readonly key: string;
  readonly name: string;
  /** What it looks like, in two or three words. */
  readonly note?: string | undefined;
  /** Its geometry (front-geometries.ts FRONT_GEOMETRIES): how it is shaped. */
  readonly geometry: string;
  /** Its geometry's numbers and choices, each within the geometry's platform limits. */
  readonly numbers: FrontNumbers;
  /** The overlays an own style narrows its geometry's to (front-overlays ids); absent: every overlay its geometry hangs with. */
  readonly overlays?: readonly string[] | undefined;
  /**
   * The material families it can be made in (`material-families` ids: a platform family, or a business's own, B82): a frame
   * and panel, or a routed edge, needs a board that can be machined. Asked through `madeIn`.
   */
  readonly decors: readonly string[];
  /** The platform style it is made as on a leaf its geometry does not fit; absent: the platform slab. */
  readonly fallback?: string | undefined;
  /** A framed infill geometry's infill: a material allowed on fronts (glass, mirror, cane). */
  readonly infill?: string | undefined;
  /** An own style's product code, supplier and picture (OWN_PRODUCT_FIELDS). */
  readonly code?: string | undefined;
  readonly supplier?: string | undefined;
  readonly picture?: string | undefined;
  /** The `frontProfile` value in saved materials that already means this style (designs saved before styles). */
  readonly materialProfile?: 'slab' | 'micro_shaker';
}

/**
 * Whether a style is made in a material: the style names the material's own family (B82) or the platform family it is
 * made as. The one rule every reader asks.
 */
export const madeIn = (style: Pick<FrontStyleDef, 'decors'>, decor: Pick<BoardDecorSKU, 'category' | 'family'>): boolean =>
  style.decors.includes(decor.category) || (decor.family !== undefined && style.decors.includes(decor.family));

const ALL_FRONT_DECORS = ['wood_melamine', 'natural_veneer', 'unicolor_matte', 'high_gloss', 'textile_leather',
  'stone_mineral', 'metallic_brushed', 'glass_mirror'] as const satisfies readonly DecorCategory[];

export const FRONT_STYLES = [
  { key: 'slab', name: 'Slab', note: 'Flat, modern', geometry: 'slab', numbers: { edge: 'square', profileMm: 10 },
    decors: ALL_FRONT_DECORS, materialProfile: 'slab' },
  { key: 'shaker', name: 'Shaker', note: 'Framed panel', geometry: 'shaker', numbers: { build: 'routed', stileMm: 65, railMm: 65, recessMm: 6, innerProfile: 'square' },
    decors: ['unicolor_matte', 'natural_veneer'], materialProfile: 'micro_shaker' },
  { key: 'profiled', name: 'Profiled edge', note: 'Shaped edge', geometry: 'slab', numbers: { edge: 'moulded', profileMm: 10 },
    decors: ['unicolor_matte', 'natural_veneer'] },
  { key: 'rail', name: 'Handle rail', note: 'Grip along the top', geometry: 'grip', numbers: { kind: 'routed', side: 'top', heightMm: 30, depthMm: 20 },
    decors: ['wood_melamine', 'unicolor_matte', 'high_gloss', 'natural_veneer'] },
  { key: 'rounded', name: 'Rounded corners', note: 'Soft corners', geometry: 'rounded', numbers: { curve: 'arc', cornerMm: 40, which: 'all' },
    decors: ['wood_melamine', 'unicolor_matte', 'high_gloss', 'natural_veneer'] },
  { key: 'slim', name: 'Slim Shaker', note: 'Thin frame', geometry: 'shaker',
    numbers: { build: 'five-piece', stileMm: 28, railMm: 28, recessMm: 4, innerProfile: 'square' },
    decors: ['wood_melamine', 'unicolor_matte', 'natural_veneer'] },
  { key: 'fluted', name: 'Fluted', note: 'Fine grooves', geometry: 'grooved',
    numbers: { grooveShape: 'round', grooveWidthMm: 18, grooveDepthMm: 5, pitchMm: 26, direction: 'vertical', remainder: 'ends', rhythm: 'leaf' },
    decors: ['unicolor_matte', 'natural_veneer'] },
  { key: 'slatted', name: 'Slatted', note: 'Upright slats', geometry: 'slatted',
    numbers: { slatWidthMm: 34, gapMm: 10, slatDepthMm: 8, direction: 'vertical', backing: 'board', remainder: 'ends', rhythm: 'leaf' },
    decors: ['wood_melamine', 'unicolor_matte', 'natural_veneer'] },
  { key: 'arched', name: 'Arched', note: 'Curved panel', geometry: 'arched', numbers: { frameMm: 56, recessMm: 7, archMm: 110 },
    decors: ['unicolor_matte', 'natural_veneer'] },
] as const satisfies readonly FrontStyleDef[];

declare module '../collection-items' {
  interface CollectionItems { 'front-styles': FrontStyleDef }
}
