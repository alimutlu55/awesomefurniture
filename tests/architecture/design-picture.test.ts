// The picture of the design in the "Create image" window: the front view an image is made from, lit as in the editor.
import '../helpers/browser-page';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createStudio } from '../../src/design/domain/studio/studio-templates';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { createCaptureDesignPicture } from '../../src/pictures/presentation/viewport/capture-design-picture';
import type { DesignPhotoPorts } from '../../src/pictures/presentation/viewport/design-photo';

const FRONT = { position: [0, 135, 400], target: [0, 135, 0], fov: 45 };

/** A wardrobe in a lit editor, and a renderer that keeps what it is asked to draw. */
function setting() {
  const scene = new THREE.Scene(), group = new THREE.Group(), environment = scene.environment = new THREE.Texture();
  const board = new THREE.Mesh(new THREE.BoxGeometry(100, 200, 60), new THREE.MeshStandardMaterial());
  board.castShadow = true;
  const mirror = new THREE.Mesh(new THREE.PlaneGeometry(50, 100), new THREE.MeshStandardMaterial()); mirror.userData.planarMirror = true;
  group.add(board, mirror);
  const sun = new THREE.DirectionalLight('#ffeedd', 2), lamp = new THREE.PointLight(); sun.castShadow = true; lamp.visible = false;
  sun.position.set(-100, 300, 200); sun.target.position.set(40, 100, 0);
  scene.add(group, sun, sun.target, lamp, new THREE.AmbientLight());
  let size = new THREE.Vector2(390, 844);
  const drawn: { scene: THREE.Scene; camera: THREE.PerspectiveCamera; size: number[]; lights: THREE.Light[]; mirrors: number; walls: number[] }[] = [], painted: unknown[][] = [];
  const renderer = {
    shadowMap: { enabled: true, needsUpdate: false }, domElement: 'the editor\'s canvas', getContext: () => ({ isContextLost: () => false }),
    getSize: (to: THREE.Vector2) => to.copy(size), setSize(w: number, h: number) { size = new THREE.Vector2(w, h); },
    render(drawing: THREE.Scene, camera: THREE.PerspectiveCamera) {
      drawing.updateMatrixWorld();
      const lights: THREE.Light[] = [], walls: number[] = []; let mirrors = 0;
      drawing.traverseVisible(object => { if (object instanceof THREE.Light) lights.push(object); if ((object as THREE.Mesh).material === mirror.material) mirrors++;
        if (object.userData.studioWall) walls.push(object.parent!.scale.y); });
      drawn.push({ scene: drawing, camera, size: size.toArray(), lights, mirrors, walls });
    },
  };
  const document = { createElement: () => ({ getContext: () => ({ fillRect() {}, drawImage: (...of: unknown[]) => { painted.push(of); } }), toDataURL: () => 'data:image/jpeg;base64,cGljdHVyZQ==' }) };
  const design = { studio: createStudio('bedroom'), wardrobes: [{ x: 0, z: 0, angle: 0, state: { w: 100, h: 200, d: 60 } }] };
  const ports = { renderer, scene, document, groups: [group], ground: Object.assign(new THREE.Object3D(), { visible: false }), settling: [], design } as unknown as DesignPhotoPorts;
  return { ports, renderer, scene, environment, sun, board, drawn, painted, get size() { return size.toArray(); } };
}
const picture = (on: ReturnType<typeof setting>) => createCaptureDesignPicture({ studioCtx: PLATFORM_STUDIO }).captureDesignPicture(on.ports, FRONT);

test('the picture shows the design from the front, 4:3, in the light of the editor', () => {
  const on = setting(), children = on.scene.children.length;
  assert.equal(picture(on), 'data:image/jpeg;base64,cGljdHVyZQ==');
  const [shot] = on.drawn; assert.ok(shot && on.drawn.length === 1);
  assert.equal(Math.max(...shot.walls), 1);
  assert.ok(Math.min(...shot.walls) < .2, 'the wall the camera stands behind is lowered');
  assert.deepEqual([shot.camera.position.toArray(), shot.camera.fov, shot.camera.aspect], [[0, 135, 400], 45, 4 / 3]);
  assert.equal(shot.size[0]! / shot.size[1]!, 4 / 3);
  assert.notEqual(shot.scene, on.scene);
  assert.deepEqual(shot.lights.map(light => light.type), ['DirectionalLight', 'AmbientLight'], 'the lamp is off');
  const sun = shot.lights[0] as THREE.DirectionalLight;
  assert.notEqual(sun, on.sun); assert.equal(sun.castShadow, true);
  assert.deepEqual([sun.position.toArray(), new THREE.Vector3().setFromMatrixPosition(sun.target.matrixWorld).toArray()], [[-100, 300, 200], [40, 100, 0]]);
  assert.equal(shot.mirrors, 0, 'a mirror holds what it showed the editor last');
  assert.equal(on.painted.length, 1);
  // The editor is as it was, and draws its shadows anew.
  assert.deepEqual([on.size, on.scene.children.length, on.scene.environment, on.renderer.shadowMap.needsUpdate], [[390, 844], children, on.environment, true]);
  assert.equal(on.board.parent?.children.length, 2);
});

test('a picture that cannot be drawn is no picture: the image can still be ordered, and the editor keeps its size', () => {
  const on = setting();
  on.renderer.render = () => { throw new Error('no memory'); };
  assert.equal(picture(on), null);
  assert.deepEqual([on.size, on.renderer.shadowMap.needsUpdate], [[390, 844], true]);
});
