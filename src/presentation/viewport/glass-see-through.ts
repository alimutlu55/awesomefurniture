import type { MeshPhysicalMaterial } from 'three';

/**
 * Glass as the editor draws it: a pane lets `transmission` of the light behind it through, and is more solid where it
 * reflects a light or the room. three.js's own `transmission` draws the scene a second time every frame to show it
 * refracted behind the glass; the editor's panes are thin and flat, so they keep the look they were tuned with, at the
 * cost of one blended surface.
 */
export function applyGlassSeeThrough(material: MeshPhysicalMaterial, transmission: number) {
  const through = transmission.toFixed(4);
  material.transparent = true;
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      diffuseColor.a *= mix(saturate(1. - ${through} + luminance(totalSpecular)), 1., metalnessFactor);
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'glass-see-through-' + through;
}
