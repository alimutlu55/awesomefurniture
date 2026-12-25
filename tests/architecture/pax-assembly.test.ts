import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createPaxAssembly3d } from '../../src/documents/presentation/make/pax-assembly-3d';
import { paxKitPicker } from '../../src/documents/presentation/make/pax-assembly-studio';
import type { MakePiece } from '../../src/build/domain/make-parts';
import { PAX_CHAPTERS, PAX_KITS, paxLayout, paxState } from '../../src/build/domain/pax-assembly';

test('PAX mounting order puts each empty frame on its own track before adding any infill', () => {
  const layout = paxLayout(PAX_KITS[3]);
  const index = (id: string) => PAX_CHAPTERS.findIndex(c => c.id === id);
  const at = (id: string, p: number) => paxState(layout, index(id), p);
  assert.equal(at('upper-rail', 1).lowerRail, 0);
  assert.equal(at('lower-rail', 1).lowerRail, 1);
  for (const [j, key] of ['inner', 'outer'].entries()) {
    const tilted = at(key + '-hang', .68).leaves[j]!;
    assert.equal(tilted.track, true, 'the top rollers are seated before the bottom swings in');
    assert.ok(tilted.tilt > 0);
    assert.deepEqual(tilted.panels, [0, 0, 0, 0]);
    assert.deepEqual(at(key + '-lock', 1).leaves[j]!.locks, [1, 1]);
    assert.deepEqual(at(key + '-panels', .39).leaves[j]!.panels.filter(p => p === 1), [1]);
    assert.deepEqual(at(key + '-panels', 1).leaves[j]!.panels, [1, 1, 1, 1]);
  }
  assert.equal(at('inner-panels', 1).leaves[1]!.assembled, 0);
  assert.ok(layout.leaves[1].z - layout.leaves[0].z > layout.frameDepth);
});

test('both finished PAX leaves translate as rigid assemblies on separate lanes and reach both stops', () => {
  for (const kit of PAX_KITS) {
    const layout = paxLayout(kit), chapter = PAX_CHAPTERS.findIndex(c => c.id === 'test');
    const start = paxState(layout, chapter, 0), end = paxState(layout, chapter, 1);
    assert.deepEqual(start.leaves, end.leaves);
    for (const [j, from] of start.leaves.entries()) {
      const travel = paxState(layout, chapter, j === 0 ? .25 : .75).leaves[j]!;
      assert.equal(Math.abs(travel.x - from.x), layout.travel);
      assert.equal(travel.z, from.z);
      assert.equal(travel.y, from.y);
      assert.deepEqual(travel.panels, [1, 1, 1, 1]);
      assert.deepEqual(travel.locks, [1, 1]);
      assert.equal(travel.tilt, 0);
    }
  }
});

test('PAX frame motion is continuous across chapters and stays supported after seating', () => {
  for (const kit of PAX_KITS) {
    const layout = paxLayout(kit);
    for (let k = 1; k < PAX_CHAPTERS.length; k++) {
      assert.deepEqual(paxState(layout, k - 1, 1), paxState(layout, k, 0), PAX_CHAPTERS[k]!.id);
    }
    for (const [j, key] of ['inner', 'outer'].entries()) {
      const chapter = PAX_CHAPTERS.findIndex(c => c.id === key + '-hang');
      for (let i = 0; i <= 100; i++) {
        const leaf = paxState(layout, chapter, i / 100).leaves[j]!;
        assert.ok(leaf.y >= Math.cos(leaf.tilt) * layout.frameHeight);
        if (!leaf.track) continue;
        assert.equal(leaf.y, layout.railTop);
        assert.ok(Math.abs(leaf.z - layout.leaves[j]!.upperAxleZ) < 1e-8);
      }
    }
  }
});

test('rendered infills, rollers and guides follow their own frame while both cabinet tracks stay fixed', () => {
  const layout = paxLayout(PAX_KITS[3]), model = createPaxAssembly3d(layout, 3);
  try {
    const testChapter = PAX_CHAPTERS.findIndex(c => c.id === 'test');
    const parts = ['upper-track', 'lower-track'];
    for (const leaf of ['inner-leaf', 'outer-leaf']) {
      const door = model.root.getObjectByName(leaf)!;
      for (const name of ['upper-roller', 'lower-guide', 'infill-panel']) {
        assert.ok(door.getObjectByName(name), name + ' belongs to ' + leaf);
      }
    }
    const position = (name: string) => model.root.getObjectByName(name)!.getWorldPosition(new Vector3()).toArray();
    model.show(testChapter, 0);
    const fixed = parts.map(position);
    const door = model.root.getObjectByName('inner-leaf')!;
    const items = ['upper-roller', 'lower-guide', 'infill-panel'].map(name => door.getObjectByName(name)!);
    const coordinates = () => items.map(item => item.getWorldPosition(new Vector3()));
    const start = coordinates();
    model.show(testChapter, .25);
    for (const [j, end] of coordinates().entries()) {
      const delta = end.sub(start[j]!);
      assert.ok(Math.abs(delta.x + layout.travel) < 1e-8);
      assert.equal(delta.y, 0);
      assert.equal(delta.z, 0);
    }
    assert.deepEqual(parts.map(position), fixed);
  } finally { model.dispose(); }
});

test('the PAX guide is offered for a wardrobe the size of a kit or with sliding doors, on its own size, and for no other piece', () => {
  const picker = (w: number, h: number, more: object = {}) => paxKitPicker({ size: { w, h, d: 60 }, sliding: undefined, piece: { design: {} }, ...more } as unknown as MakePiece);
  const chosen = (markup: string) => /value="\d" selected>([^<]+)</.exec(markup)?.[1];
  assert.equal(picker(205, 230), '');
  assert.equal(picker(200, 230), '');
  for (const { width, height } of PAX_KITS) assert.equal(chosen(picker(width, height)), `${width} × ${height} cm`);
  assert.ok(chosen(picker(240, 230, { sliding: {} })));
  assert.equal(picker(150, 201, { piece: { design: { product: 'sideboard' } } }), '');
});
