import { Vector2, Vector4, type MeshBasicMaterial } from 'three';
import type { BoardRect } from '../../furniture/domain/geometry/shared-board-spans';

/** Boards that shade a back, at the most. Every program has room for all of them and is told how many there are, so a section with
 * another number of boards is drawn by the one there is (as in product-contact.ts). */
const MOST_CUTS = 20;

/** Reuse the rectangular back's existing shading pass. Distances are in
 * centimetres so shelf shadows keep their scale as the cabinet changes. */
export function shadeSection(material: MeshBasicMaterial, width: number, height: number, boards: BoardRect[]) {
  if (!boards.length) return;
  const count = Math.min(boards.length, MOST_CUTS);
  const cuts = Array.from({ length: MOST_CUTS }, (_, i) => { const r = boards[i]; return r ? new Vector4(r.x0,r.y0,r.x1,r.y1) : new Vector4(); });
  material.customProgramCacheKey = () => 'section-contact';
  material.onBeforeCompile = shader => {
    shader.uniforms.cutCount = { value: count };
    shader.uniforms.cuts = { value: cuts };
    shader.uniforms.sectionSize = { value: new Vector2(width,height) };
    shader.fragmentShader = `uniform int cutCount;
      uniform vec4 cuts[${MOST_CUTS}];
      uniform vec2 sectionSize;
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec2 p = vMapUv * sectionSize;
      float shade = 0.;
      for (int i = 0; i < cutCount; i++) {
        vec4 cut = cuts[i];
        vec2 d = clamp(p, cut.xy, cut.zw) - p;
        d.y *= d.y > 0. ? .48 : 1.6;
        float dist = length(d);
        shade = max(shade, .24 * exp(-dist * .16) + .16 * exp(-dist));
      }
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.024,.012,.006), shade / max(.001, shade + diffuseColor.a));
      diffuseColor.a += (1. - diffuseColor.a) * shade;
    `);
  };
}
