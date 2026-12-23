import * as THREE from 'three';
import { TURN_RING_LIFT, turnRingRadius } from '../../furniture/domain/pieces/turn-handle';

/** The ring drawn round a turnable piece while it is selected, as far out as its corners and a little more, the same for
 * every piece: on the floor under one that stands, at the underside of one that hangs. `y` is its height above the piece's
 * own level, which is where the piece's 3D group stands. Where its ↻ button sits is `turnButtonAt` (furniture/domain/pieces/turn-handle.ts). */
export function turnRing(width: number, depth: number, y = TURN_RING_LIFT): { ring: THREE.Line; radius: number } {
  const radius = turnRingRadius(width, depth), points: THREE.Vector3[] = [];
  for (let i = 0; i <= 96; i++) {
    const a = i / 96 * Math.PI * 2;
    points.push(new THREE.Vector3(Math.sin(a) * radius, y, Math.cos(a) * radius));
  }
  const ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: 0x8d7d65, transparent: true, opacity: .55 }));
  return { ring, radius };
}
