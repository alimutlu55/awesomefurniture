import * as THREE from 'three';
import { roomHeight, wallExtent, wallLine } from '../../domain/studio/studio';
import type { Studio, StudioWall } from '../../domain/studio/studio';

/** Invisible to the camera, solid to the sun: writes neither colour nor depth, yet casts shadows. */
const shellMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });

/**
 * What the sun sees of a room with windows: every wall at full height and a closed ceiling, so daylight comes in through
 * the windows only, as in a real room, whatever the view does (walls lower towards the camera, the ceiling shows only
 * from inside). `solid` draws a wall with its openings cut out, as the room is drawn. Never picked, never seen.
 */
export function createLightShell(studio: Studio, outline: readonly { x: number; z: number }[],
  solid: (w: StudioWall, start: number, end: number) => THREE.BufferGeometry): THREE.Group {
  const shell = new THREE.Group();
  shell.name = 'room-light-shell';
  const add = (geometry: THREE.BufferGeometry, parent: THREE.Object3D) => {
    const mesh = new THREE.Mesh(geometry, shellMaterial);
    mesh.castShadow = true;
    mesh.raycast = () => {};
    parent.add(mesh);
    return mesh;
  };
  for (const w of studio.walls) {
    const line = wallLine(studio, w);
    if (!line) continue;
    const { start, end } = wallExtent(studio, w, line.length), group = new THREE.Group();
    add(solid(w, start, end), group);
    group.rotation.y = line.angle * Math.PI / 180;
    group.position.set(line.a.x, 0, line.a.z);
    shell.add(group);
  }
  if (outline.length > 2) {
    const shape = new THREE.Shape();
    outline.forEach((p, i) => i ? shape.lineTo(p.x, -p.z) : shape.moveTo(p.x, -p.z));
    const ceiling = add(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), shell);
    // A little above the walls' tops, so it never cuts the light that comes in at the top of a tall window.
    ceiling.position.y = roomHeight(studio) + .5;
  }
  return shell;
}
