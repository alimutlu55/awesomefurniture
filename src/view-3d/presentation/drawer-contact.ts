import { Float32BufferAttribute, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import type { DrawerPart } from '../../furniture/domain/wardrobe/drawer-mechanism';

const shaded = new WeakSet<MeshStandardMaterial>();

/** Distances to the inside joints, in cm in the moving box's own frame.
 * The open top has no blocker. A rim or an outside face receives no shade.
 * Attributes allow multiple drawers to share their original finish and shader. */
export function drawerContact(object: Object3D, part: DrawerPart, bottom: DrawerPart, side: DrawerPart) {
  if (!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial) || !object.material.userData.board) return;
  const { geometry, material } = object;
  const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
  const data = new Float32Array(position.count * 4);
  const halfWidth = Math.abs(side.x - bottom.x) - side.w/2;
  const base = bottom.y + bottom.h/2;
  for (let i=0; i<position.count; i++) {
    const x = position.getX(i) + part.x - bottom.x, z = position.getZ(i) + part.z - bottom.z;
    const y = position.getY(i) + part.y - base;
    const nx = normal.getX(i), ny = normal.getY(i), nz = normal.getZ(i);
    const floor = part === bottom, lateral = part.name === 'Box side';
    // Store two opposing distances and, on vertical faces, the height above the bottom.
    const u = lateral ? z : x, half = lateral ? bottom.d/2 : halfWidth;
    const inward = floor ? ny : lateral ? -Math.sign(part.x-bottom.x)*nx : -Math.sign(part.z-bottom.z)*nz;
    data.set([half-u, half+u, floor ? bottom.d/2-z : y, floor ? bottom.d/2+z : 100], i*4);
    if (inward < .5) data.fill(100,i*4,i*4+4);
  }
  geometry.setAttribute('drawerJoints', new Float32BufferAttribute(data,4));
  if (shaded.has(material)) return;
  shaded.add(material);
  const prior = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '|drawer-joints';
  material.onBeforeCompile = (shader, renderer) => {
    prior.call(material,shader,renderer);
    const varying = 'varying vec4 vDrawerJoints;\n';
    shader.vertexShader = varying + 'attribute vec4 drawerJoints;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n vDrawerJoints = drawerJoints;');
    shader.fragmentShader = varying + shader.fragmentShader.replace('#include <tonemapping_fragment>', `
      // An unbound attribute on other parts sharing this finish defaults to (0,0,0,1).
      if (vDrawerJoints.x + vDrawerJoints.y > 0.) {
        vec4 gap = max(vec4(0.), vDrawerJoints);
        vec4 falloff = .34 * exp(-gap * .95) + .24 * exp(-gap * .135);
        float occlusion = min(.72, dot(falloff, vec4(1.)));
        gl_FragColor.rgb *= 1. - occlusion;
      }
      #include <tonemapping_fragment>`);
  };
}
