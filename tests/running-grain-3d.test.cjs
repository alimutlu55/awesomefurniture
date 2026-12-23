const { test } = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');
const { roomRenderFixture } = require('./helpers/room-render-fixture.cjs');
const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const { createEditorState } = require('../src/furniture/application/projects/editor-state.ts');
const { defaultMaterials } = require('../src/catalogue/domain/materials/configured-materials.ts');
const { createKitchenDesign } = require('../src/furniture/domain/kitchen/kitchen-design.ts');
const { boardBox, boardSeed, boardUVs, scanMapping } = require('../src/view-3d/presentation/board-geometry.ts');
const { getDecor } = require('../src/catalogue/domain/materials/decor-catalog.ts');
const { onScan } = require('../src/view-3d/presentation/running-figure.ts');
const { makePiece } = require('../src/build/domain/make-parts.ts');
const { createMake3d } = require('../src/documents/presentation/make/make-3d.ts');

/** Running grain in the 3D view (running-figure.ts), read from the meshes the editor draws: a front's texture as the place on
 * its decor's scan, in centimetres, of any point of its face. */
const OAK = 'egger-h1180-st37', SONOMA = 'swiss-krono-d3025-ow', KRONO = 'kronospan-k003-pw', LEVEL = 'egger-h1318-st10-worktop-38', PLAIN = 'egger-u702-st9', VENEER = 'alpi-10-87-open-pore';
const finished = (state, frontDecorId, more = {}) => ({ ...state, ...more, materials: { ...defaultMaterials('White'), carcassDecorId: 'egger-w1000-st9', frontDecorId } });
const preset = id => createEditorState(PLATFORM_STUDIO, id);
const kitchen = (unit, more) => ({ ...createEditorState(PLATFORM_STUDIO), ...createKitchenDesign(PLATFORM_STUDIO, 'base', unit), ...more });
const wardrobe = { w: 200, h: 220, n: 2, wt: [1, 1], doors: 'hinged', secs: [[], []], dividers: [], fronts: undefined };

/** The boards of `meshes` in `decor` that show a face to the front, by their place on the piece `root` holds, each with
 * `at(x, y)`: where that point of its face is on the scan along the face's x and y. */
function faces(root, meshes, decor) {
  const out = [], sku = getDecor(PLATFORM_STUDIO, decor), { sizeCm, grainAxis } = scanMapping(sku);
  const upIsV = (sku.grainDirection === 'vertical') === (grainAxis === 'v');
  root.updateMatrixWorld(true);
  const local = new THREE.Matrix4().copy(root.matrixWorld).invert();
  for (const o of meshes) {
    const p = o.geometry.attributes.position, n = o.geometry.attributes.normal, uv = o.geometry.attributes.uv, face = [];
    const box = new THREE.Box3().setFromObject(o).applyMatrix4(local);
    for (let i = 0; i < p.count; i++) if (n.getZ(i) > .99) {
      const q = new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyMatrix4(local);
      const [u, v] = [uv.getX(i) * sizeCm[0], uv.getY(i) * sizeCm[1]];
      face.push({ x: q.x, y: q.y, along: upIsV ? [u, v] : [v, u] });
    }
    if (!face.length) continue;
    const line = axis => {
      const key = axis ? 'y' : 'x', a = face.reduce((s, f) => f[key] < s[key] ? f : s), b = face.reduce((s, f) => f[key] > s[key] ? f : s);
      const slope = (b.along[axis] - a.along[axis]) / (b[key] - a[key]);
      return at => a.along[axis] + slope * (at - a[key]);
    };
    const [x, y] = [line(0), line(1)];
    out.push({ mesh: o, x0: box.min.x, x1: box.max.x, y0: box.min.y, y1: box.max.y, at: (px, py) => [x(px), y(py)] });
  }
  return out.sort((a, b) => Math.abs(a.x0 - b.x0) > .5 ? a.x0 - b.x0 : a.y0 - b.y0);
}
/** The fronts the editor draws. */
function fronts(renderState, decor) {
  const root = renderState.wardrobeGroups[0], meshes = [];
  root.traverse(o => { if (o.isMesh && o.material?.userData?.decorId === decor && o.material.userData.board) meshes.push(o); });
  return faces(root, meshes, decor);
}
/** The boards Make draws of the piece taken apart, those `keep` keeps. */
function made(design, decor, keep) {
  const piece = makePiece(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, design }] }, 1);
  const make = createMake3d(PLATFORM_STUDIO, { contact: new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial()) }, new THREE.Scene());
  make.show(piece, { x: 0, y: 0, z: 0, angle: 0 });
  const parts = new Map(piece.parts.map(p => [p.n, p]));
  return faces(make.group, make.group.children.filter(o => o.type === 'Mesh' && parts.get(o.userData.n)?.decorId === decor && keep(parts.get(o.userData.n))), decor);
}
const near = (a, b, what, eps = 2e-3) => assert.ok(Math.abs(a - b) < eps, `${what}: ${a} is not ${b}`);
/** The figure runs on over the gap between two neighbours: the scan is as much further on as the gap is wide, and at the same
 * place on the other axis. Returns how many neighbours there were. `sheets`: a face wider than the scan starts again from
 * another place of it at that many of the gaps beside a front, one below it where it stays. */
function runsOn(list, sheets = 1) {
  let gaps = 0;
  const starts = new Set();
  for (const a of list) for (const b of list) {
    const over = b.y0 - a.y1, beside = b.x0 - a.x1;
    const sameColumn = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 5, sameRow = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 5;
    if (sameColumn && over > 0 && over < .45) {
      const x = Math.max(a.x0, b.x0) + 1;
      near(b.at(x, b.y0)[1] - a.at(x, a.y1)[1], over, 'over the gap'); near(b.at(x, b.y0)[0], a.at(x, a.y1)[0], 'in line over the gap'); gaps++;
    } else if (sameRow && beside > 0 && beside < .45) {
      const y = Math.max(a.y0, b.y0) + 1;
      const on = b.at(b.x0, y)[0] - a.at(a.x1, y)[0];
      if (Math.abs(on - beside) >= 2e-3 && sheets > 1) starts.add(Math.round(b.x0)); else near(on, beside, 'beside the gap');
      near(b.at(b.x0, y)[1], a.at(a.x1, y)[1], 'level beside the gap'); gaps++;
    }
  }
  assert.equal(starts.size, sheets - 1, 'where the figure starts again');
  return gaps;
}
function drawn(t, state, decor) {
  const f = roomRenderFixture(t, { wardrobes: 1 });
  f.model.scene.wardrobes[0].state = state;
  f.renderer.build();
  return { ...f, list: () => fronts(f.renderState, decor) };
}

for (const [decor, sheets, scan] of [[OAK, 2, 'a large scan with a level grain'], [KRONO, 2, 'a scan with an upright grain'], [SONOMA, 1, 'a scan smaller than a front']])
  test(`the figure runs on over the gaps of a chest and a sideboard: ${scan}`, t => {
    const chest = drawn(t, finished(preset('chest'), decor), decor).list();
    assert.equal(chest.length, 4);
    assert.equal(runsOn(chest), 3);
    const sideboard = drawn(t, finished(preset('sideboard'), decor), decor).list();
    assert.equal(sideboard.length, 7);
    assert.equal(runsOn(sideboard, sheets), 2 + 3 + 3, 'the drawers over each other, each beside the first door, and the doors');
  });

test('it runs on up a chest and along a row of doors in a decor whose grain lies level', t => {
  assert.equal(runsOn(drawn(t, finished(preset('chest'), LEVEL), LEVEL).list()), 3);
  const doors = drawn(t, finished({ ...createEditorState(PLATFORM_STUDIO), ...wardrobe, w: 160, h: 190 }, LEVEL), LEVEL).list();
  assert.ok(doors.length >= 2, `${doors.length} doors`);
  assert.equal(runsOn(doors), doors.length - 1);
});

test('it runs on over kitchen drawers, a wardrobe\'s doors, and fronts milled from one board', t => {
  assert.equal(runsOn(drawn(t, finished(kitchen('drawers', { w: 80 }), OAK), OAK).list()), 2);
  const doors = drawn(t, finished({ ...createEditorState(PLATFORM_STUDIO), ...wardrobe }, OAK), OAK).list();
  assert.ok(doors.length >= 4, `${doors.length} doors`);
  assert.equal(runsOn(doors, 2), doors.length - 1);
  const plain = drawn(t, finished(preset('sideboard'), VENEER), VENEER).list();
  assert.equal(runsOn(plain, 3), 8);
  for (const style of ['shaker', 'profiled', 'rail', 'fluted']) {
    const list = drawn(t, finished(preset('sideboard'), VENEER, { fronts: { ...preset('sideboard').fronts, style } }), VENEER).list();
    assert.equal(list.length, 7, style);
    assert.ok(list.every(f => f.mesh.geometry.type !== plain[0].mesh.geometry.type), `${style} is drawn as itself, not as a plain front`);
    assert.equal(runsOn(list, 3), 8, style);
  }
});

test('a face wider than the scan starts again from another place of it at a gap, never turned back', t => {
  const doors = drawn(t, finished({ ...createEditorState(PLATFORM_STUDIO), ...wardrobe }, OAK), OAK).list(), across = scanMapping(getDecor(PLATFORM_STUDIO, OAK)).sizeCm[1];
  assert.ok(doors.at(-1).x1 - doors[0].x0 > across, 'the doors are wider than the scan together');
  for (const d of doors) {
    const [from, to] = [d.x0, d.x1].map(x => d.at(x, 50)[0]);
    assert.ok(from > -1e-3 && to < across + 1e-3, `a door lies on the scan: ${from} to ${to}`);
    near(to - from, d.x1 - d.x0, 'and runs the way the others do');
  }
  // Alone: three stretches of 50 on a scan of 130, the third from another place of it.
  const laid = onScan([[0, 50], [50.2, 100.2], [100.4, 150.4]], 130, .5);
  near(laid[1], laid[0] + 50.2, 'the second runs on');
  assert.ok(laid[2] >= 0 && laid[2] <= 80 && Math.abs(laid[2] - laid[0]) > 5, `the third starts elsewhere: ${laid}`);
  // Fronts one over another across the same stretch stay together; a front larger than the scan runs on over its edge.
  const stacked = onScan([[0, 60], [0, 29], [31, 60], [60.2, 120], [120.2, 180]], 130, 0);
  assert.deepEqual(stacked.slice(0, 4), [0, 0, 31, 60.2]);
  assert.deepEqual(onScan([[0, 150], [150.2, 200]], 130, .5), [65, 65 + 150.2]);
  // Along the grain the lines run on, whatever the length.
  assert.deepEqual(onScan([[0, 50], [50.2, 100.2], [100.4, 150.4]], 130, .5, true), [65, 65 + 50.2, 65 + 100.4]);
});

test('a front cut on its own keeps the texture it had', t => {
  /** A box front as it was drawn before: at its own place on the scan, from where it stands. */
  const alone = f => {
    const { width, height, depth } = f.mesh.geometry.parameters, p = f.mesh.position, data = f.mesh.material.userData;
    const old = boardUVs(boardBox(width, height, depth), boardSeed(p.x, p.y, p.z), data.grainDirection, data.boardMapping);
    assert.deepEqual([...f.mesh.geometry.attributes.uv.array], [...old.attributes.uv.array]);
  };
  const single = drawn(t, finished({ ...createEditorState(PLATFORM_STUDIO), ...wardrobe, w: 50, n: 1, wt: [1], secs: [[]] }, OAK), OAK).list();
  assert.equal(single.length, 1);
  alone(single[0]);
  // A decor with no grain has no figure to run on.
  const plain = drawn(t, finished(preset('chest'), PLAIN), PLAIN).list();
  assert.equal(plain.length, 4);
  plain.forEach(alone);
  // A drawer in a decor of its own leaves the panel; the others still run on to one another.
  const chest = preset('chest'), bay = chest.secs.findIndex(items => items.length), own = { ...chest, secs: chest.secs.map((items, i) => i === bay ? items.map((it, j) => j === 1 ? { ...it, decor: SONOMA } : it) : items) };
  const mixed = drawn(t, finished(own, OAK), OAK), rest = mixed.list(), other = fronts(mixed.renderState, SONOMA).filter(f => f.x1 - f.x0 > 70);
  assert.equal(rest.length, 3);
  alone(other.reduce((a, b) => a.mesh.getWorldPosition(new THREE.Vector3()).z > b.mesh.getWorldPosition(new THREE.Vector3()).z ? a : b));
  assert.equal(runsOn(rest), 1, 'the two over it');
});

test('a rebuild draws the same figure from the same buffers', t => {
  const state = finished(preset('sideboard'), OAK), f = drawn(t, state, OAK), first = f.list();
  // The same widths under other shares: the piece is built again, nothing in it moves.
  f.model.scene.wardrobes[0].state = { ...state, wt: state.wt.map(w => w * 2) };
  f.renderer.build();
  const again = f.list();
  assert.ok(again.every((q, i) => q.mesh !== first[i].mesh), 'the piece was built again');
  assert.deepEqual(again.map(q => q.mesh.geometry.uuid), first.map(q => q.mesh.geometry.uuid));
});

test('Make draws every upright board in the size of its decor\'s scan, the grain the way the scan has it', () => {
  for (const decor of [OAK, KRONO, SONOMA]) {
    const list = made({ ...finished(preset('chest'), decor), materials: { ...defaultMaterials('White'), carcassDecorId: decor, frontDecorId: decor } }, decor, p => p.boards.every(b => b.y1 - b.y0 > 10));
    assert.ok(list.length > 6, `${list.length} boards`);
    for (const b of list) for (const axis of [0, 1]) near(Math.abs(b.at(10, 10)[axis] - b.at(0, 0)[axis]), 10, `${decor}, 10 cm along the board`, .02);
  }
});

test('it runs on in Make too, on the same place of the scan as in the editor', t => {
  for (const [id, gaps] of [['chest', 3], ['sideboard', 8]]) for (const decor of [OAK, KRONO]) {
    const design = finished(preset(id), decor), shown = drawn(t, design, decor).list(), list = made(design, decor, p => p.stock === 'front' || p.stock === 'door');
    assert.equal(runsOn(list, id === 'chest' ? 1 : 2), gaps, `${id}, ${decor}`);
    list.forEach((b, i) => { for (const axis of [0, 1]) near(b.at(b.x0, b.y0)[axis], shown[i].at(shown[i].x0, shown[i].y0)[axis], 'the same place'); });
  }
});
