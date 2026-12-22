import { FrontSide, Group, Mesh, type Material, type Object3D } from 'three';
import type { EditorState } from '../../application/projects/editor-scene';
import { doorOffers, putDoors } from '../../domain/wardrobe/door-offers';
import { leafKey, parseLeafKey } from '../../domain/wardrobe/front-styles';
import { getDecor } from '../../domain/materials/decor-catalog';
import { createDecorMaterial } from './cabinet-materials';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

/** How much of a door an open space offers is seen, and of the one pointed at. */
const FAINT = .5, LIT = .85;

/** The doors a piece's open spaces would get, drawn faintly where they would hang (Fronts on the piece, door-mode.ts). */
export function createGhostDoors({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createGhostDoors');
  /**
   * Draws them into `group`: the very doors a tap hangs (`putDoors`), drawn by `render` as every door is, then faded. They
   * are no part of the piece: nothing picks, opens or measures them.
   */
  function renderGhostDoors(design: EditorState, widths: readonly number[], group: Object3D, resources: Parameters<typeof createDecorMaterial>[0], render: (made: EditorState, into: Object3D) => void): void {
    const { offers } = doorOffers(studioCtx, design, widths), made = offers.length ? putDoors(studioCtx, design, widths) : { reason: '' };
    if ('reason' in made) return;
    const drawn = new Group(), keys = new Set(offers.map(o => o.key));
    render({ ...design, doors: made.doors, fronts: made.fronts }, drawn);
    const owned = ((group.userData.ownedMaterials ??= []) as Material[]);
    owned.push(...(drawn.userData.ownedMaterials as Material[] | undefined ?? []));
    const faded = new Map<string, Material>();
    /** A material of its own for each offer, so one can stand out: board surfaces made anew (they load their picture), the rest copied. */
    const faint = (material: Material, key: string) => {
      const id = key + material.uuid, had = faded.get(id);
      if (had) return had;
      const decor = material.userData.decorId as string | undefined, copy = decor ? createDecorMaterial(resources, getDecor(studioCtx, decor)) : material.clone();
      const seen = material.transparent ? material.opacity : 1;
      Object.assign(copy.userData, material.userData, { ghostSeen: seen });
      Object.assign(copy, { transparent: true, opacity: seen * FAINT, depthWrite: true, side: FrontSide });
      faded.set(id, copy); owned.push(copy);
      return copy;
    };
    for (const leaf of [...drawn.children]) {
      const at = parseLeafKey(String(leaf.userData.leaf ?? '')), key = at && leafKey(at.bay, at.row);
      if (!key || !keys.has(key)) continue;
      leaf.traverse(part => {
        delete part.userData.leaf;
        part.userData.ghostDoor = key;
        if (!(part instanceof Mesh)) return;
        part.castShadow = false;
        part.material = Array.isArray(part.material) ? part.material.map(m => faint(m, key)) : faint(part.material as Material, key);
      });
      group.add(leaf);
    }
  }
  return { renderGhostDoors };
}

/** Shows the doors the space `key` offers more strongly, and every other as faintly as before. */
export function glowGhostDoors(root: Object3D, key: string | null): void {
  root.traverse(part => {
    if (!(part instanceof Mesh) || part.userData.ghostDoor === undefined) return;
    for (const material of (Array.isArray(part.material) ? part.material : [part.material]) as Material[]) {
      material.opacity = Number(material.userData.ghostSeen ?? 1) * (part.userData.ghostDoor === key ? LIT : FAINT);
    }
  });
}
