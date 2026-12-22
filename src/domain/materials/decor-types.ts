/**
 * The physical family a material is made as: its physics, zones and glass behaviour. A business's own family is based on
 * one (`material-families`, B82); a material keeps the platform family here as its `category`.
 */
export type DecorCategory = 'wood_melamine' | 'natural_veneer' | 'unicolor_matte' | 'high_gloss'
  | 'textile_leather' | 'stone_mineral' | 'metallic_brushed' | 'glass_mirror';
export type TargetZone = 'carcass' | 'fronts' | 'worktop' | 'backing' | 'drawers' | 'backsplash';

export const CONSTRUCTIONS = [
  { value: 'melamine', label: 'Melamine on chipboard' },
  { value: 'lacquered_mdf', label: 'Lacquered MDF' },
  { value: 'laminate_on_mdf', label: 'Laminate on MDF' },
  { value: 'veneered_mdf', label: 'Veneered MDF' },
  { value: 'compact_hpl', label: 'Compact HPL' },
  { value: 'plywood', label: 'Plywood' },
  { value: 'glass', label: 'Glass' },
  { value: 'mirror', label: 'Mirror' },
] as const;
export type BoardConstruction = typeof CONSTRUCTIONS[number]['value'];

export interface BoardDecorSKU {
  readonly id: string;
  readonly manufacturer: string;
  readonly code: string;
  readonly surfaceStructure: string;
  readonly name: string;
  /** The platform family it is made as: its physics, zones and glass behaviour. Every behaviour reads this. */
  readonly category: DecorCategory;
  /** The business's own family it was entered in (`material-families`, B82), based on `category`; absent: `category`'s. */
  readonly family?: string | undefined;
  readonly allowedZones: readonly TargetZone[];
  /** Configurator's finished stock/assembly thickness, not the raw laminate/veneer sheet. */
  readonly thicknessMm: number;
  /** The board (its id) this is another thickness of. A person or an agent chooses the board, and a part takes the
   * thickness it is cut in (`boardStock`), so a list of finishes shows the board alone (`boardChoices`). */
  readonly stockOf?: string | undefined;
  readonly edgeBand: { readonly thicknessMm: number; readonly matching: boolean };
  readonly edgeBandingSpec: string;
  readonly grainDirection: 'vertical' | 'horizontal' | 'none';
  readonly construction?: BoardConstruction;
  /** How many layers its raw edge shows, on a plywood left unbanded so that they are seen: no tape goes on its edges and
   * the app draws its look (`plywood-look.ts`). Absent: its edges are banded, or show nothing. */
  readonly plies?: number | undefined;
  readonly glassStyle?: 'smoked' | 'fluted' | 'silver_mirror' | 'bronze_mirror';
  readonly pbr: {
    readonly baseHex: string; readonly roughness: number; readonly metalness: number;
    readonly transmission?: number; readonly clearcoat?: number; readonly clearcoatRoughness?: number;
    readonly ior?: number; readonly thickness?: number;
    readonly textureUrl?: string; readonly swatchUrl?: string;
    readonly textureSizeCm?: readonly [number, number]; readonly textureGrainAxis?: 'u' | 'v';
    readonly relief?: 'weave' | 'leather' | 'pores' | 'brushed' | 'fluted';
  };
  readonly aiPromptDescriptor: string;
  readonly sourceUrl: string;
}

export const MATERIAL_FAMILIES: Readonly<Record<DecorCategory, string>> = {
  wood_melamine: 'Woodgrains', natural_veneer: 'Real wood veneers', unicolor_matte: 'Unicolor mattes', high_gloss: 'High gloss',
  textile_leather: 'Linen & leather', stone_mineral: 'Stone & marble', metallic_brushed: 'Brushed metals', glass_mirror: 'Glass & mirror',
};

/** A material family as the `material-families` collection holds it (B82): a platform family is based on itself. */
export interface MaterialFamily {
  readonly id: string;
  readonly name: string;
  /** The platform family it is made as: its materials take that family's physics, zones and glass behaviour. */
  readonly basedOn: DecorCategory;
}

/** The platform's families as collection items, in `MATERIAL_FAMILIES`' order. */
export const PLATFORM_MATERIAL_FAMILIES: readonly MaterialFamily[] = (Object.entries(MATERIAL_FAMILIES) as [DecorCategory, string][])
  .map(([id, name]) => Object.freeze({ id, name, basedOn: id }));

/** Whether an id is one of the platform's families, not a business's own. */
export const isPlatformFamily = (id: string): id is DecorCategory => Object.hasOwn(MATERIAL_FAMILIES, id);

/**
 * Whether a glass front is a mirror: made as one (`construction`), or glazed as one (`glassStyle`). The one rule that tells
 * a mirror from glass (B82): never its name, so an own mirror is one whatever it is called.
 */
export const isMirror = (decor: Pick<BoardDecorSKU, 'construction' | 'glassStyle'>): boolean =>
  decor.construction === 'mirror' || decor.glassStyle === 'silver_mirror' || decor.glassStyle === 'bronze_mirror';
