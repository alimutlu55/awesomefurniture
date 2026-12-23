/**
 * A shoe pull-out in 3D (shoe-tray.ts): the low tray box Make builds (its bottom, low sides and back, and the board
 * upstand at its front), the drawer member of each runner, and a row of shoes on it. The whole tray travels on its
 * runners. An angled tray's box slopes down to its upstand, which stays upright as it is cut: its back stands higher and
 * the shoes show their toes.
 * Cabinet-centred x and z (z towards the front), floor-relative y, centimetres.
 */
import * as THREE from 'three';
import type { EditorItem } from '../../design/domain/wardrobe/editor-design';
import { shoeTray, trayFrontHeight } from '../../furniture/domain/wardrobe/shoe-tray';
import { drawerMechanism } from '../../furniture/domain/wardrobe/drawer-mechanism';
import { runnerSideGap } from '../../furniture/domain/wardrobe/drawer-runners';
import type { RunnerGeometry } from '../../catalogue/domain/hardware/runner-geometry';
import type { BoxBuilder } from './frame-geometry';
import { shoe, SHOE_COLOURS } from './fabric';

export interface ShoeTrayPorts {
  readonly box: BoxBuilder;
  /** What its runners' cabinet members stay on: the piece. */
  readonly still: THREE.Object3D;
  /** The travelling part the tray is built in (drawer-slide.ts). */
  readonly slide: THREE.Object3D;
  readonly it: EditorItem;
  /** What it runs on: the piece's drawer runners (piece-runner.ts). */
  readonly runner: RunnerGeometry;
  /** The tray's middle, its width between the runners' clearances, the gap its upstand keeps either side, and the floor the
   * runners stand on. */
  readonly cx: number;
  readonly width: number;
  readonly gap: number;
  readonly floor: number;
  /** The upstand's back and front faces, the tray's rear end, z. */
  readonly frontZ0: number;
  readonly frontZ1: number;
  readonly rearZ: number;
  /** The fitting's height over the floor, the room a shoe has. */
  readonly room: number;
  readonly wall: number;
  readonly materials: { readonly panel: THREE.Material; readonly box: THREE.Material; readonly metal: THREE.Material; readonly leather: (colour: string) => THREE.Material };
  /** How many pairs stand side by side, and how far apart. */
  readonly pairs: number;
  readonly pitch: number;
}

const BOTTOM = .6;

export function drawShoeTray(p: ShoeTrayPorts): void {
  const { box, slide, cx, floor, frontZ0, frontZ1, rearZ, wall, runner, materials: m } = p;
  const length = frontZ0 - rearZ, front = trayFrontHeight(runner), standoff = front - shoeTray(p.it, p.room, length).lip;
  const { angle, lip } = shoeTray(p.it, p.room, length), w = Math.max(4, p.width - 2 * runnerSideGap(runner, wall));
  // Its runners are a drawer's (drawer-mechanism.ts): one member on the upright, one level under the tray's side.
  for (const r of drawerMechanism(runner, { x0: cx - p.width / 2, x1: cx + p.width / 2, floor, ceiling: floor + p.room, frontY1: floor + front, frontBack: frontZ0, rear: rearZ - 1, thickness: wall }).runners)
    box(r.w, r.h, r.d, r.x, r.y, r.z, m.metal, r.role === 'drawer' ? slide : p.still);
  box(p.width - 2 * p.gap, front, frontZ1 - frontZ0, cx, floor + front / 2, (frontZ0 + frontZ1) / 2, m.panel, slide);
  // The box behind it, turned about its front lower edge and as far back as its leaning sides need: its children are placed
  // from that edge.
  const tray = new THREE.Group();
  tray.position.set(0, floor + standoff, frontZ0 - lip * Math.sin(angle));
  tray.rotation.x = angle;
  slide.add(tray);
  for (const s of [-1, 1]) box(wall, lip, length - wall, cx + s * (w / 2 - wall / 2), lip / 2, -(length - wall) / 2, m.box, tray);
  box(w, lip, wall, cx, lip / 2, -length + wall / 2, m.box, tray);
  box(w - 2 * wall, BOTTOM, length - wall, cx, BOTTOM / 2 + .6, -(length - wall) / 2, m.box, tray);
  // A row of pairs, heels to the back, each shoe as the shoe rack draws it.
  const height = Math.max(4, Math.min(9, p.room - standoff - 4)), long = Math.max(8, Math.min(27, length - 4));
  for (let j = 0; j < p.pairs; j++) for (let q = 0; q < 2; q++) {
    const x = cx - (p.pairs - 1) * p.pitch / 2 + j * p.pitch + (q ? 5 : -5);
    if (Math.abs(x - cx) + 4 > w / 2 - wall) continue;
    const one = shoe(7.6, height, long, m.leather(SHOE_COLOURS[(j + 2) % SHOE_COLOURS.length]!), m.leather('#2b2724'));
    one.position.set(x, BOTTOM + .6, -long / 2 - 2.5);
    tray.add(one);
  }
}
