import * as THREE from 'three';
import { wasteBinsBody } from '../../furniture/domain/fit/waste-bins-body';
import type { Box } from '../../furniture/domain/fit/solid';
import type { SetSizeGeometry } from '../../catalogue/domain/hardware/hardware-types';
import { travelling } from './drawer-slide';
import type { BoxBuilder } from './frame-geometry';

/** The bins alternate between a dark and a light grey, so which is for what is seen when they are out. */
const GREYS = ['#33383d', '#a4aaaf'] as const;
/** A bin's rim: how high it is and how far its wall stands in under it; the walls' lean, and the cut of its corners. */
const RIM = 1.2, WALL = .5, LEAN = .06, CORNER = 1.6;

/** One open bin inside the room `b` it takes: walls that lean in towards its floor, corners cut, a rim round its top. */
function binGeometry(b: Box): THREE.BufferGeometry {
  const w = b.x1 - b.x0, d = b.z1 - b.z0, lean = LEAN * Math.min(w, d);
  /** The bin's outline `inset` from its room at the height `y`, corner by corner. */
  const ring = (inset: number, y: number) => {
    const x = w / 2 - inset, z = d / 2 - inset, c = CORNER;
    return ([[x - c, z], [x, z - c], [x, -z + c], [x - c, -z], [-x + c, -z], [-x, -z + c], [-x, z - c], [-x + c, z]] as const).map(([px, pz]) => new THREE.Vector3(px, y, pz));
  };
  // From the middle of its underside, up the outside, over the rim, and down the inside to its floor.
  const rings = [ring(WALL + lean, b.y0), ring(WALL, b.y1 - RIM), ring(0, b.y1 - RIM), ring(0, b.y1), ring(2 * WALL, b.y1), ring(2 * WALL + lean, b.y0 + WALL)];
  const points: THREE.Vector3[] = [], first = rings[0]!, last = rings[rings.length - 1]!;
  rings.slice(1).forEach((upper, n) => upper.forEach((_, i) => {
    const lower = rings[n]!, next = (i + 1) % upper.length;
    points.push(lower[i]!, lower[next]!, upper[next]!, lower[i]!, upper[next]!, upper[i]!);
  }));
  for (let i = 1; i < first.length - 1; i++) points.push(first[0]!, first[i + 1]!, first[i]!, last[0]!, last[i]!, last[i + 1]!);
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Waste bins on their steel frame, drawn from the body the fit proof checks (furniture/domain/fit/waste-bins-body.ts): the runners
 * and the lid over the bins stay on the carcass, the frame and its bins travel with the front. Returns the travelling
 * group (DRAWER_SLIDE) the front and its pull go on.
 */
export function wasteBins3d(parent: THREE.Group, box: BoxBuilder, set: SetSizeGeometry, at: { readonly cx: number; readonly sw: number; readonly floor: number; readonly d: number },
  materials: { readonly steel: THREE.Material; readonly plastic: (colour: string) => THREE.Material }): THREE.Group {
  const { cx, sw, floor, d } = at, body = wasteBinsBody(set, { x0: cx - sw / 2, x1: cx + sw / 2, floor, depth: d });
  const slide = travelling(parent, body.travel), greys = GREYS.map(materials.plastic);
  const draw = (b: Box, on: THREE.Group, material = materials.steel) => box(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2 - d / 2, material, on);
  for (const s of body.still) draw(s, parent);
  let grey = greys[0]!, n = 0;
  for (const s of body.moving) {
    if (s.name === 'Bin') {
      const bin = new THREE.Mesh(binGeometry(s), grey = greys[n++ % greys.length]!);
      bin.position.set((s.x0 + s.x1) / 2, 0, (s.z0 + s.z1) / 2 - d / 2);
      bin.castShadow = bin.receiveShadow = true;
      slide.add(bin);
    } else draw(s, slide, s.name === 'Bin lid' ? grey : materials.steel);
  }
  return slide;
}
