import type { FrontStyleDef } from '../../catalogue/domain/wardrobe/front-style-items';
import * as THREE from 'three';
import { inset, shape } from './front-parts-3d';

export function mountingDepth(style: FrontStyleDef | undefined) {
  const n = style?.numbers;
  return Number(n?.recessMm ?? n?.grooveDepthMm ?? n?.slatDepthMm ?? 0) / 10;
}

/** The room's contact shadows intentionally ignore features below 15 mm. Give the tiny returns of a
 * machined face their own ambient occlusion, in the same mesh and UV space as the board. Zero on a
 * plain mesh sharing the material (the WebGL default for an unbound scalar attribute). */
export function shadeFrontPart(geometry: THREE.BufferGeometry, t: number) {
  const pos = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
  const shade = new Float32Array(pos.count);
  const joint = geometry.userData.joint as readonly THREE.Vector2[] | undefined;
  for (let i = 0; i < pos.count; ++i) {
    const depth = t / 2 - pos.getZ(i);
    if (depth < .001 || depth >= t - .001 || normal.getZ(i) < -.01) continue;
    // A broad recessed field sees most of the sky. Thin cuts and the bottom of a channel see less.
    const contact = joint?.some(v => Math.abs(v.x - pos.getX(i)) < .001 && Math.abs(v.y - pos.getY(i)) < .001);
    const strength = contact ? .68 : geometry.userData.channel ? .5 : normal.getZ(i) > .999 ? .18 : .52;
    shade[i] = Math.min(1, depth / .48) * strength;
  }
  geometry.setAttribute('frontCavity', new THREE.BufferAttribute(shade, 1));
}

export function frontRelief(material: THREE.Material) {
  if (material.userData.frontRelief) return;
  material.userData.frontRelief = true;
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    shader.vertexShader = 'attribute float frontCavity; varying float vCavity;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vCavity = frontCavity;');
    shader.fragmentShader = 'varying float vCavity;\n' + shader.fragmentShader
      .replace('#include <opaque_fragment>', 'outgoingLight *= 1.0 - vCavity;\n #include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => key.call(material) + '|front-relief';
  material.needsUpdate = true;
}

/** Replace the top of a recessed panel with two coplanar faces. A narrow strip along the frame
 * lets the light fall off to the joint instead of shading the entire field like a different paint. */
export function recessedField(base: THREE.BufferGeometry, hole: readonly THREE.Vector2[], recess: number, t: number) {
  const inside = inset(hole, recess * 2.2, recess * 2.2);
  if (inside.length < 3) return [base];
  const strip = shape(hole);
  strip.holes.push(new THREE.Path(inside.slice().reverse()));
  const cap = (s: THREE.Shape) => new THREE.ShapeGeometry(s).toNonIndexed().translate(0, 0, t / 2 - recess);
  const border = cap(strip), centre = cap(shape(inside));
  border.userData.joint = hole;
  // ExtrudeGeometry's front cap is the only set of triangles with an outward normal along +Z.
  const normal = base.getAttribute('normal'), keep: number[] = [];
  for (let i = 0; i < normal.count; i++) if (normal.getZ(i) < .999) keep.push(i);
  base.setIndex(keep);
  return [base, border, centre];
}
