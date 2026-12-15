import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createAmbientShade } from '../../src/presentation/viewport/ambient-shade';

/** A renderer that draws nothing and notes how large each target it was given is. */
function paper(width: number, height: number, ratio: number) {
  let target: THREE.WebGLRenderTarget | null = null;
  const drawn: { target: THREE.WebGLRenderTarget | null; width: number }[] = [];
  const renderer = {
    autoClear: true, getPixelRatio: () => ratio, getSize: (to: THREE.Vector2) => to.set(width, height),
    getRenderTarget: () => target, setRenderTarget: (next: THREE.WebGLRenderTarget | null) => { target = next; },
    getClearAlpha: () => 1, setClearAlpha() {}, getClearColor: (to: THREE.Color) => to, setClearColor() {}, clear() {},
    render: () => { drawn.push({ target, width: target?.width ?? width * ratio }); },
  };
  return { renderer: renderer as unknown as THREE.WebGLRenderer, drawn };
}

test('ambient shade: while the view moves the shade is coarse, but the edges it is laid to are the canvas\'s own', () => {
  const { renderer, drawn } = paper(1440, 900, 2), camera = new THREE.PerspectiveCamera(), shade = createAmbientShade(renderer, new THREE.Scene(), camera);
  shade.draw(true, 0);
  assert.equal(drawn[0]!.width, 2880, 'the surfaces are read at every pixel of the canvas');
  const coarse = shade.occlusion.gtaoRenderTarget.width;
  assert.ok(coarse <= 1440, `a moving view finds the shade at half the canvas or less (${coarse})`);
  for (let i = 1; i <= 6; i++) shade.draw(false, i);
  assert.equal(shade.occlusion.gtaoRenderTarget.width, 2880, 'a view at rest finds it at every pixel');
  shade.dispose();
});

test('ambient shade: every point of the tile looks its own way and its own distance, so the mean of a tile leaves no grain', () => {
  const { renderer } = paper(100, 100, 1), shade = createAmbientShade(renderer, new THREE.Scene(), new THREE.PerspectiveCamera());
  const tile = shade.occlusion.gtaoNoiseTexture.image, data = tile.data as Uint8Array;
  assert.deepEqual([tile.width, tile.height], [5, 5], 'the smoothing (SMOOTH) takes a tile of 5 x 5');
  const points = [...Array(25).keys()].map(i => [...data.slice(i * 4, i * 4 + 4)]);
  assert.equal(new Set(points.map(p => `${p[0]},${p[1]}`)).size, 25, 'ways');
  assert.equal(new Set(points.map(p => p[3])).size, 25, 'distances');
  shade.dispose();
});
