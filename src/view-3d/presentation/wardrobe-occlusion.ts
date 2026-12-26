import * as THREE from 'three';

const GHOST_OPACITY = 0.22;
/** TRIAL: one see-through copy of a material for all that is drawn with it. */
const ghosts = new WeakMap<THREE.Material, { material: THREE.Material & { opacity: number; transparent: boolean; depthWrite: boolean }; users: number }>();

/** Makes everything under `root` see-through, or gives it back its own materials: also before it is taken down, so that it
 * is its own materials that are disposed of with it. A mirror is left out meanwhile: it draws its reflection over all. */
export function stepBack(root: THREE.Object3D, transparent: boolean) {
  root.userData.furnitureTransparent = transparent;
  root.traverse((obj: THREE.Object3D) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh && !(obj as THREE.Line).isLine) return;
    if (mesh.userData.floorShadow) return;
    if (mesh.userData.planarMirror) { mesh.visible = !transparent; return; }
    const mat = mesh.material as THREE.Material & { opacity?: number } | undefined;
    if (!mat || Array.isArray(mat) || mat.visible === false) return;
    if (transparent) {
      if (mesh.userData.ghostMaterial) return;
      const orig = mat;
      const shared = ghosts.get(orig) ?? { material: orig.clone() as THREE.Material & { opacity: number; transparent: boolean; depthWrite: boolean }, users: 0 };
      ghosts.set(orig, shared); shared.users++;
      const ghost = shared.material;
      ghost.transparent = true;
      ghost.opacity = Math.min(orig.opacity ?? 1, GHOST_OPACITY);
      ghost.depthWrite = false;
      mesh.userData.origMaterial = orig;
      mesh.userData.ghostMaterial = ghost;
      mesh.material = ghost;
    } else if (mesh.userData.origMaterial) {
      const shared = ghosts.get(mesh.userData.origMaterial as THREE.Material);
      mesh.material = mesh.userData.origMaterial;
      delete mesh.userData.origMaterial;
      delete mesh.userData.ghostMaterial;
      if (shared && !--shared.users) { ghosts.delete(mesh.material as THREE.Material); shared.material.dispose(); }
    }
  });
}

/**
 * Lets some of the furniture step back so that what is worked on is seen through it: it becomes see-through, and takes its
 * own materials again afterwards. `faded` says which of the pieces' `groups` step back; the worktops, plinths and other
 * parts that pieces share do so with any of them.
 */
export function syncFurnitureTransparency(groups: readonly THREE.Object3D[], faded: (piece: THREE.Object3D) => boolean, scene?: THREE.Scene) {
  const shared = scene?.getObjectByName('kitchen-runs');
  let any = false;
  for (const group of groups) { const transparent = faded(group); any ||= transparent; stepBack(group, transparent); }
  if (shared) stepBack(shared, any);
}
