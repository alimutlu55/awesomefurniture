// The view cutaway (room/domain/view-cutaway.ts) held to its promises from every side: the camera walked round a
// furnished room at every height and distance, with each piece chosen in turn. Written against the promises, not the
// code: the crossing test here is its own (points sampled along the sight line).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { wallLine, type Studio } from '../../src/design/domain/studio/studio';
import { viewCutaway, type CutawayView, type ViewBody, type ViewPoint } from '../../src/room/domain/view-cutaway';

const ref = (id: string, family = 'cabinet') => ({ family, id });
function against(studio: Studio, wallId: string, along: number, id: string, size: Partial<ViewBody> = {}): ViewBody {
  const w = studio.walls.find(x => x.id === wallId)!, line = wallLine(studio, w)!, depth = size.depth ?? 58, out = w.thickness / 2 + depth / 2;
  return { key: ref(id), x: line.a.x + line.ux * along + line.nx * out, z: line.a.z + line.uz * along + line.nz * out, y: 0, angle: line.angle,
    width: 60, depth, height: 86, blocks: true, ...size };
}
const free = (id: string, x: number, z: number, size: Partial<ViewBody> = {}): ViewBody =>
  ({ key: ref(id), x, z, y: 0, angle: 0, width: 60, depth: 58, height: 86, blocks: true, ...size });

/** Every piece here stands square to the room, so its footprint is its width and depth, swapped on a quarter turn. */
function inPiece(b: ViewBody, p: ViewPoint, shrink: number) {
  const quarter = Math.round(b.angle / 90) % 2 !== 0, hx = (quarter ? b.depth : b.width) / 2 - shrink, hz = (quarter ? b.width : b.depth) / 2 - shrink;
  return Math.abs(p.x - b.x) <= hx && Math.abs(p.z - b.z) <= hz && p.y >= b.y + shrink && p.y <= b.y + b.height - shrink;
}
function inWall(studio: Studio, id: string, p: ViewPoint, shrink: number) {
  const w = studio.walls.find(x => x.id === id)!, line = wallLine(studio, w)!, along = (p.x - line.a.x) * line.ux + (p.z - line.a.z) * line.uz, off = (p.x - line.a.x) * line.nx + (p.z - line.a.z) * line.nz;
  return along >= shrink && along <= line.length - shrink && Math.abs(off) <= w.thickness / 2 - shrink && p.y >= 0 && p.y <= w.height - shrink;
}
const along = (a: ViewPoint, b: ViewPoint, steps = 800) => Array.from({ length: steps - 1 }, (_, i) => { const t = (i + 1) / steps; return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }; });
const middle = (b: ViewBody): ViewPoint => ({ x: b.x, y: b.y + b.height / 2, z: b.z });
/** A piece off the floor rests on the solid piece right under it (a piece on the floor stands on the floor, rug or not). */
const rests = (top: ViewBody, on: ViewBody) => top.y > 0 && on.blocks && Math.abs(top.y - (on.y + on.height)) <= 8 && Math.abs(top.x - on.x) < on.width / 2 && Math.abs(top.z - on.z) < on.depth / 2;

/** Camera places round a point: every 15° of bearing, from nearly level to nearly overhead, inside the room and far from it. */
function* eyes(cx: number, cz: number): Generator<ViewPoint & { label: string }> {
  for (const far of [140, 520, 1300]) for (const up of [3, 15, 35, 60, 88]) for (let turn = 0; turn < 360; turn += 15) {
    const e = up * Math.PI / 180, t = turn * Math.PI / 180, flat = far * Math.cos(e);
    yield { x: cx + flat * Math.sin(t), y: Math.max(8, far * Math.sin(e)), z: cz + flat * Math.cos(t), label: `${far} cm away, ${up}° up, bearing ${turn}°` };
  }
}

// 4 × 3.2 m, a kitchen round three walls with an island, a table and a rug: w1 at the back (z = 0), w2 right, w3 front, w4 left.
const room = rectangleStudio(400, 320);
const kitchen: ViewBody[] = [
  ...[30, 90, 150, 210].map((x, i) => against(room, 'w1', x, 'back' + i)),
  ...[30, 90, 150].map((x, i) => against(room, 'w1', x, 'backup' + i, { y: 140, height: 70, depth: 35 })),
  against(room, 'w1', 370, 'fridge', { height: 210 }),
  ...[100, 160, 220].map((x, i) => against(room, 'w4', x, 'left' + i)),
  ...[100, 160].map((x, i) => against(room, 'w4', x, 'leftup' + i, { y: 140, height: 70, depth: 35 })),
  ...[100, 160].map((x, i) => against(room, 'w2', x, 'right' + i)),
  against(room, 'w3', 200, 'dresser', { width: 120, height: 180, depth: 45 }),
  free('island', 0, 170, { width: 140, depth: 80, height: 90 }),
  free('hob', 0, 170, { y: 90, width: 58, depth: 50, height: 4 }),
  free('stool', 60, 240, { width: 40, depth: 40, height: 65 }),
  { ...free('rug', 0, 250, { width: 200, depth: 120, height: 1 }), blocks: false, key: ref('rug', 'furnishing') },
];
const byId = (id: string) => kitchen.find(b => b.key.id === id)!;

test('from every side, height and distance the chosen piece stays, with what it stands on and what stands on it', () => {
  for (const subject of kitchen) for (const eye of eyes(0, 160)) {
    const gone = viewCutaway(room, kitchen, { eye, subject: subject.key, focus: { x: 0, z: 160 } }).pieces.map(p => p.key.id);
    assert.ok(!gone.includes(subject.key.id), `${subject.key.id} chosen, ${eye.label}: it stepped aside`);
    for (const b of kitchen) if (rests(subject, b) || rests(b, subject)) assert.ok(!gone.includes(b.key.id), `${subject.key.id} chosen, ${eye.label}: ${b.key.id} of its stack stepped aside`);
  }
});

test('from every side the middle of the chosen piece is in clear sight: no piece left standing and no wall left tall is in the way', () => {
  let seen = 0;
  for (const subject of kitchen) for (const eye of eyes(0, 160)) {
    const cut = viewCutaway(room, kitchen, { eye, subject: subject.key, focus: { x: 0, z: 160 } }), gone = new Set(cut.pieces.map(p => p.key.id));
    const line = along(eye, middle(subject)), stack = (b: ViewBody) => b === subject || rests(subject, b) || rests(b, subject) || kitchen.some(c => (rests(b, c) && !gone.has(c.key.id)));
    for (const b of kitchen) if (b.blocks && !gone.has(b.key.id) && !stack(b)) {
      assert.ok(!line.some(p => inPiece(b, p, 3)), `${subject.key.id} chosen, ${eye.label}: ${b.key.id} still stands in the way`);
    }
    for (const w of room.walls) if (!cut.walls.includes(w.id)) assert.ok(!line.some(p => inWall(room, w.id, p, 1.5)), `${subject.key.id} chosen, ${eye.label}: wall ${w.id} still stands in the way`);
    seen++;
  }
  assert.ok(seen > 5000, `a real sweep: ${seen} views`);
});

test('what gives way is a real piece with a reason, once; a rug never does; nothing is asked twice and answered differently', () => {
  for (const subject of [undefined, byId('island'), byId('back1'), byId('leftup0')]) for (const eye of eyes(0, 160)) {
    const view: CutawayView = { eye, focus: { x: 0, z: 160 }, ...(subject ? { subject: subject.key } : {}) }, cut = viewCutaway(room, kitchen, view);
    const ids = cut.pieces.map(p => p.key.id);
    assert.equal(new Set(ids).size, ids.length, eye.label);
    assert.ok(ids.every(id => kitchen.some(b => b.key.id === id)) && cut.pieces.every(p => ['wall', 'sight', 'room', 'carried'].includes(p.why)), eye.label);
    assert.ok(!ids.includes('rug'), `${eye.label}: a rug covers nothing`);
    assert.ok(cut.walls.every(id => room.walls.some(w => w.id === id)) && new Set(cut.walls).size === cut.walls.length, eye.label);
    assert.deepEqual(viewCutaway(room, kitchen, view), cut, eye.label);
  }
});

test('with nothing chosen only what hangs or stands tall on a lowered wall gives way, and never a whole room of furniture', () => {
  for (const eye of eyes(0, 160)) {
    const cut = viewCutaway(room, kitchen, { eye, focus: { x: 0, z: 160 } });
    for (const p of cut.pieces) assert.ok(p.why === 'wall' || p.why === 'carried', `${eye.label}: ${p.key.id} gave way for "${p.why}"`);
    for (const p of cut.pieces) if (p.why === 'wall') { const b = byId(p.key.id); assert.ok(b.y > 0 || b.height > 110, `${eye.label}: the low ${p.key.id} gave way`); }
    assert.ok(cut.walls.length <= 2, `${eye.label}: a room of four walls shows at least two (${cut.walls})`);
    for (const id of ['island', 'hob', 'stool']) assert.ok(!cut.pieces.some(p => p.key.id === id), `${eye.label}: ${id} stands free of the walls`);
  }
});

test('from inside the room and from straight above no wall lowers', () => {
  for (const eye of eyes(0, 160)) {
    const inside = Math.abs(eye.x) < 190 && eye.z > 10 && eye.z < 310;
    if (inside) assert.deepEqual(viewCutaway(room, kitchen, { eye, focus: { x: 0, z: 160 } }).walls, [], eye.label);
  }
  assert.deepEqual(viewCutaway(room, kitchen, { eye: { x: 0, y: 1200, z: 160 }, focus: { x: 0, z: 160 } }), { walls: [], pieces: [] }, 'the plan from above shows everything');
  // Straight above a base unit, the wall unit over it is in the way and steps aside; nothing else does.
  const over = byId('back1');
  assert.deepEqual(viewCutaway(room, kitchen, { eye: { x: over.x, y: 1200, z: over.z }, subject: over.key }).pieces.map(p => p.key.id), ['backup1']);
});

test('turning the camera a little changes little: the walls change one at a time', () => {
  for (const up of [15, 35, 60]) {
    let before: readonly string[] | undefined;
    for (let turn = 0; turn <= 360; turn += 1) {
      const e = up * Math.PI / 180, t = turn * Math.PI / 180, flat = 900 * Math.cos(e);
      const walls = viewCutaway(room, kitchen, { eye: { x: flat * Math.sin(t), y: 900 * Math.sin(e), z: 160 + flat * Math.cos(t) }, focus: { x: 0, z: 160 } }).walls;
      if (before) assert.ok(walls.filter(w => !before!.includes(w)).length + before.filter(w => !walls.includes(w)).length <= 1, `${up}° up, bearing ${turn}°: ${before} became ${walls}`);
      before = walls;
    }
  }
});

// An L-shaped room: 4 × 4 m with the far right quarter taken out. l3 and l4 are the walls of the inner corner.
const points = [['p1', 0, 0], ['p2', 400, 0], ['p3', 400, 200], ['p4', 200, 200], ['p5', 200, 400], ['p6', 0, 400]] as const;
const sides = [['l1', 'p1', 'p2'], ['l2', 'p2', 'p3'], ['l3', 'p3', 'p4'], ['l4', 'p4', 'p5'], ['l5', 'p5', 'p6'], ['l6', 'p6', 'p1']] as const;
const ell: Studio = { template: 'custom', openings: [], corners: points.map(([id, x, z]) => ({ id, x, z })),
  walls: sides.map(([id, a, b]) => ({ id, a, b, thickness: 12, height: 260 })) } as Studio;

test('in a room that turns a corner, a wall the camera faces lowers when it stands between the camera and the chosen piece', () => {
  const chest = { ...free('chest', 100, 300), key: ref('chest') }, eye = { x: 600, y: 250, z: 50 };
  const none = viewCutaway(ell, [chest], { eye, focus: { x: 300, z: 100 } });
  assert.ok(none.walls.includes('l2') && !none.walls.includes('l3'), `aimed at the near leg, the inner wall the camera faces stands: ${none.walls}`);
  const chosen = viewCutaway(ell, [chest], { eye, subject: chest.key, focus: { x: 300, z: 100 } });
  assert.ok(chosen.walls.includes('l3'), `with the chest behind it chosen, it lowers: ${chosen.walls}`);
  assert.ok(!viewCutaway(ell, [chest], { eye, focus: { x: 100, z: 300 } }).walls.includes('l3'), 'aimed at the floor behind it with nothing chosen, it stands: walls do not follow a point nobody sees');
  assert.ok(!viewCutaway(ell, [chest], { eye, subject: chest.key, keep: 'l3' }).walls.includes('l3'), 'a wall kept for editing stands all the same');
});

test('in a room that turns a corner the chosen piece is in clear sight from every side', () => {
  const pieces = [free('chest', 100, 300), free('desk', 300, 100, { width: 120 }), against(ell, 'l3', 100, 'shelf', { y: 120, height: 80, depth: 30 }), against(ell, 'l6', 200, 'tall', { height: 220 })];
  for (const subject of pieces) for (const eye of eyes(150, 150)) {
    const cut = viewCutaway(ell, pieces, { eye, subject: subject.key, focus: { x: 150, z: 150 } }), gone = new Set(cut.pieces.map(p => p.key.id)), line = along(eye, middle(subject));
    assert.ok(!gone.has(subject.key.id), `${subject.key.id} chosen, ${eye.label}`);
    for (const b of pieces) if (b !== subject && !gone.has(b.key.id)) assert.ok(!line.some(p => inPiece(b, p, 3)), `${subject.key.id} chosen, ${eye.label}: ${b.key.id} still stands in the way`);
    for (const w of ell.walls) if (!cut.walls.includes(w.id)) assert.ok(!line.some(p => inWall(ell, w.id, p, 1.5)), `${subject.key.id} chosen, ${eye.label}: wall ${w.id} still stands in the way`);
  }
});

test('the rule is quick enough to run every frame', () => {
  const eye = { x: -700, y: 400, z: 500 }, started = performance.now();
  for (let i = 0; i < 2000; i++) viewCutaway(room, kitchen, { eye: { ...eye, x: eye.x + i * .1 }, subject: byId('island').key, focus: { x: 0, z: 160 } });
  const each = (performance.now() - started) / 2000;
  assert.ok(each < 1, `${each.toFixed(3)} ms a frame for ${kitchen.length} pieces`);
});
