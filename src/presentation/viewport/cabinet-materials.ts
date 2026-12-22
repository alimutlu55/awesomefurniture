import * as THREE from 'three';
import { handleFinishDef } from '../../domain/wardrobe/handles';
import type { FinishSheen } from '../../domain/hardware/handles-hardware';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { getDecor, type BoardDecorSKU } from '../../domain/materials/decor-catalog';
import { accessoryFinishDef, resolveMaterials, type LegacyFinish } from '../../domain/materials/configured-materials';
import type { createViewportResources } from './viewport-resources.js';
import { applyBoardColorRendering } from './board-color-rendering';
import { boardScan } from '../../domain/materials/board-scans';
import { applyMaterialRelief } from './material-relief';
import { applyPlywoodLook } from './plywood-look';
import { startLoadingShimmer } from './loading-shimmer';
import { applyGlassSeeThrough } from './glass-see-through';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

/** How a metal of each sheen takes light in 3D. */
const SHEEN_LOOK: Readonly<Record<FinishSheen, { readonly metalness: number; readonly roughness: number }>> = {
  matte: { metalness: .35, roughness: .75 }, satin: { metalness: .8, roughness: .4 }, polished: { metalness: .95, roughness: .15 },
};
/** A sliding leaf's aluminium frame where its handle finish gives none. */
const FRAME_COLOUR = '#242426';

type DecorTexture = ReturnType<typeof createViewportResources>['decorTexture'];
/** Shows a decor's scan on a surface: the everyday one as soon as it is here, then the sharp one in its place. The
 * sharp one is asked for only after the first is shown, so nothing waits for it, and where it fails the first stays. */
function showScan(material: THREE.MeshStandardMaterial, url: string, decorTexture: DecorTexture) {
  const held = new Set<{ dispose(): void }>(), sharp = boardScan(url);
  let disposed = false;
  // Until its scan arrives the surface shows the app's loading state, on this surface only.
  const loading = startLoadingShimmer(material);
  const everyday = decorTexture(url, scan => {
    loading.done();
    if (disposed) return;
    material.map = scan;
    material.color.set('#ffffff'); material.userData.referenceColor = new THREE.Color('#ffffff'); material.needsUpdate = true;
    if (!sharp) return;
    held.add(decorTexture(sharp, better => {
      if (disposed) return;
      // Same kind of picture, so the surface's shader stands: only what it samples changes.
      if (!material.map) material.needsUpdate = true;
      material.map = better;
      held.delete(everyday); everyday.dispose();
    }));
  }, () => loading.done());
  held.add(everyday);
  material.addEventListener('dispose', () => { disposed = true; for (const scan of held) scan.dispose(); });
}

type Resources = Pick<ReturnType<typeof createViewportResources>, 'M'> & Partial<Pick<ReturnType<typeof createViewportResources>, 'decorTexture' | 'boardLight'>>;
/** Plain finishes never borrow generic oak grain. A verified albedo uses white tint. */
export function createDecorMaterial(resources: Resources, sku: BoardDecorSKU) {
  const physical = sku.category === 'glass_mirror' || sku.category === 'high_gloss';
  const coated = physical ? new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(sku.pbr.baseHex).convertSRGBToLinear(), roughness: sku.pbr.roughness, metalness: sku.pbr.metalness,
    clearcoat: sku.pbr.clearcoat ?? 0, clearcoatRoughness: sku.pbr.clearcoatRoughness ?? .1, ior: sku.pbr.ior ?? 1.5,
  }) : null;
  const material: THREE.MeshStandardMaterial = coated ?? resources.M(sku.pbr.baseHex, { roughness: sku.pbr.roughness, metalness: sku.pbr.metalness });
  material.userData.board = true;
  material.userData.decorId = sku.id;
  if (coated && (sku.pbr.transmission ?? 0) > 0) applyGlassSeeThrough(coated, sku.pbr.transmission!);
  if (material.transparent) material.depthWrite = false;
  material.userData.glassStyle = sku.glassStyle;
  material.userData.panelThickness = sku.thicknessMm / 10;
  material.userData.grainDirection = sku.grainDirection;
  material.userData.boardMapping = { sizeCm: sku.pbr.textureSizeCm ?? [231.1, 130], grainAxis: sku.pbr.textureGrainAxis ?? 'u', ...(sku.plies ? { plies: sku.plies } : {}) };
  if (!physical && sku.category !== 'metallic_brushed') applyBoardColorRendering(material, resources.boardLight, sku.category === 'unicolor_matte');
  applyMaterialRelief(material, sku);
  if (sku.plies) applyPlywoodLook(material, sku.pbr.baseHex);
  if (sku.pbr.textureUrl && resources.decorTexture) showScan(material, sku.pbr.textureUrl, resources.decorTexture);
  return material;
}

/** Keep an individual pull's sheen and contact shadows identical to a whole cabinet in the same metal. */
export function createHandleMaterial(resources: Resources, handleFinish: ReturnType<typeof handleFinishDef>) {
  const hardware = resources.M(handleFinish.colour, { ...SHEEN_LOOK[handleFinish.sheen] });
  hardware.userData.noAmbientShade = true;
  return hardware;
}

export function createCabinetMaterials(studioCtx: StudioContext, resources: Resources, design: Pick<EditorDesign, 'fin' | 'materials' | 'frontThickness'> & Partial<Pick<EditorDesign, 'fronts'>> | LegacyFinish) {
  requireStudioCtx(studioCtx, 'createCabinetMaterials');
  const materials = resolveMaterials(typeof design === 'string' ? { fin: design } : design);
  const carcass = getDecor(studioCtx, materials.carcassDecorId), fronts = getDecor(studioCtx, materials.frontDecorId);
  const panel = createDecorMaterial(resources, carcass), door = createDecorMaterial(resources, fronts);
  const front = fronts.category === 'glass_mirror' ? createDecorMaterial(resources, carcass) : door;
  if (typeof design !== 'string' && design.frontThickness !== undefined) door.userData.panelThickness = front.userData.panelThickness = design.frontThickness;
  // The handle's and the fittings' metal: their finish's colour and sheen (an unknown finish draws as the first).
  const handleFinish = handleFinishDef(studioCtx, materials.handleFinish), accessoryFinish = accessoryFinishDef(studioCtx, materials.internalAccessoryFinish);
  door.userData.frameColor = handleFinish.frameColour ?? FRAME_COLOUR;
  const back = createDecorMaterial(resources, getDecor(studioCtx, materials.backingDecorId ?? carcass.id)), plinth = createDecorMaterial(resources, carcass);
  const boxBoard = getDecor(studioCtx, materials.drawerDecorId ?? carcass.id), drawer = createDecorMaterial(resources, boxBoard);
  // Under plywood walls a drawer's bottom is the back's board, as Make cuts it (drawer-box.ts).
  const drawerBottom = boxBoard.plies ? back : drawer;
  panel.userData.finishZone = plinth.userData.finishZone = 'carcass';
  door.userData.finishZone = front.userData.finishZone = 'fronts';
  back.userData.finishZone = materials.backingDecorId ? 'backing' : 'carcass';
  drawer.userData.finishZone = materials.drawerDecorId ? 'drawers' : 'carcass';
  const hardware = createHandleMaterial(resources, handleFinish);
  const accessory = resources.M(accessoryFinish.colour, { ...SHEEN_LOOK[accessoryFinish.sheen] });
  accessory.userData.noAmbientShade = true;
  return { panel, front, door, back, drawer, drawerBottom, plinth, hardware, accessory, owned: [...new Set([panel, front, door, back, drawer, plinth, hardware, accessory])] };
}
