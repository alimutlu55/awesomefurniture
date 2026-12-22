import * as THREE from 'three';
import type { MakePiece } from '../../domain/make/make-parts';
import type { Fitting } from '../../domain/make/make-joints';
import { mountingOf, type RunnerGeometry } from '../../domain/hardware/runner-geometry';
import { BOTTOM_THICKNESS } from '../../domain/make/drawer-bottom';

/**
 * A bottom-mounted runner pair, drawn from the numbers of the runner the piece's drawers run on (piece-runner.ts): on each side a cabinet rail,
 * an L whose web is screwed to the upright and whose foot runs under the box side, and a drawer rail under the box side
 * that travels with the box, with its rear hook and front pin. The cabinet rails belong to the uprights; the drawer rails
 * to the box sides, so they move with the drawer.
 */
const gap = (b: { x0: number; x1: number }, x: number) => Math.min(Math.abs(b.x0 - x), Math.abs(b.x1 - x));

export function drawerRunnerMeshes(runner: RunnerGeometry, piece: MakePiece, fitting: Fitting, geometry: THREE.BufferGeometry, metal: THREE.Material) {
  if (!fitting.runner) return [];
  const rails = mountingOf(runner).rails(runner), cabinet = rails[0]!, drawer = rails.at(-1)!;
  // Its box ends in front of the runner's own rear end where the runner's length says so.
  const { lengthMm, boxMm } = runner.lengths.find(l => l.lengthMm === Number(fitting.size)) ?? runner.lengths[0]!, length = lengthMm / 10;
  // Where the box takes the drawer rail, as drawer-box.ts drills it: the rear hook's hole up the back, the front pin's
  // through the bottom, inside the box side and behind the front's inner face. Centimetres.
  const hookUp = runner.hold.hook.depthMm / 10 - .1, pinIn = runner.hold.pin.insideMm / 10;
  const web = (cabinet.heightMm ?? 30) / 10, rail = (drawer.heightMm ?? 12) / 10;
  const frame = (x: number, y: number, z: number) => new THREE.Vector3(x - piece.size.w / 2, y, z - piece.size.d / 2);
  const result: { mesh: THREE.Group; board: number; moving?: number; ratio?: number }[] = [];
  for (let k = 0; k < fitting.runner.moving.length; k++) {
    // Each box side rides on the rail of the upright beside it: the nearest, whatever order the uprights are listed in.
    const moving = fitting.runner.moving[k]!, side = piece.boards[moving]!, mid = (side.x0 + side.x1) / 2;
    const fixed = [...fitting.runner.fixed].sort((p, q) => gap(piece.boards[p]!, mid) - gap(piece.boards[q]!, mid))[0], post = fixed === undefined ? undefined : piece.boards[fixed];
    if (!post || fixed === undefined) continue;
    const left = post.x1 <= side.x0 + .01, sign = left ? 1 : -1, face = left ? post.x1 : post.x0;
    // The rails run from the box's front face to its back's rear face, as the fitting says.
    const z = fitting.at[2];
    const bar = (group: THREE.Group, dx: number, dy: number, sx: number, sy: number, sz: number, dz = 0) => {
      const mesh = new THREE.Mesh(geometry, metal);
      mesh.position.set(dx, dy, dz);
      mesh.scale.set(sx, sy, sz);
      group.add(mesh);
    };
    // The cabinet rail: the web up the upright, its foot under the box side, the front bracket over the two screws.
    const outer = new THREE.Group(), reach = Math.abs((left ? side.x1 : side.x0) - face);
    outer.position.copy(frame(face, side.y0 - rail, z));
    bar(outer, sign * .06, -web / 2 + .1, .12, web, length * (cabinet.lengthRatio ?? 1));
    bar(outer, sign * reach / 2, -.08, reach, .16, length * (cabinet.lengthRatio ?? 1));
    bar(outer, sign * .12, -web / 2, .12, web * .9, 4.5, length / 2 - 2.6);
    // The drawer rail: under the box side, with the rear hook standing up into the hole in the back's lower edge, and the
    // front pin on a tab under the bottom, up through its hole: both where drawer-box.ts drills them.
    const inner = new THREE.Group(), cx = (side.x0 + side.x1) / 2, up = (y: number) => y - (side.y0 - rail / 2);
    inner.position.copy(frame(cx, side.y0 - rail / 2, z));
    bar(inner, 0, 0, side.x1 - side.x0, rail * .8, length * (drawer.lengthRatio ?? .97));
    const rear = length / 2 - boxMm / 10, hook = up(side.y0 + hookUp);
    bar(inner, 0, (rail * .4 + hook) / 2, .5, hook - rail * .4, .5, rear + runner.hold.hook.inMm / 10);
    const pinX = sign * ((side.x1 - side.x0) / 2 + pinIn), pinZ = side.z1 - runner.hold.pin.behindMm / 10 - z, top = up(side.y0 + runner.bottomUpMm / 10 + BOTTOM_THICKNESS) + .2;
    bar(inner, pinX / 2, 0, Math.abs(pinX) + .5, .2, 1.2, pinZ);
    bar(inner, pinX, (rail * .4 + top) / 2, .6, top - rail * .4, .6, pinZ);
    // The drawer rail travels with the drawer, all the way out (the runner's extension ratio).
    result.push({ mesh: outer, board: fixed }, { mesh: inner, board: moving, moving, ratio: 1 });
  }
  return result;
}
