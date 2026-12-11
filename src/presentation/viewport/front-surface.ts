import * as THREE from 'three';
import type { Point2 } from './frame-geometry';
import { addMirror, isMirror } from './mirror-surface';

/** The metal of a front's aluminium frame: the colour its material carries (cabinet-materials.ts `frameColor`, from the
 * fittings' finish). Glass doors' frames and sliding leaves' frames are both made in it. */
export const frameMetal = (material: THREE.Material) => new THREE.MeshStandardMaterial({
  color: new THREE.Color((material.userData.frameColor as string | undefined) ?? '#242426').convertSRGBToLinear(), roughness: .4, metalness: .8 });

/**
 * An aluminium frame round a glazed or framed leaf: a ring `profile` wide (at most a fifth of the leaf) round its outline,
 * `depth` deep from z = 0. The one model of this frame: a glass door's frame and an aluminium-framed style both use it. Cm.
 */
export function aluminiumFrame(outline: readonly Point2[], profile: number, depth: number): THREE.ExtrudeGeometry {
  const points = outline.map(p => new THREE.Vector2(p.x, p.y));
  const bounds = new THREE.Box2().setFromPoints(points), size = bounds.getSize(new THREE.Vector2()), centre = bounds.getCenter(new THREE.Vector2());
  const border = Math.min(profile, size.x / 5, size.y / 5);
  const inner = points.map(p => new THREE.Vector2(centre.x + (p.x - centre.x) * (1 - 2 * border / size.x),
    centre.y + (p.y - centre.y) * (1 - 2 * border / size.y)));
  const ring = new THREE.Shape(points); ring.holes.push(new THREE.Path(inner.reverse()));
  return new THREE.ExtrudeGeometry(ring, { depth, bevelEnabled: false });
}

/** Actual panel outlines, including sloped tops, bound glazing and mirrors. A front's style (a Shaker frame, a moulded edge)
 * is its own geometry (front-style-geometry.ts), drawn from the style it is made in. */
export function decorateFront(outline: readonly Point2[], depth: number, z: number, material: THREE.Material, parent: THREE.Object3D) {
  const style = material.userData.glassStyle as string | undefined;
  if (!style) return;
  if (isMirror(material)) { addMirror(outline, depth, z, material, parent); return; }
  const frame = new THREE.Mesh(aluminiumFrame(outline, 2, 1.8), frameMetal(material));
  frame.position.z = z - .9;
  frame.castShadow = frame.receiveShadow = true; frame.userData.frontFrame = 'aluminum_20mm';
  parent.add(frame);
}
