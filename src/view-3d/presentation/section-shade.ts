import { Vector2, Vector4, type MeshBasicMaterial } from 'three';
import type { BoardRect } from '../../furniture/domain/geometry/shared-board-spans';

/** Reuse the rectangular back's existing shading pass. Distances are in
 * centimetres so shelf shadows keep their scale as the cabinet changes. */
export function shadeSection(material: MeshBasicMaterial, width: number, height: number, boards: BoardRect[]) {
  if (!boards.length) return;
  const cuts = boards.slice(0, 20).map(r => new Vector4(r.x0,r.y0,r.x1,r.y1));
  material.customProgramCacheKey = () => 'section-contact-' + cuts.length;
  material.onBeforeCompile = shader => {
    shader.uniforms.cuts = { value: cuts };
    shader.uniforms.sectionSize = { value: new Vector2(width,height) };
    shader.fragmentShader = `uniform vec4 cuts[${cuts.length}];
      uniform vec2 sectionSize;
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec2 p = vMapUv * sectionSize;
      float shade = 0.;
      for (int i = 0; i < ${cuts.length}; i++) {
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
