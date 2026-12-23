const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { roomRenderFixture } = require('./helpers/room-render-fixture.cjs');
const { doorFrontKey, slidingLeafKey } = require('../src/view-3d/presentation/front-motion-state.ts');
const { createFrontAnimation } = require('../src/view-3d/presentation/front-animation.ts');
const { createEditorState } = require('../src/furniture/application/projects/editor-state.ts');
const { studioContext } = require('../src/catalogue/domain/studio-context.ts');
const { platformCatalog } = require('../src/setup/domain/platform-catalog.ts');
const { placePieces } = require('../src/layout/domain/room-pieces.ts');
const { pieceBoards } = require('../src/furniture/domain/boards/piece-boards.ts');
const { boxDepth } = require('../src/furniture/domain/fit/solid.ts');
const { common, rectangle, signedArea } = require('../src/basics/domain/geometry/outline-overlap.ts');
const { frontMotions } = require('../src/build/domain/front-motions.ts');
const { PIECE_PRESETS } = require('../src/furniture/domain/piece-presets.ts');
const { createWardrobeGeometry } = require('../src/furniture/domain/geometry/wardrobe-geometry.js');
const { createKitchenDesign, KITCHEN_PRESETS } = require('../src/furniture/domain/kitchen/kitchen-design.ts');
const { setCabinetWidths, widestKitchenWidth } = require('../src/furniture/domain/kitchen/kitchen-fit.ts');
const { kitchenUnit } = require('../src/design/domain/kitchen/kitchen-units.ts');
const { nothingChosen } = require('../src/editing/application/projects/editor-scene.ts');

/**
 * Every front and pull-out as the editor draws it is opened with Open / close and shut again: it opens, and it goes all
 * the way back. The fit proof (build/domain/fit/fit-proof.ts, run over every size by `npm run check:fit`) checks the piece as it
 * is made; this checks the 3D scene itself, with the handles on it, the pieces beside it and the room round it.
 *
 * `npm test` opens each kitchen unit and storage piece once, at the size it starts at: every kind of front is reached.
 * FRONTS=all (npm run check:ready-made) walks every width.
 */
const ALL = process.env.FRONTS === 'all', [AT, OF] = (process.env.SHARD ?? '0/1').split('/').map(Number);
const port = studioContext(platformCatalog());
const single = state => ({ wardrobes: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, state, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 });

const kitchen = () => KITCHEN_PRESETS.flatMap(p => {
  const at = createKitchenDesign(PLATFORM_STUDIO, p.unit, p.key), [lo, hi] = kitchenUnit(p.unit).sizes.w;
  const inside = createWardrobeGeometry(PLATFORM_STUDIO, () => at).widths();
  // Waste bins are bought in fixed widths: the editor offers only the cabinet widths one of them goes in.
  const most = Math.min(hi, widestKitchenWidth(PLATFORM_STUDIO, at, inside)), made = setCabinetWidths(PLATFORM_STUDIO, at, inside);
  return [...new Set(ALL ? [lo, 17, 18.2, 19, 20, 24, 30, 37.3, 45, 60, 75, 90, 120, hi] : [at.w])].filter(w => w >= lo && w <= most && (!made || made.some(m => w >= m.min && w <= m.max)))
    .map(w => [`${p.key} ${w} cm`, () => single({ ...structuredClone(createEditorState(port)), ...structuredClone(at), w })]);
});
const storage = () => PIECE_PRESETS.flatMap(p => (ALL ? [.8, 1, 1.25] : [1]).map(k => {
  const at = createEditorState(port, p.id);
  return [`${p.id} ${Math.round(at.w * k)} cm`, () => single({ ...structuredClone(at), w: Math.round(at.w * k) })];
}));

for (const [group, cases] of [['kitchen units', kitchen], ['storage pieces', storage]]) {
  if (process.env.GROUP && process.env.GROUP !== group) continue;
  test(`${group}: whatever opens shuts again`, t => {
    const f = roomRenderFixture(t, { wardrobes: 1 }), bad = [];
    for (const [name, scene] of cases().filter((_, i) => i % OF === AT)) bad.push(...openAndShut(f, name, scene()));
    assert.deepEqual(bad, []);
  });
}

const keyOf = (rs, p) => { const u = p.userData; return typeof u.leaf === 'string' ? doorFrontKey(u.wardrobe, u.leaf) : typeof u.sliding === 'number' ? doorFrontKey(u.wardrobe, slidingLeafKey(u.sliding)) : rs.frontMotion.itemKey(u.wardrobe, u.item, u.part); };
const round = p => p.userData.frontMotion.boxes.reduce((r, b) => ({ x0: Math.min(r.x0, b.x0), x1: Math.max(r.x1, b.x1), y0: Math.min(r.y0, b.y0), y1: Math.max(r.y1, b.y1) }), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity });
const covers = (door, p) => { const a = round(door), b = round(p); return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0; };

/** How far a front must open in its room: a drawer, a pull-out or a flap all the way; a door 75 degrees, since a wall may
 * meet its handle before it stands square (what stands behind it still has to come all the way out). */
const enough = p => { const m = p.userData.frontMotion.motion; return m.kind === 'swing' ? 75 / 180 * Math.PI / m.angle - .01 : .98; };

/** What the scene draws standing in something else while everything is shut: each moving part against the boards that stay,
 * the hinges, and the other moving parts of its piece. */
function overlaps(rs, name) {
  const placed = placePieces(PLATFORM_STUDIO, rs.frontScene), worst = new Map();
  for (const p of placed) {
    const boards = pieceBoards(PLATFORM_STUDIO, p, placed), motions = frontMotions(PLATFORM_STUDIO, p, placed, boards), { w, d } = p.design;
    const still = boards.flatMap((b, i) => motions[i] || b.form || b.sideOutline ? [] : [{ name: b.name, x0: b.x0 - w / 2, x1: b.x1 - w / 2, y0: b.y0, y1: b.y1, z0: b.z0 - d / 2, z1: b.z1 - d / 2,
      outline: b.outline?.map(q => ({ x: q.x - w / 2, y: q.y })) }]);
    const own = rs.pivots.filter(q => q.userData.wardrobe === p.id);
    const hinges = own.flatMap(q => (q.userData.hingeBoxes ?? []).map(b => ({ name: 'hinge', ...b })));
    own.forEach((q, i) => {
      const label = q.userData.leaf ? 'door' : q.userData.item?.k ?? 'front';
      const others = [...still, ...hinges, ...own.slice(i + 1).flatMap(o => o.userData.frontMotion.boxes.map(b => ({ name: o.userData.leaf ? 'door' : o.userData.item?.k ?? 'front', ...b })))];
      for (const a of q.userData.frontMotion.boxes) for (const b of others) {
        let deep = boxDepth(a, b);
        if (deep <= .05) continue;
        if (b.outline) { const over = common(b.outline, rectangle(a)); if (over.length < 3 || Math.abs(signedArea(over)) < .05) continue; }
        const key = `${name}: ${label} stands in the ${b.name.toLowerCase()}`;
        worst.set(key, Math.max(worst.get(key) ?? 0, Math.round(deep * 100) / 10));
      }
    });
  }
  return [...worst].map(([key, deep]) => `${key} (${deep} mm)`);
}

/** Opens and shuts each piece of a scene, and says which of its fronts did not. */
function openAndShut(f, name, scene) {
  f.selectionState.change({ room: null });
  f.model.restore(JSON.stringify(scene));
  f.renderer.build();
  const rs = f.renderState, animate = createFrontAnimation(PLATFORM_STUDIO, rs.frontMotion), step = () => animate(rs.pivots, rs.frontScene, 1), bad = [];
  rs.frontMotion.reset();
  step();
  bad.push(...overlaps(rs, name));
  const which = p => { const u = p.userData; return u.leaf ?? (u.sliding !== undefined ? 'sliding ' + u.sliding : u.item?.k ?? 'front'); };
  const travel = () => rs.pivots.map(p => p.userData.frontMotion.travel);
  for (const w of scene.wardrobes) {
    if (!rs.frontMotion.toggleCabinet(w.id)) continue;
    step();
    const opened = travel(), still = [];
    rs.frontMotion.closeCabinet(w.id);
    step();
    const shut = travel();
    rs.pivots.forEach((p, i) => {
      if (p.userData.wardrobe !== w.id) return;
      const front = `${name}: ${w.name} ${w.state.w} cm, ${which(p)} (${p.userData.frontMotion.motion.kind})`;
      if (shut[i] > 1e-3) bad.push(`${front} stays ${Math.round(shut[i] * 100)}% open`);
      if (opened[i] < enough(p)) still.push([p, i, front]);
    });
    rs.frontMotion.reset();
    step();
    // With everything open at once an open door can stand in a neighbour's way: such a front opens by itself, or with the
    // doors it stands behind.
    for (const [p, i, front] of still) {
      const key = keyOf(rs, p), before = rs.pivots.filter(q => q !== p && q.userData.wardrobe === w.id && q.userData.frontMotion.motion.kind !== 'slide' && covers(q, p)).map(q => keyOf(rs, q));
      rs.frontMotion.start([...before, key], 1);
      step();
      if (travel()[i] < enough(p)) bad.push(`${front} opens only ${Math.round(travel()[i] * 100)}%`);
      rs.frontMotion.start([...before, key], 0);
      step();
      if (travel()[i] > 1e-3) bad.push(`${front} stays ${Math.round(travel()[i] * 100)}% open, opened by itself`);
      rs.frontMotion.reset();
      step();
    }
  }
  return bad;
}

test('one flat face as drawn: a sideboard\'s drawer fronts stand on its doors\' plane, each on the front of its own box, as they are cut', t => {
  const f = roomRenderFixture(t, { wardrobes: 1 }), at = createEditorState(port, 'sideboard'), mm = n => Math.round(n * 1000) / 100;
  f.selectionState.change({ room: null });
  f.model.restore(JSON.stringify(single(at)));
  f.renderer.build();
  // Each moving part's boards seen from above, from the carcass's front edge: what is thicker than a handle's bar and wide.
  const boards = p => p.userData.frontMotion.boxes.filter(b => b.x1 - b.x0 > 20 && b.y1 - b.y0 > 10 && b.z1 - b.z0 < 3).map(b => [mm(b.z0 - at.d / 2), mm(b.z1 - at.d / 2)]).filter(b => b[1] > -30);
  const drawers = f.renderState.pivots.filter(p => p.userData.item?.k === 'drawer'), doors = f.renderState.pivots.filter(p => p.userData.leaf);
  assert.ok(drawers.length === 3 && doors.length === 4);
  for (const d of doors) assert.deepEqual(boards(d), [[3, 21]]);
  for (const d of drawers) assert.deepEqual(boards(d).sort((a, b) => a[0] - b[0]), [[-15, 3], [3, 21]], 'its box front, then its front');
});
