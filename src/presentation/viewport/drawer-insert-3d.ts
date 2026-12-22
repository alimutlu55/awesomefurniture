import { Mesh, type Material, type Object3D } from 'three';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import { gridBoards, type BoxInside } from '../../domain/make/drawer-insert-boards';
import { INSERT_BOARD } from '../../domain/materials/decor-library';
import { drawerInsert, insertIn } from '../../domain/wardrobe/drawer-inserts';
import type { DrawerMechanism } from '../../domain/wardrobe/drawer-mechanism';
import type { EditorItem } from '../../domain/wardrobe/editor-design';
import { boardSeed, boardUVs, scanMapping } from './board-geometry';
import { boardGeometry } from './board-solid-3d';
import { createDecorMaterial } from './cabinet-materials';

/** The room inside a drawer's box as it is drawn, in its own frame: what Make reads of the box it cuts (drawer-insert-boards.ts). */
export function mechanismInside({ box }: Pick<DrawerMechanism, 'box'>): BoxInside {
  const part = (name: string) => box.filter(p => p.name === name), [l, r] = part('Box side').sort((a, b) => a.x - b.x), back = part('Box back')[0]!, bottom = part('Box bottom')[0]!;
  return { x0: l!.x + l!.w / 2, x1: r!.x - r!.w / 2, y0: bottom.y + bottom.h / 2, y1: l!.y + l!.h / 2, z0: back.z + back.d / 2, z1: l!.z + l!.d / 2 };
}

/** A drawer's insert standing in its box, drawn from the dividers Make cuts, slots and layers and all: it goes on the drawer's
 * travelling part, so it comes out with it. One plywood for a piece, made when its first insert is drawn and given to `own`. */
export function createDrawerInserts({ studioCtx, resources, own }: { studioCtx: StudioContext; resources: Parameters<typeof createDecorMaterial>[0]; own(material: Material): void }) {
  requireStudioCtx(studioCtx, 'createDrawerInserts');
  let plywood: Material | undefined;
  return (it: EditorItem, mechanism: DrawerMechanism, slide: Object3D) => {
    const def = drawerInsert(insertIn(it));
    if (!def) return;
    for (const board of gridBoards(def, mechanismInside(mechanism))) {
      if (!plywood) own(plywood = createDecorMaterial(resources, INSERT_BOARD));
      const { geometry, centre } = boardGeometry(board, { w: 0, h: 0, d: 0 });
      boardUVs(geometry, boardSeed(board.x0, board.y0, board.z0), INSERT_BOARD.grainDirection, scanMapping(INSERT_BOARD));
      const mesh = new Mesh(geometry, plywood);
      mesh.position.copy(centre);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.insert = def.key;
      slide.add(mesh);
    }
  };
}
