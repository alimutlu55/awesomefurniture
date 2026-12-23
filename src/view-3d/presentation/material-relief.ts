import * as THREE from 'three';
import type { BoardDecorSKU } from '../../catalogue/domain/materials/decor-catalog';

/** Smooth periodic value noise on an N×N lattice: continuous and mipmap-friendly, with zero pixel static. */
export function smoothPeriodic(u: number, v: number, cellsX: number, cellsY: number, seed: number) {
  const gx = u * cellsX, gy = v * cellsY;
  const x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const hash = (ix: number, iy: number) => {
    const x = ((ix % cellsX) + cellsX) % cellsX, y = ((iy % cellsY) + cellsY) % cellsY;
    const h = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return h - Math.floor(h);
  };
  const a = hash(x0, y0) * (1 - sx) + hash(x0 + 1, y0) * sx;
  const b = hash(x0, y0 + 1) * (1 - sx) + hash(x0 + 1, y0 + 1) * sx;
  return a * (1 - sy) + b * sy;
}

/** Microgeometry only: manufacturer scans supply the albedo; these band-limited, mipmapped heightfields add
 * subtle tactile relief without sub-pixel aliasing or sparkle when viewed at distance or steep angles. */
export function applyMaterialRelief(material: THREE.MeshStandardMaterial, sku: BoardDecorSKU) {
  const kind = sku.pbr.relief;
  if (!kind) return;
  const size = 128, data = new Uint8Array(size * size * 4);
  const verticalGrain = sku.pbr.textureGrainAxis === 'v';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    const along = verticalGrain ? v : u, across = verticalGrain ? u : v;
    const height = kind === 'fluted' ? .5 + .48 * Math.cos(u * Math.PI * 2)
      : kind === 'weave' ? .5 + .22 * Math.sin(u * Math.PI * 4) * Math.cos(v * Math.PI * 4) + .06 * (smoothPeriodic(u, v, 8, 8, 3) - .5)
      : kind === 'leather' ? .32 + .36 * smoothPeriodic(u, v, 14, 14, 7) + .14 * smoothPeriodic(u, v, 28, 28, 19)
      : kind === 'brushed' ? .5 + .18 * Math.sin(across * Math.PI * 16) + .08 * Math.sin(across * Math.PI * 32 + 1.3)
      : .5 + .2 * (smoothPeriodic(along, across, 4, 24, 11) - .5) + .12 * (smoothPeriodic(along, across, 8, 32, 23) - .5);
    const i = (y * size + x) * 4, value = Math.max(0, Math.min(255, Math.round(height * 255)));
    data[i] = data[i + 1] = data[i + 2] = value; data[i + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  const [w, h] = sku.pbr.textureSizeCm ?? [231.1, 130];
  if (kind === 'fluted') texture.repeat.set(w / 2.2, 1);
  else if (kind === 'pores') texture.repeat.set(w / 42, h / 26);
  else if (kind === 'weave') texture.repeat.set(w / 5.5, h / 5.5);
  else if (kind === 'leather') texture.repeat.set(w / 24, h / 24);
  else texture.repeat.set(w / 36, h / 14);
  material.bumpMap = texture;
  material.bumpScale = kind === 'fluted' ? .14 : kind === 'pores' ? .004 : kind === 'brushed' ? .005 : .006;
  material.addEventListener('dispose', () => texture.dispose());
}
