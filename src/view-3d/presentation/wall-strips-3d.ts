import type { Material, Object3D } from 'three';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import type { MountedBoard } from '../../furniture/domain/boards/cabinet-boards';
import { getDecor } from '../../catalogue/domain/materials/decor-catalog';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { createDecorMaterial, type createCabinetMaterials } from './cabinet-materials';
import { panelBuilder, type BoxBuilder, type PrismBuilder } from './frame-geometry';

/** A piece's filler strips drawn (drawings/strip-boards.ts): each face strip and its batten where they end up on the wall,
 * in the board they are cut from. They are the piece's own meshes, so a tap on one chooses the piece as its sides do. */
export function createWallStripModels({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createWallStripModels');
  return {
    renderWallStrips(design: Pick<EditorDesign, 'w' | 'd'>, group: Object3D, { box, prism, materials, boards, resources }: { readonly box: BoxBuilder; readonly prism: PrismBuilder;
      readonly materials: Pick<ReturnType<typeof createCabinetMaterials>, 'panel' | 'front'>; readonly boards: readonly MountedBoard[]; readonly resources: Parameters<typeof createDecorMaterial>[0] }): void {
      const panel = panelBuilder(box, prism), own = new Map<string, Material>();
      const materialOf = ({ decorId, stock }: MountedBoard) => {
        if (!decorId) return stock === 'front' ? materials.front : materials.panel;
        let made = own.get(decorId);
        if (!made) {
          own.set(decorId, made = createDecorMaterial(resources, getDecor(studioCtx, decorId)));
          (group.userData.ownedMaterials ??= []).push(made);
        }
        return made;
      };
      for (const b of boards) if (b.strip) {
        const outline = b.outline ?? [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }];
        panel(outline.map(p => ({ x: p.x - design.w / 2, y: p.y })), b.z1 - b.z0, (b.z0 + b.z1 - design.d) / 2, materialOf(b));
      }
    },
  };
}
