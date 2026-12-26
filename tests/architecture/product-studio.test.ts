import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { boardUVs } from '../../src/view-3d/presentation/board-geometry';
import { productCamera, productSubject } from '../../src/website/presentation/viewport/product-studio';

import { backdrop } from '../../src/view-3d/presentation/stage-floor';
import { productContact } from '../../src/view-3d/presentation/product-contact';
import { shadeSection } from '../../src/view-3d/presentation/section-shade';

test('a door cut stays inside its scan without stretching or mirroring even in hinge coordinates', () => {
  for (const grainAxis of ['u', 'v'] as const) for (const seed of [0, .731, 13, 61]) {
    const sizeCm: [number, number] = grainAxis === 'u' ? [231.1,130] : [130,231.1];
    const g = new T.BoxGeometry(99.8,221.6,1.8).translate(-49.9,119,0);
    const uv = boardUVs(g,seed,'vertical',{ sizeCm, grainAxis }).getAttribute('uv');
    for (const value of Array.from(uv.array)) assert.ok(value >= 0 && value <= 1);
    const along = grainAxis === 'u' ? 'getX' : 'getY';
    assert.ok(Math.abs(uv[along](0) - uv[along](2) - 221.6/231.1) < .00001);
  }
});

test('studio isolates the selected piece in its local frame and borrows only buffers and maps', () => {
  const parent = new T.Group(), group = new T.Group();
  parent.add(group); group.rotation.y = Math.PI/2; group.position.set(45,0,20);
  const original = new T.MeshStandardMaterial({map:new T.Texture()});
  const board = new T.Mesh(new T.BoxGeometry(30,40,50),original);
  board.position.set(7,20,2);
  group.add(board,new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial({transparent:true})));
  parent.updateMatrixWorld(true);
  const {subject} = productSubject(group);
  assert.equal(subject.children.length,1);
  const photo = subject.children[0] as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  assert.notEqual(photo.material, original);
  assert.equal(photo.material.map,original.map);
  assert.equal(photo.geometry,board.geometry);
  assert.ok(new T.Box3().setFromObject(subject).getCenter(new T.Vector3()).distanceTo(board.position)<1e-6);
  assert.equal(board.parent,group);
  assert.ok(original.toneMapped);
});

test('a kitchen unit is pictured with its kitchen, standing on the floor whichever unit was chosen', () => {
  const unit = (x: number, y: number, h: number) => {
    const g = new T.Group(), board = new T.Mesh(new T.BoxGeometry(60, h, 58).translate(0, h / 2, 0), new T.MeshStandardMaterial());
    g.position.set(x, y, 30); g.add(board); g.updateMatrixWorld(true);
    return g;
  };
  const wall = unit(0, 145, 72), bases = [unit(-60, 0, 86), unit(0, 0, 86), unit(60, 0, 86)];
  const shared = new T.Group(), worktop = new T.Mesh(new T.BoxGeometry(180, 4, 62).translate(0, 88, 31), new T.MeshStandardMaterial());
  shared.add(worktop); shared.updateMatrixWorld(true);
  assert.equal(productSubject(wall).subject.children.length, 1);
  const { subject } = productSubject(wall, [...bases, shared]);
  assert.equal(subject.children.length, 5);
  const box = new T.Box3().setFromObject(subject);
  assert.ok(Math.abs(box.min.y) < 1e-6 && Math.abs(box.max.y - 217) < 1e-6, 'base units on the floor, the wall unit hung where it hangs');
  assert.ok(Math.abs(box.max.x - box.min.x - 180) < 1e-6, 'every unit along the run');
});

test('level and elevated product views fit tall, wide and deep pieces including the near corner', () => {
  for (const size of [[200,230,60],[55,270,90],[360,75,60]]) for (const view of ['front','angle'] as const) {
    const box = new T.Box3(new T.Vector3(-40,0,-12),new T.Vector3().fromArray(size));
    for (const elevation of [0,.55,1.06]) {
      const camera = productCamera(box,view,.8,elevation);
      camera.updateMatrixWorld();
      for (const x of [box.min.x,box.max.x]) for (const y of [box.min.y,box.max.y]) for (const z of [box.min.z,box.max.z]) {
        const p = new T.Vector3(x,y,z).project(camera);
        assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y)) < .821);
        assert.ok(Math.abs(p.z) < 1);
      }
    }
  }
});

test('live studio wall clears rotated backs and the deepest piece in a run', () => {
  const piece = { x: 30, z: 50, angle: 90, state: { w: 200, h: 230, d: 60 } };
  const wall = backdrop([piece],30,50);
  assert.ok(Math.abs(wall.x + 2) < 1e-6);
  assert.equal(wall.z,50);
  const run = backdrop([piece,{ ...piece, angle: 0, x: -40 }],0,0);
  assert.equal(run.x,-142);
  assert.ok(Math.abs(run.boxes[1]!.half - 30) < 1e-6);
});

test('live shadow uniforms follow the cabinet, preserve existing shaders and omit moving doors', () => {
  const cabinet = new T.Group(), hinge = new T.Group();
  hinge.userData.frontMotion = { travel: 0 };
  const mat = new T.MeshStandardMaterial();
  mat.userData.board = true;
  mat.onBeforeCompile = shader => { shader.uniforms.swatch = { value: 1 }; };
  const board = new T.Mesh(new T.BoxGeometry(100,2,60),mat);
  hinge.add(board.clone());
  cabinet.add(board, hinge);
  cabinet.rotation.y = Math.PI/2;
  productContact(cabinet,null,new T.Vector3(),100);
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' } as Parameters<typeof mat.onBeforeCompile>[0];
  mat.onBeforeCompile(shader, {} as T.WebGLRenderer);
  assert.equal(shader.uniforms.swatch!.value,1);
  assert.equal(shader.uniforms.panelCount!.value,1);
  assert.equal(shader.uniforms.panelMin!.value[0].x,-50);
  cabinet.position.x = 45;
  cabinet.updateMatrixWorld();
  assert.equal(shader.uniforms.studioFrame!.value.elements[12],45);
});

test('a cabinet is drawn by one and the same program however many boards it has: a new one holds the view up as it is made', () => {
  type Shader = Parameters<T.Material['onBeforeCompile']>[0];
  const drawnBy = (mat: T.Material) => {
    const shader = { uniforms: {}, vertexShader: T.ShaderLib.standard.vertexShader, fragmentShader: T.ShaderLib.standard.fragmentShader } as Shader;
    mat.onBeforeCompile(shader, {} as T.WebGLRenderer);
    return { key: mat.customProgramCacheKey(), vertex: shader.vertexShader, fragment: shader.fragmentShader, uniforms: shader.uniforms };
  };
  const cabinet = (boards: number) => {
    const group = new T.Group(), mat = new T.MeshStandardMaterial();
    mat.userData.board = true;
    for (let i = 0; i < boards; i++) { const board = new T.Mesh(new T.BoxGeometry(60,1.8,40),mat); board.position.y = i*10; group.add(board); }
    productContact(group,null,new T.Vector3(),100);
    return drawnBy(mat);
  };
  const back = (boards: number) => {
    const mat = new T.MeshBasicMaterial({transparent:true});
    shadeSection(mat,60,200,Array.from({length:boards},(_,i) => ({x0:0,y0:i*10,x1:60,y1:i*10+1.8})));
    return drawnBy(mat);
  };
  for (const [made, most, name, count] of [[cabinet,20,'panelMin','panelCount'],[back,20,'cuts','cutCount']] as const) {
    const one = made(1);
    for (const boards of [2,7,8,20,33]) {
      const { key, vertex, fragment, uniforms } = made(boards);
      assert.deepEqual([key,vertex,fragment],[one.key,one.vertex,one.fragment],`${name}: ${boards} boards`);
      assert.equal(uniforms[count]!.value,Math.min(boards,most));
      assert.equal(uniforms[name]!.value.length,most,'three.js fills the whole list of the program');
    }
  }
});
