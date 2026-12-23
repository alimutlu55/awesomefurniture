import * as THREE from 'three';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { onFurnitureLegs } from '../../furniture/domain/stand-choice';
import { legForm, FURNITURE_LEG_ENTRY } from '../../catalogue/domain/hardware/furniture-legs-hardware';
import { legFinish } from '../../design/domain/hardware/leg-finishes';
import { pieceVariant } from '../../catalogue/domain/hardware/piece-variants';
import { findDecor } from '../../catalogue/domain/materials/decor-catalog';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { createDecorMaterial } from './cabinet-materials';
import type { LegMaterials } from './furniture-leg-3d';

/** The plate a wooden leg is screwed on by, and a glide on the floor. */
export const LEG_STEEL = '#85888c', LEG_GLIDE = '#1f1e1c';

interface PieceMaterials { readonly hardware: THREE.Material; readonly owned?: THREE.Material[] }
type WithLegs<M> = M & { readonly legs?: LegMaterials };
export type LegResources = Parameters<typeof createDecorMaterial>[0];

/** The piece's materials with what its legs are drawn in: a wooden one in its colour, with the grain of the board it is named
 * after or painted; a metal one in the metal of the piece's handles. As they are for a piece not on legs. The legs' own are
 * disposed with the piece's (`owned`). */
export function createLegMaterials({ studioCtx, resources }: { readonly studioCtx: StudioContext; readonly resources: LegResources }) {
  requireStudioCtx(studioCtx, 'createLegMaterials');
  return function withLegs<M extends PieceMaterials>(design: EditorDesign, materials: M): WithLegs<M> {
    if (!onFurnitureLegs(design)) return materials;
    const wooden = legForm(pieceVariant(studioCtx, design, FURNITURE_LEG_ENTRY)).material === 'wood', finish = legFinish(design.construction?.legFinish);
    const sku = wooden && finish.decor ? findDecor(studioCtx, finish.decor) : undefined;
    const leg = !wooden ? materials.hardware : sku ? createDecorMaterial(resources, sku) : resources.M(finish.colour, { roughness: .42, metalness: 0 });
    const plate = resources.M(LEG_STEEL, { roughness: .5, metalness: .6 }), glide = resources.M(LEG_GLIDE, { roughness: .8, metalness: 0 });
    materials.owned?.push(...(wooden ? [leg] : []), plate, glide);
    return { ...materials, legs: { leg, plate, glide } };
  };
}
