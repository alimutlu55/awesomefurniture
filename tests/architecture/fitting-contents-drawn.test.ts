// What of a fitting is still drawn when one part of it is not: no board over it against the ceiling, a shoe or a pile that
// would meet a sloped top, a kind with nothing of its own, a drawer behind a door.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import type { EditorItem } from '../../src/design/domain/wardrobe/editor-design';
import { DRAWER_SLIDE } from '../../src/view-3d/presentation/drawer-slide';
import type { FittingCut } from '../../src/view-3d/presentation/fitting-place';
import { createFittingRenderer } from '../../src/view-3d/presentation/fitting-renderer';

const HEIGHT = 230, ROOF = 228.2, WIDTH = 100, ALL = [{ x0: 0, x1: WIDTH }];

/** A wardrobe's fittings drawn one at a time: the boxes of each by what they are made of, and what stands in its group. */
function drawing(doors: 'none' | 'hinged' = 'none') {
  const state = Object.assign(createEditorState(PLATFORM_STUDIO), { w: 103.6, h: HEIGHT, d: 60, n: 1, doors, secs: [[], [], [], [], [], []] });
  const M = (color: string, options?: THREE.MeshStandardMaterialParameters) => { const m = new THREE.MeshStandardMaterial({ color, ...options }); m.name = color; return m; };
  const named = (name: string) => Object.assign(M('#d9c8b0'), { name }), board = named('board'), front = named('front'), metal = named('metal'), group = new THREE.Group();
  const drawn: { what: string; x: number; y: number; h: number }[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, parent?: THREE.Object3D) => {
    drawn.push({ what: material.name, x, y, h });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z); (parent ?? group).add(mesh);
    return mesh;
  };
  const renderer = createFittingRenderer({ studioCtx: PLATFORM_STUDIO, resources: { M, wood: () => board, shade: c => c }, mp: board, md: board, mf: front, mh: metal,
    h: HEIGHT, d: 60, box, geometry: { isBoxed: () => false }, group, getRenderDesign: () => state, garment: () => {} });
  /** The fitting from 50 cm up, its left edge at x = 0, under a sloped top where `roof` says how high it is at an x. */
  const mod = (it: EditorItem, y = 50, roof?: (x: number) => number) => {
    drawn.length = 0; group.clear();
    const cut: FittingCut | undefined = roof && { core: { x0: 0, x1: WIDTH, h: it.h }, slab: box, clearAt: (x0, x1) => Math.min(...[0, .25, .5, .75, 1].map(t => roof(x0 + (x1 - x0) * t))) };
    renderer.mod(it, WIDTH / 2, y, WIDTH, true, false, ALL, ALL, [{ x0: 0, x1: WIDTH, rise: 1.8 }], ROOF, cut);
    return { boards: drawn.filter(b => b.what === 'board' && Math.abs(b.h - 1.8) < 1e-9), boxes: drawn, things: group.children.filter(o => !(o instanceof THREE.Mesh && o.geometry.type === 'BoxGeometry')) };
  };
  return { mod };
}

test('a fitting up to the ceiling has no board over it, and still its board under and what is in it', () => {
  const { mod } = drawing(), under = mod({ k: 'folded', h: 28 }, 150), top = mod({ k: 'folded', h: 28 }, ROOF - 28);
  assert.deepEqual([under.boards.length, top.boards.length], [2, 1]);
  assert.ok(top.boards[0]!.y < ROOF - 26, 'the board left is the one under it');
  assert.ok(top.things.length > 4);
  assert.equal(top.things.length, under.things.length);
});

test('free space and a shelf of nothing the 3D view draws are their boards alone', () => {
  const { mod } = drawing();
  for (const it of [{ k: 'void', h: 30 }, { k: 'shelf', h: 30 }, { k: 'shelf', h: 30, purpose: 'accessories' }] as const) {
    const { boards, boxes, things } = mod(it);
    assert.deepEqual([boards.length, boxes.length, things.length], [2, 2, 0], `${it.k} ${'purpose' in it ? it.purpose : ''}`);
  }
});

test('a kitchen appliance in a wardrobe is one body, with no boards of its own', () => {
  const { boxes, things } = drawing().mod({ k: 'oven', h: 60 });
  assert.deepEqual([boxes.length, boxes[0]!.what, things.length], [1, 'metal', 0]);
});

test('under a slope each thing that would meet it is left out, and the ones past it are still drawn', () => {
  const { mod } = drawing(), middle = (x: number) => x > 35 && x < 65 ? 50 : 200, xs = (it: EditorItem) => [...new Set(mod(it, 50, middle).things.map(o => Math.round(o.position.x)))];
  const shoes = xs({ k: 'shoe', h: 30 }), piles = xs({ k: 'folded', h: 28 });
  for (const [name, at] of [['shoes', shoes], ['piles', piles]] as const) {
    assert.ok(at.some(x => x < 35) && at.some(x => x > 65), name + ' stand on both sides of the low part');
    assert.ok(!at.some(x => x > 40 && x < 60), name + ' leave it free');
  }
  const linen = (roof?: (x: number) => number) => mod({ k: 'seasonal', h: 40 }, 50, roof).boxes.filter(b => b.what === '#b7aa91').map(b => b.x);
  assert.deepEqual(linen(), [18, 50, 82]);
  assert.deepEqual(linen(x => x > 45 && x < 55 ? 50 : 200), [18, 82]);
});

test('a pile stops at the slope, not the shelf: the next pile is as high as its own top lets it', () => {
  const things = drawing().mod({ k: 'folded', h: 28 }, 50, x => x < 40 ? 60 : 200).things;
  const layers = (side: (x: number) => boolean) => new Set(things.filter(o => side(o.position.x)).map(o => o.position.y)).size;
  assert.ok(layers(x => x < 35) > 0);
  assert.ok(layers(x => x > 50) > layers(x => x < 35));
});

test('a drawer on show has its handle on the part that travels; behind a door it has none, and still its front', () => {
  for (const [doors, handles] of [['none', 1], ['hinged', 0]] as const) {
    const { boxes, things } = drawing(doors).mod({ k: 'drawer', h: 22 }), slide = things.find(o => o.name === DRAWER_SLIDE)!;
    let pulls = 0;
    slide.traverse(o => { if (o.userData.handle) pulls++; });
    assert.equal(pulls, handles, doors);
    assert.equal(boxes.filter(b => b.what === 'front').length, 1, doors);
  }
});
