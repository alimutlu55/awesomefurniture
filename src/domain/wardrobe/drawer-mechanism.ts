import { mountingOf, type RunnerGeometry } from '../hardware/runner-geometry';
import { DEFAULT_BOARD_MM } from '../make/board-stock';
import { BOX_HEIGHT, drawerTravel, runnerFor, runnerSideGap } from './drawer-runners';

/**
 * How a drawer is put together and how it moves, for the 3D view: the same construction Make cuts (drawer-box.ts) on the
 * piece's runner (piece-runner.ts). Only the drawer itself travels: its front, its handle, its open box (two sides,
 * a back and a bottom in their groove) and the drawer member of each runner. The boards over and under it, a drawer
 * stack's own side and the cabinet member of each runner, screwed to the upright, stay where they are.
 *
 * Centimetres, cabinet-centred: x across, y up from the floor, z towards the viewer (0 at the cabinet's middle).
 */

/** An axis-aligned part by its centre and size. */
export interface DrawerPart { readonly name: string; readonly x: number; readonly y: number; readonly z: number; readonly w: number; readonly h: number; readonly d: number }

export interface DrawerMechanism {
  /** The box behind the front, open at the top: the sides, the back and the bottom. */
  readonly box: readonly DrawerPart[];
  /** Runner members: `cabinet` stays on the upright, `drawer` travels with the box. */
  readonly runners: readonly (DrawerPart & { readonly role: 'cabinet' | 'drawer' })[];
  /** The runner's nominal length. */
  readonly length: number;
  /** How far the drawer comes out when the piece is shown open. */
  readonly travel: number;
}

/** The bottom: 6 mm, in a groove 8 mm into the box boards (drawer-box.ts), as high up them as the runner needs. */
const GROOVE_DEPTH = .8, BOTTOM = .6;

/**
 * The drawer on `runner` behind a front: `x0`..`x1` between the faces the runners are screwed to, the board under it at `floor`
 * and the one over it at `ceiling`, its front's top edge at `frontY1` with its inner face at `frontBack`, and the
 * carcass's rear face (the back board's front) at `rear`. A wardrobe drawer's own front is its box front; an `applied`
 * front (over the carcass: a kitchen drawer's, an overlay one) has a box front of its own behind it, ending at `frontBack`.
 */
export function drawerMechanism(runner: RunnerGeometry, { x0, x1, floor, ceiling, frontY1, frontBack, rear, applied = false, thickness = DEFAULT_BOARD_MM / 10 }: {
  x0: number; x1: number; floor: number; ceiling: number; frontY1: number; frontBack: number; rear: number; applied?: boolean; thickness?: number;
}): DrawerMechanism {
  const T = thickness, { lengthMm, boxMm } = runnerFor(runner, frontBack, rear), length = lengthMm / 10;
  const clear = runnerSideGap(runner, T), under = runner.underMm / 10;
  const bx0 = x0 + clear, bx1 = Math.max(bx0 + 4 * T, x1 - clear), bw = bx1 - bx0, cx = (bx0 + bx1) / 2;
  // On its runners clear of the board under it, as tall as the front and the board over it allow.
  const ys = floor + under, tall = Math.max(Math.min(BOX_HEIGHT.least, frontY1 - ys), Math.min(BOX_HEIGHT.most, frontY1 - BOX_HEIGHT.underFront - ys, ceiling - ys - runner.overMm / 10));
  const zb = frontBack - boxMm / 10, yc = ys + tall / 2, sideD = length - T - (applied ? T : 0);
  const box: DrawerPart[] = [
    ...applied ? [{ name: 'Box front', x: cx, y: yc, z: frontBack - T / 2, w: bw, h: tall, d: T }] : [],
    { name: 'Box side', x: bx0 + T / 2, y: yc, z: zb + T + sideD / 2, w: T, h: tall, d: sideD },
    { name: 'Box side', x: bx1 - T / 2, y: yc, z: zb + T + sideD / 2, w: T, h: tall, d: sideD },
    { name: 'Box back', x: cx, y: yc, z: zb + T / 2, w: bw, h: tall, d: T },
    { name: 'Box bottom', x: cx, y: ys + runner.bottomUpMm / 10 + BOTTOM / 2, z: zb + T + sideD / 2, w: bw - 2 * (T - GROOVE_DEPTH), h: BOTTOM, d: sideD },
  ];
  // Each runner by its rails (runner-geometry.ts): the cabinet member in the clearance against the upright, the drawer member
  // under the box side it carries, both from the front back.
  const rails = mountingOf(runner).rails(runner);
  const runners = [-1, 1].flatMap(side => rails.map(m => {
    const h = (m.heightMm ?? 20) / 10, d = length * (m.lengthRatio ?? 1), w = clear * .8;
    const role = m.role === 'drawer' ? 'drawer' as const : 'cabinet' as const;
    const edge = side < 0 ? bx0 : bx1, x = role === 'cabinet' ? edge + side * clear / 2 : edge - side * ((m.xOffsetMm ?? 0) / 10 + w / 2 - clear / 2);
    const y = role === 'cabinet' ? ys - under + h / 2 : ys - h / 2 + .1;
    return { name: 'Runner', role, x, y, z: frontBack - .3 - d / 2, w, h, d };
  }));
  return { box, runners, length, travel: drawerTravel(runner, length) };
}
