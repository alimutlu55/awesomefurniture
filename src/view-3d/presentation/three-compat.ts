import { ColorManagement, LinearSRGBColorSpace, MeshStandardMaterial, ShaderChunk, type Scene, type WebGLRenderTarget } from 'three';

/**
 * The editor's look was set on three.js r128 and is kept as it was on a current three.js. Six things changed in
 * three.js since then, and each is put back here, in one place, so the look changes only when someone retunes it on
 * purpose (and then this file shrinks):
 *
 * 1. Colours. three.js now converts every colour it is given from sRGB by itself. The editor converts its own colours
 *    where it means to (`convertSRGBToLinear`) and leaves the rest as tuned, so three.js's conversion stays off.
 * 2. Light strengths. A light's intensity is now read in physical units, 1/π of what r128 took it for: every light the
 *    editor makes multiplies its tuned strength by `LIGHT_UNITS`.
 * 3. How a lamp's light fades with distance. Lamps here are placed in centimetres and fade evenly to nothing at their
 *    reach; three.js's inverse-square fall-off would leave them dark at room scale. The r128 fall-off is kept.
 * 4. Pictures drawn off screen (a mirror's reflection, a product card, a Make picture). three.js now leaves tone mapping
 *    out of everything it draws off screen; these are finished pictures, so they are drawn `asOnScreen`.
 * 5. How strongly a material takes the scene's surrounding light. Each material here says so itself
 *    (`envMapIntensity`: a board little, chrome fully); three.js now takes one strength from the scene for all of
 *    them. Each material's own strength is handed to the scene as that material is drawn.
 * 6. How widely a surface gathers the surrounding light. r128 read it from a soft picture of the surroundings, so a floor
 *    under the bright ceiling panel took more of it than a wall did; three.js now averages over the whole half of the room
 *    a surface faces, which evens floors, walls and ceilings out. The softer picture is read as before (`GATHER`,
 *    measured against r128 on surfaces facing eight ways).
 *
 * Import this module wherever a renderer or a light is made: it must run before the first colour is created.
 */
ColorManagement.enabled = false;

MeshStandardMaterial.prototype.onBeforeRender = function (this: MeshStandardMaterial, _renderer, scene: Scene) {
  if (this.envMap === null) scene.environmentIntensity = this.envMapIntensity;
};

const WHOLE_HALF = 'envMapRotation * worldNormal, ENVMAP_MAX_LOD )', GATHER = 'envMapRotation * worldNormal, roughnessToMip( 0.7 ) )';
if (!ShaderChunk.envmap_physical_pars_fragment.includes(GATHER)) {
  if (!ShaderChunk.envmap_physical_pars_fragment.includes(WHOLE_HALF)) throw new Error('three.js no longer gathers surrounding light as this editor expects (three-compat.ts)');
  ShaderChunk.envmap_physical_pars_fragment = ShaderChunk.envmap_physical_pars_fragment.replace(WHOLE_HALF, GATHER);
}

/** What a light's tuned strength is multiplied by to give three.js its intensity. */
export const LIGHT_UNITS = Math.PI;

const FALL_OFF = /float getDistanceAttenuation\([^)]*\) \{[\s\S]*?\n\}/;
const TUNED_FALL_OFF = `float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	if ( cutoffDistance > 0.0 && decayExponent > 0.0 ) return pow( saturate( - lightDistance / cutoffDistance + 1.0 ), decayExponent );
	return 1.0;
}`;
if (!ShaderChunk.lights_pars_begin.includes(TUNED_FALL_OFF)) {
  if (!FALL_OFF.test(ShaderChunk.lights_pars_begin)) throw new Error('three.js no longer has the light fall-off this editor replaces (three-compat.ts)');
  ShaderChunk.lights_pars_begin = ShaderChunk.lights_pars_begin.replace(FALL_OFF, TUNED_FALL_OFF);
}

/** Has three.js draw into `target` as it draws onto the screen: each material tone mapped where it asks to be, the
 * colours left linear. three.js does this only for a headset's target, which is the mark set here. */
export function asOnScreen<T extends WebGLRenderTarget>(target: T): T {
  (target as T & { isXRRenderTarget?: boolean }).isXRRenderTarget = true;
  target.texture.colorSpace = LinearSRGBColorSpace;
  return target;
}
