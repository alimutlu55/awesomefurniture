import type { Group, Material } from 'three';
import { drawerTravel } from '../../domain/wardrobe/drawer-mechanism';
import { drawerExtension, RUNNER_CLEARANCE } from '../../domain/wardrobe/drawer-runners';
import { travelling } from './drawer-slide';
import type { BoxBuilder } from './frame-geometry';

/** A bought-in wire hamper. The cabinet profiles stay behind while the cradle,
 * wire cage and applied front travel together by the distance used in Make. */
export function laundryBasket(group: Group, box: BoxBuilder, steel: Material,
  cx: number, floor: number, width: number, height: number, depth: number, rearFace: number) {
  const length = drawerExtension(depth, rearFace);
  const slide = travelling(group, drawerTravel(length));
  const front = depth / 2, z = front - length / 2;
  const w = width - 2 * RUNNER_CLEARANCE, bottom = floor + 3, top = floor + height - 2;
  const bar = (a: number, b: number, c: number, x: number, y: number, centre: number) =>
    box(a, b, c, x, y, centre, steel, slide);
  for (const sign of [-1, 1]) {
    const edge = cx + sign * w / 2;
    box(RUNNER_CLEARANCE, 2.6, length, edge + sign * RUNNER_CLEARANCE / 2, floor + 1.6, z, steel, group);
    bar(1.6, 2.6, length, edge - sign * .8, floor + 1.7, z);
    bar(2, top - bottom, .6, edge - sign, (top + bottom) / 2, front - .3);
    for (const y of [bottom, top]) {
      bar(.65, .65, length, edge - sign * .325, y, z);
      bar(w, .65, .65, cx, y, z + sign * (length - .65) / 2);
    }
  }
  // U-shaped wires run across the base and up the two opposite sides.
  const across = Math.ceil(w / 4), along = Math.ceil(length / 4);
  for (let i = 0; i < across; i++) {
    const x = cx + w * ((i + .5) / across - .5);
    bar(.32, .32, length, x, bottom + .28, z);
    for (const sign of [-1, 1]) bar(.32, top - bottom, .32, x, (top + bottom) / 2, z + sign * (length - .65) / 2);
  }
  for (let i = 0; i < along; i++) {
    const at = z + length * ((i + .5) / along - .5);
    bar(w, .32, .32, cx, bottom, at);
    for (const sign of [-1, 1]) bar(.32, top - bottom, .32, cx + sign * (w - .65) / 2, (top + bottom) / 2, at);
  }
  return slide;
}
