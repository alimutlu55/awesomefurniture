import * as THREE from 'three';
import { smoothPeriodic } from './material-relief';

/**
 * Birch plywood as the app draws it, with no maker's picture: a pale face with a fine straight grain, and on every raw
 * edge the board's own layers. A layer whose grain runs along the edge is as pale as the face; the one between them, seen
 * from its end, is darker, with a thin glue line where two meet. From far away the layers blend into one tone.
 */

/** The attribute a board's geometry carries for its layers: 0 on a face, 1 + how many layers in on an edge. */
const PLY = 'ply';
/** How dark a cross layer and a glue line are, against the face. */
const CROSS_LAYER = .8, GLUE_LINE = .62;

/** Gives a board's geometry its layers: every triangle on an edge counts through the board's thickness, `plies` in all. */
export function plyLayers(geometry: THREE.BufferGeometry, plies: number) {
  geometry.computeBoundingBox();
  const { min } = geometry.boundingBox!, size = geometry.boundingBox!.getSize(new THREE.Vector3());
  const at = geometry.attributes.position as THREE.BufferAttribute, normal = geometry.attributes.normal as THREE.BufferAttribute;
  const thin = [0, 1, 2].reduce((best, a) => size.getComponent(a) < size.getComponent(best) ? a : best, 0), ply = new Float32Array(at.count);
  // A triangle is on a face or on an edge as a whole (an eased edge's own corners point both ways).
  const each = geometry.index ? 1 : 3;
  for (let i = 0; i < at.count; i += each) {
    const facing = [0, 0, 0];
    for (let k = i; k < i + each; k++) for (const a of [0, 1, 2]) facing[a]! += Math.abs(normal.getComponent(k, a));
    if (facing[thin]! >= Math.max(...facing) - 1e-6) continue;
    for (let k = i; k < i + each; k++) ply[k] = 1 + (at.getComponent(k, thin) - min.getComponent(thin)) / size.getComponent(thin) * plies;
  }
  geometry.setAttribute(PLY, new THREE.BufferAttribute(ply, 1));
}

const FIGURE = { width: 512, height: 256 } as const;
const figures = new Map<string, Uint8Array>();
/** The face's grain, straight along the picture's width, repeating with no seam; drawn once for each colour. */
function figure(hex: string): Uint8Array {
  const drawn = figures.get(hex);
  if (drawn) return drawn;
  const { width, height } = FIGURE, data = new Uint8Array(width * height * 4);
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const u = x / width, v = y / height;
    const streaks = .055 * (smoothPeriodic(u, v, 2, 42, 5) - .5) + .035 * (smoothPeriodic(u, v, 4, 110, 17) - .5) + .05 * (smoothPeriodic(u, v, 2, 5, 29) - .5);
    // Birch's short brown flecks, few and small.
    const fleck = Math.max(0, smoothPeriodic(u, v, 22, 90, 41) - .93) * 1.6;
    const tone = 1 + streaks - fleck, i = (y * width + x) * 4;
    rgb.forEach((c, k) => { data[i + k] = Math.max(0, Math.min(255, Math.round(c * tone - (k === 2 ? fleck * 40 : 0)))); });
    data[i + 3] = 255;
  }
  figures.set(hex, data);
  return data;
}

type Shader = Pick<Parameters<THREE.Material['onBeforeCompile']>[0], 'vertexShader' | 'fragmentShader'>;
/** Adds the layers to a board's shader; a surface without the attribute reads 0 and shows its face alone. */
export function plyShader(shader: Shader) {
  shader.vertexShader = `attribute float ${PLY};\nvarying float vPly;\n` + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n  vPly = ${PLY};`);
  shader.fragmentShader = 'varying float vPly;\n' + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  if (vPly > 0.5) {
    float plyAt = max(vPly - 1.0, 0.0), plyWithin = fract(plyAt), plyWide = fwidth(vPly);
    float plyTone = mix(1.0, ${CROSS_LAYER.toFixed(2)}, mod(floor(plyAt), 2.0));
    plyTone = mix(${GLUE_LINE.toFixed(2)}, plyTone, smoothstep(0.02, 0.1 + plyWide * 0.5, min(plyWithin, 1.0 - plyWithin)));
    diffuseColor.rgb *= mix(plyTone, ${((1 + CROSS_LAYER) / 2).toFixed(2)}, clamp(plyWide * 1.6 - 0.4, 0.0, 1.0));
  }`);
}

/** Makes `material` clear-lacquered birch plywood of the colour `hex`: its grain, and its layers on the edges. */
export function applyPlywoodLook(material: THREE.MeshStandardMaterial, hex: string) {
  const map = new THREE.DataTexture(figure(hex), FIGURE.width, FIGURE.height, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 8;
  map.needsUpdate = true;
  material.map = map;
  material.color.set('#ffffff');
  material.userData.referenceColor = new THREE.Color('#ffffff');
  material.addEventListener('dispose', () => map.dispose());
  const own = material.onBeforeCompile, ownKey = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => { own.call(material, shader, renderer); plyShader(shader); };
  material.customProgramCacheKey = () => ownKey.call(material) + '|plywood';
}
