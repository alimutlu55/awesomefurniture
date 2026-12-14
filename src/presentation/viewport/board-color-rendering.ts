import type { MeshStandardMaterial } from 'three';
import type { BoardLight } from './scene-lighting';

/** Catalog boards are color references: retain PBR shadows and texture detail without the room's
 * photographic exposure, warm white balance or filmic shoulder replacing the selected swatch tone.
 *
 * Under the editor's own daylight (`tint` 0) a board shows its decor's measured colour, shaded by how much light reaches
 * it. Under other light (`tint` up to 1) the light's own colour reaches it too: a 2700 K lamp warms white and turns grey
 * greige, as it does in a room; `exposure` is the eye adapting to a dimmer or brighter room. The light (`board`) is the
 * viewport's (scene-lighting.ts), shared by every board of one editor. */
export function applyBoardColorRendering(material: MeshStandardMaterial, board: BoardLight = { tint: { value: 0 }, exposure: { value: 1 } }, solid = false) {
  material.userData.solidFinish = solid;
  material.toneMapped = false;
  material.envMapIntensity = .15;
  material.onBeforeCompile = shader => {
    shader.uniforms.boardTint = board.tint;
    shader.uniforms.boardExposure = board.exposure;
    shader.fragmentShader = 'uniform float boardTint;\nuniform float boardExposure;\n' + shader.fragmentShader.replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', `
      vec3 boardDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
      vec3 boardIllumination = boardExposure * boardDiffuse / max(diffuseColor.rgb, vec3(0.0001));
      float boardLuma = dot(boardIllumination, vec3(0.2126, 0.7152, 0.0722));
      // Roll bright solid finishes towards white gradually. Hard clipping erases
      // the small difference in irradiance between adjacent planes.
      float boardShade = ${solid ? 'min(boardLuma,.62) + .38 * max(0.,boardLuma-.62) / (.38 + max(0.,boardLuma-.62))' : 'clamp(boardLuma, 0.0, 1.0)'};
      vec3 boardHue = mix(vec3(1.0), boardIllumination / max(boardLuma, 0.0001), boardTint);
      vec3 boardSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
      // Dark matte finishes still reflect the soft light along eased edges.
      vec3 highlightLimit = diffuseColor.rgb * .025 ${solid ? '+ vec3(.012)' : ''};
      outgoingLight = min(diffuseColor.rgb * boardShade * boardHue, vec3(1.0)) + min(boardSpecular, highlightLimit);
      gl_FragColor = vec4(outgoingLight, diffuseColor.a);
    `);
  };
  material.customProgramCacheKey = () => solid ? 'catalog-solid-color-v3' : 'catalog-board-color-v2';
}
