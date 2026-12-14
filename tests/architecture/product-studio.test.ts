import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { boardUVs } from '../../src/presentation/viewport/board-geometry';
import { productCamera, productSubject } from '../../src/presentation/viewport/product-studio';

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

test('level product views fit tall, wide and deep pieces including the near corner', () => {
  for (const size of [[200,230,60],[55,270,90],[360,75,60]]) for (const view of ['front','angle'] as const) {
    const box = new T.Box3(new T.Vector3(-40,0,-12),new T.Vector3().fromArray(size));
    const camera = productCamera(box,view,.8);
    camera.updateMatrixWorld();
    for (const x of [box.min.x,box.max.x]) for (const y of [box.min.y,box.max.y]) for (const z of [box.min.z,box.max.z]) {
      const p = new T.Vector3(x,y,z).project(camera);
      assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y)) < .821);
      assert.ok(Math.abs(p.z) < 1);
    }
  }
});
