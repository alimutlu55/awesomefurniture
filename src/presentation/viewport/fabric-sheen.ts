import { ShaderChunk, type Color, type MeshPhysicalMaterial } from 'three';

const HIGHLIGHT = 'reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;';
const SHEEN = `
	vec3 fabricHalf = normalize( directLight.direction + geometryViewDir );
	float fabricSin2 = max( 1.0 - pow2( saturate( dot( geometryNormal, fabricHalf ) ) ), 0.0078125 );
	float fabricNap = 1.0 / material.roughness;
	float fabricNV = dot( geometryNormal, geometryViewDir );
	float fabricNL = dot( geometryNormal, directLight.direction );
	reflectedLight.directSpecular += irradiance * fabricSheen * ( 2.0 + fabricNap ) * pow( fabricSin2, fabricNap * 0.5 ) / ( 2.0 * PI )
		* saturate( 1.0 / ( 4.0 * ( fabricNL + fabricNV - fabricNL * fabricNV ) ) );`;

function clothLighting() {
  const lighting = ShaderChunk.lights_physical_pars_fragment;
  if (!lighting.includes(HIGHLIGHT)) throw new Error('three.js no longer has the highlight a cloth replaces with its sheen (fabric-sheen.ts)');
  return lighting.replace(HIGHLIGHT, SHEEN);
}

/** A cloth's sheen: where a light falls straight on the cloth it comes back as a soft glow in the sheen colour, widest
 * at grazing angles, in place of the hard highlight a smooth surface gives. The garments' fabrics are tuned to this
 * (garment-types.ts). three.js's own sheen also returns the surroundings' light, which turns dark cloth pale, so it is
 * not used here. */
export function applyFabricSheen(material: MeshPhysicalMaterial, sheen: Color) {
  material.onBeforeCompile = shader => {
    shader.uniforms.fabricSheen = { value: sheen };
    shader.fragmentShader = 'uniform vec3 fabricSheen;\n' + shader.fragmentShader.replace('#include <lights_physical_pars_fragment>', clothLighting());
  };
  material.customProgramCacheKey = () => 'fabric-sheen';
}
