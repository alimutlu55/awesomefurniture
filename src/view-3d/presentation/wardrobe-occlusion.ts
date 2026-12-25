import * as THREE from 'three';

const GHOST_OPACITY = 0.22;

/**
 * Lets some of the furniture step back so that what is worked on is seen through it: it becomes see-through, and takes its
 * own materials again afterwards. `faded` says which of the pieces' `groups` step back; the worktops, plinths and other
 * parts that pieces share do so with any of them.
 */
export function syncFurnitureTransparency(groups: readonly THREE.Object3D[], faded: (piece: THREE.Object3D) => boolean, scene?: THREE.Scene) {
  const targets = groups.map(group => ({ root: group, transparent: faded(group) })), shared = scene?.getObjectByName('kitchen-runs');
  if (shared) targets.push({ root: shared, transparent: targets.some(({ transparent }) => transparent) });
  for (const { root, transparent } of targets) {
    root.userData.furnitureTransparent = transparent;
    root.traverse((obj: THREE.Object3D) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh && !(obj as THREE.Line).isLine) return;
      if (mesh.userData.floorShadow) return;
      const mat = mesh.material as THREE.Material & { opacity?: number } | undefined;
      if (!mat || Array.isArray(mat) || mat.visible === false) return;
      if (transparent) {
        if (mesh.userData.ghostMaterial) return;
        const orig = mat;
        const ghost = orig.clone() as THREE.Material & { opacity: number; transparent: boolean; depthWrite: boolean };
        ghost.transparent = true;
        ghost.opacity = Math.min(orig.opacity ?? 1, GHOST_OPACITY);
        ghost.depthWrite = false;
        mesh.userData.origMaterial = orig;
        mesh.userData.ghostMaterial = ghost;
        mesh.material = ghost;
      } else if (mesh.userData.origMaterial) {
        const ghost = mesh.userData.ghostMaterial as THREE.Material | undefined;
        mesh.material = mesh.userData.origMaterial;
        delete mesh.userData.origMaterial;
        delete mesh.userData.ghostMaterial;
        ghost?.dispose();
      }
    });
  }
}
