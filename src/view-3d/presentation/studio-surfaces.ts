import * as THREE from 'three';
import { oakMaps, PLANK_TILE_CM } from './wood-textures';
import type { OakMaps } from './wood-textures';

/** Outlines of a plan seen from above as shapes, for what lies flat over it: a floor, a ceiling, the lid the sun sees. */
export const planShapes = (outlines: readonly (readonly { x: number; z: number }[])[]): THREE.Shape[] => outlines.map(points => {
  const shape = new THREE.Shape();
  points.forEach((p, k) => k ? shape.lineTo(p.x, -p.z) : shape.moveTo(p.x, -p.z));
  return shape;
});

/** Oak floor boards: the photographed Oak Wood Planks (wood-textures.ts), 1.2 m square, boards along x.
 * UVs in centimetres give the true size: every map (colour, normal, roughness) shares the same repeat and
 * offset so Three.js 0.187+ independent map UV transforms stay locked to the planks. Caller disposes the three. */
export const PLANK_TILE = Object.freeze({ long: PLANK_TILE_CM, wide: PLANK_TILE_CM });
export function syncMapTransform(maps: OakMaps, repeatX: number, repeatY: number, offsetX = 0, offsetY = 0): void {
  for (const texture of [maps.map, maps.normalMap, maps.roughnessMap]) {
    texture.repeat.set(repeatX, repeatY);
    texture.offset.set(offsetX, offsetY);
  }
}
export function planks(): OakMaps {
  const maps = oakMaps(document, 'planks');
  syncMapTransform(maps, 1 / PLANK_TILE.long, 1 / PLANK_TILE.wide);
  return maps;
}
export const disposeMaps = (maps: OakMaps) => { maps.map.dispose(); maps.roughnessMap.dispose(); maps.normalMap.dispose(); };

/** A soft shadow that fades from dark at u = 0 to nothing at u = 1, for where surfaces meet (a wall and the
 * floor, two walls): the cue that makes a room in a photograph look solid. */
export function contactShade() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 4;
  const g = canvas.getContext('2d')!, gradient = g.createLinearGradient(0, 0, 64, 0);
  gradient.addColorStop(0, 'rgba(48,38,26,.34)');
  gradient.addColorStop(.35, 'rgba(48,38,26,.12)');
  gradient.addColorStop(1, 'rgba(48,38,26,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 64, 4);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
