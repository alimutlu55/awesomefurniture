import type { Group, Material } from 'three';
import { laundryBasketBody } from '../../furniture/domain/fit/laundry-basket-body';
import type { Box } from '../../furniture/domain/fit/solid';
import { travelling } from './drawer-slide';
import type { BoxBuilder } from './frame-geometry';

/** A bought-in wire hamper, drawn from the body the fit proof checks (furniture/domain/fit/laundry-basket-body.ts): its cabinet
 * profiles stay behind while the cradle, the wire cage and the applied front travel together by the distance used in Make. */
export function laundryBasket(group: Group, box: BoxBuilder, steel: Material,
  cx: number, floor: number, width: number, height: number, depth: number, rearFace: number) {
  const body = laundryBasketBody({ x0: cx - width / 2, x1: cx + width / 2, floor, height, depth, rear: rearFace });
  const slide = travelling(group, body.travel);
  const draw = (b: Box, on: Group) => box(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2 - depth / 2, steel, on);
  for (const s of body.still) draw(s, group);
  for (const s of body.moving) if (s.name !== 'Basket') draw(s, slide);
  // Its wires, inside the room the cage takes: half a rim wire in from the cage's faces.
  const cage = body.moving.find(s => s.name === 'Basket')!, w = cage.x1 - cage.x0, length = cage.z1 - cage.z0, z = (cage.z0 + cage.z1 - depth) / 2;
  const bottom = cage.y0 + .33, top = cage.y1 - .33;
  const bar = (a: number, b: number, c: number, x: number, y: number, centre: number) => box(a, b, c, x, y, centre, steel, slide);
  for (const sign of [-1, 1]) {
    for (const y of [bottom, top]) {
      bar(.65, .65, length, cx + sign * (w / 2 - .325), y, z);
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
