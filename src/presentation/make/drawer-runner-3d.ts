import * as THREE from 'three';
import type { MakePiece } from '../../domain/make/make-parts';
import type { Fitting } from '../../domain/make/make-joints';
import { mountingOf, type RunnerGeometry, type RunnerMountingKey } from '../../domain/hardware/runner-geometry';
import { BOTTOM_THICKNESS } from '../../domain/make/drawer-bottom';
import { runnerSideGap } from '../../domain/wardrobe/drawer-runners';

/**
 * A runner pair as Make shows it, drawn from the numbers of the runner the piece's drawers run on (piece-runner.ts): on each
 * side the rails that stay on the upright, and the ones that travel with the box, with what holds it. One model for each way
 * a runner carries a drawer (runner-geometry.ts). The cabinet's rails belong to the uprights, the drawer's to the box sides,
 * so they move with the drawer.
 */

/** A straight piece of a rail, centimetres: in from the face the runner is screwed to, up from the board under the drawer,
 * and forward from the rear face of the box's back. */
interface Bar { readonly across: readonly [number, number]; readonly up: readonly [number, number]; readonly along: readonly [number, number] }
/** One side of the box: its wall, how far in from the upright it stands, and its length and the runner's. */
interface BoxSide { readonly wall: number; readonly gap: number; readonly box: number; readonly length: number; readonly front: number }
type RunnerModel<K extends RunnerMountingKey> = (runner: RunnerGeometry<K>, side: BoxSide) => { readonly cabinet: readonly Bar[]; readonly drawer: readonly Bar[] };

const around = (at: number, half: number): [number, number] => [at - half, at + half];

const MODELS: { readonly [K in RunnerMountingKey]: RunnerModel<K> } = {
  /** An L on the upright, its web screwed on and its foot under the box side; on it the drawer's rail, with the rear hook
   * standing up into the hole in the back's lower edge and the front pin on a tab under the bottom, up through its hole. */
  'under-sides'(runner, { wall, gap, box, length, front }) {
    const [cabinet, drawer] = mountingOf(runner).rails(runner, wall * 10), web = cabinet!.upMm[1] / 10, under = runner.underMm / 10, rail = (drawer!.upMm[1] - drawer!.upMm[0]) / 10;
    const all: [number, number] = [box - length, box], mid = box - length / 2, cx = gap + wall / 2, { hook, pin } = runner.hold;
    const pinX = gap + wall + pin.insideMm / 10, pinZ = front - pin.behindMm / 10, top = under - rail * .1;
    return {
      cabinet: [
        { across: [0, .12], up: [0, web], along: all },
        { across: [0, gap + wall], up: [under - rail - .16, under - rail], along: all },
        // The front bracket, over the two screws.
        { across: [.06, .18], up: around(web / 2, web * .45), along: around(box - 2.6, 2.25) },
      ],
      drawer: [
        { across: [gap, gap + wall], up: [under - rail * .9, top], along: around(mid, length * drawer!.lengthRatio / 2) },
        { across: around(cx, .25), up: [top, under + hook.depthMm / 10 - .1], along: around(hook.inMm / 10, .25) },
        { across: [cx - .25, pinX + .25], up: around(under - rail / 2, .1), along: around(pinZ, .6) },
        { across: around(pinX, .3), up: [top, under + runner.bottomUpMm / 10 + BOTTOM_THICKNESS + .2], along: around(pinZ, .3) },
      ],
    };
  },
};

const near = (b: { x0: number; x1: number }, x: number) => Math.min(Math.abs(b.x0 - x), Math.abs(b.x1 - x));

export function drawerRunnerMeshes(runner: RunnerGeometry, piece: MakePiece, fitting: Fitting, geometry: THREE.BufferGeometry, metal: THREE.Material) {
  if (!fitting.runner) return [];
  // Its box ends in front of the runner's own rear end where the runner's length says so.
  const { lengthMm, boxMm } = runner.lengths.find(l => l.lengthMm === Number(fitting.size)) ?? runner.lengths[0]!, length = lengthMm / 10, box = boxMm / 10;
  const result: { mesh: THREE.Group; board: number; moving?: number; ratio?: number }[] = [];
  for (const moving of fitting.runner.moving) {
    // Each box side rides on the rail of the upright beside it: the nearest, whatever order the uprights are listed in.
    const side = piece.boards[moving]!, mid = (side.x0 + side.x1) / 2, wall = side.x1 - side.x0;
    const fixed = [...fitting.runner.fixed].sort((p, q) => near(piece.boards[p]!, mid) - near(piece.boards[q]!, mid))[0], post = fixed === undefined ? undefined : piece.boards[fixed];
    if (!post || fixed === undefined) continue;
    const left = post.x1 <= side.x0 + .01, sign = left ? 1 : -1, face = left ? post.x1 : post.x0;
    // The rear face of the box's back: the fitting stands in the middle of the runner, whose front end is at the box's.
    const rear = fitting.at[2] + length / 2 - box, z = fitting.at[2];
    const model = (MODELS[runner.mounting] as RunnerModel<RunnerMountingKey>)(runner, { wall, gap: runnerSideGap(runner, wall), box, length, front: side.z1 - rear });
    const group = (bars: readonly Bar[]) => {
      const out = new THREE.Group();
      out.position.set(face - piece.size.w / 2, side.y0 - runner.underMm / 10, z - piece.size.d / 2);
      for (const { across, up, along } of bars) {
        const mesh = new THREE.Mesh(geometry, metal);
        mesh.position.set(sign * (across[0] + across[1]) / 2, (up[0] + up[1]) / 2, rear - z + (along[0] + along[1]) / 2);
        mesh.scale.set(across[1] - across[0], up[1] - up[0], along[1] - along[0]);
        out.add(mesh);
      }
      return out;
    };
    // The drawer's rails travel with it, all the way out (the runner's extension ratio).
    result.push({ mesh: group(model.cabinet), board: fixed }, { mesh: group(model.drawer), board: moving, moving, ratio: 1 });
  }
  return result;
}
