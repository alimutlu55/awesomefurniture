import * as THREE from 'three';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';
import type { EditorScene } from '../../../editing/application/projects/editor-scene';
import { roomSkirtingTakenOff } from '../../../layout/domain/pieces/piece-skirting';
import { createStudioRenderer } from '../../../view-3d/presentation/studio-renderer';

/** What of the editor a photograph of its design needs. */
export interface DesignPhotoPorts {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; document: Document;
  groups: readonly THREE.Object3D[]; ground: THREE.Object3D;
  settling: readonly { group: THREE.Object3D }[];
  design: EditorScene;
}

/** Copy only physical geometry. Materials/textures are borrowed and never disposed or modified. */
export function photoGeometry(source: THREE.Object3D, settling?: ReadonlySet<THREE.Object3D>): THREE.Object3D {
  // Editor metadata can contain DOM nodes and references to other meshes. It is not part of a photograph.
  const metadata = source.userData;
  let clone: THREE.Object3D;
  try { source.userData = {}; clone = source.clone(false); }
  finally { source.userData = metadata; }
  if (source instanceof THREE.Mesh) {
    const material = metadata.origMaterial ?? source.material;
    (clone as THREE.Mesh).material = material;
    const materials: THREE.Material[] = Array.isArray(material) ? material : [material];
    // Selection glows, hit targets and handles use unlit, untextured overlay materials.
    if (materials.every(m => m.opacity === 0 || !m.depthTest
      || (m instanceof THREE.MeshBasicMaterial && m.transparent && !m.map))) clone.visible = false;
  }
  if (source instanceof THREE.Line || source instanceof THREE.Sprite) clone.visible = false;
  if (typeof metadata.t === 'number' && metadata.state) clone.rotation.y = 0; // Close doors, independent of their animation.
  if (settling?.has(source)) clone.position.set(0, 0, 0); // Fitting move animations offset the resolved geometry temporarily.
  // A mirror is drawn for the camera that looks into it: its copy would show what the editor saw last. The glass under it stays.
  for (const child of source.children) if (!child.userData.planarMirror) clone.add(photoGeometry(child, settling));
  return clone;
}

/** A scene of its own with the design as it is built, doors closed and everything in its place, and its room round it:
 * what is photographed is never the live scene. */
export function createDesignPhoto({ studioCtx, scene, groups, ground, settling, design }: DesignPhotoPorts & { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createDesignPhoto');
  const photo = new THREE.Scene(), subject = new THREE.Group(), settled = new Set(settling.map(entry => entry.group));
  photo.add(subject);
  for (const group of groups) {
    const clone = photoGeometry(group, settled);
    clone.visible = true; // Include furniture hidden by selection occlusion.
    subject.add(clone);
  }
  const kitchen = scene.getObjectByName('kitchen-runs');
  if (kitchen) subject.add(photoGeometry(kitchen));
  if (ground.visible) photo.add(photoGeometry(ground));
  const studio = createStudioRenderer(studioCtx, photo);
  return {
    photo, subject,
    /** Builds the room; apart from the rest, so that `dispose` can follow whatever goes wrong here. */
    furnish() {
      studio.sync(design.studio, design.wardrobes.map(w => ({ x: w.x, z: w.z, angle: w.angle, w: w.state.w, d: w.state.d })),
        roomSkirtingTakenOff(studioCtx, design.studio, design.wardrobes));
    },
    /** Resolves the room's cutaways for a camera, with no selection or animation, and leaves out drawn lines. */
    frame(shot: THREE.Camera) {
      studio.frame(shot, 100);
      photo.traverse(object => { if (object instanceof THREE.Line && !object.userData.referenceEdge) object.visible = false; });
    },
    dispose() { studio.dispose(); photo.clear(); },
  };
}
