import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { hingeStations, resolveHinge, staggerHingeStations } from '../../src/furniture/domain/wardrobe/hinges';
import { DEFAULT_HINGE, HINGES, HINGE_KINDS, HINGE_SOURCE, hinge, hingesCarrying, hingesFor, type HingeDef } from '../../src/furniture/domain/wardrobe/hinge-rules';
import { cabinetDoorLeaves } from '../../src/furniture/domain/wardrobe/door-layout';
import { leafHingeCount } from '../../src/furniture/domain/wardrobe/door-leaf';
import { leafClamped, leafKg } from '../../src/furniture/domain/wardrobe/door-fit';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { buildModel } from '../../src/checks/domain/build-model';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { makePiece } from '../../src/build/domain/make-parts';
import { frontsProblems, leafKey } from '../../src/furniture/domain/wardrobe/front-styles';
import type { EditorState } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const platform = studioContext(platformCatalog());

/** The hinge catalogue: every kind walked through every field, and the hardware list and Make agreeing on what each door
 * hangs on. A failure names the kind and the step. */

const defs = HINGES as readonly HingeDef[];

test('hinges · keys, names and sizes are unique and every field is sensible', () => {
  for (const field of ['key', 'name', 'size'] as const) assert.equal(new Set(defs.map(h => h[field])).size, defs.length, `${field}s are unique`);
  for (const h of defs) {
    assert.match(h.key, /^[a-z]+$/, `${h.key}: one lowercase word, it is saved in projects`);
    assert.ok(h.angle >= 90 && h.angle <= 180, `${h.key}: opening angle`);
    assert.ok(h.use.length > 0, `${h.key}: says where it is used`);
    assert.ok(h.loadKg > 0, `${h.key}: load per hinge`);
    assert.ok(h.plate.pitch === 32 && h.plate.line === 37, `${h.key}: plate on the System 32 line (D5)`);
    if (h.cup) assert.ok(h.cup.d === 35 && h.cup.fromEdge === 22.5 && h.cup.depth > 0 && h.cup.depth < 18, `${h.key}: 35 mm cup 22.5 mm from the edge (D5)`);
    else assert.equal(h.key, 'glass', `${h.key}: only the glass clamp has no cup`);
    assert.equal(hinge(PLATFORM_STUDIO, h.key), h);
  }
  // B87: an unknown id throws, never the first hinge instead.
  assert.throws(() => hinge(PLATFORM_STUDIO, undefined), { message: 'Unknown hinge: undefined' });
  assert.throws(() => hinge(PLATFORM_STUDIO, 'b:joinery:blum-110'), { message: 'Unknown hinge: b:joinery:blum-110' });
  assert.equal(hinge(PLATFORM_STUDIO, DEFAULT_HINGE).key, DEFAULT_HINGE);
  assert.match(HINGE_SOURCE, /common practice; check the maker's template/);
});

test('hinges · the default is today\'s 110° hinge', () => {
  const h = hinge(PLATFORM_STUDIO, DEFAULT_HINGE);
  assert.deepEqual([h.name, h.size, h.angle, h.cup?.d, h.cup?.depth], ['Concealed hinge, 110°', '110°', 110, 35, 13]);
});

test('hinges · one rule counts and places them', () => {
  assert.deepEqual([900, 901, 1600, 1601, 2000, 2001].map(hingesFor), [2, 3, 3, 4, 4, 5]);
  assert.deepEqual(hingeStations(80), [10, 70]);
  const definitions = execSync("git grep -n -E '(const|function) hingesFor' -- src", { encoding: 'utf8' }).trim().split('\n');
  assert.equal(definitions.length, 1, 'one definition of hingesFor:\n' + definitions.join('\n'));
});

function wardrobe(kind?: string): EditorState {
  const s = createEditorState(platform);
  Object.assign(s, { w: 200, n: 2, wt: [1, 1, 1, 1, 1, 1], doors: 'hinged', secs: [[], [], [], [], [], []] });
  if (kind) s.fronts = { leaves: Object.fromEntries([0, 1].map(b => [leafKey(b, 0), { hingeKind: kind as never }])) };
  return s;
}

test('hinges · for every kind, the hardware list and Make agree on how many and which', () => {
  for (const kind of HINGE_KINDS) {
    const s = wardrobe(kind), input = { pieces: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, design: s }] }, h = hinge(PLATFORM_STUDIO, kind);
    const listed = hardwareList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, input)).flatMap(t => t.rows).filter(r => /hinge/i.test(r[0]!));
    assert.deepEqual(listed.map(r => r[0]), [h.name], `${kind}: the hardware list names it`);
    const made = makePiece(PLATFORM_STUDIO, input, 1)!;
    const bought = made.buy.filter(b => b.kind === 'hinge');
    assert.deepEqual(bought.map(b => [b.size, b.qty]), [[h.size, Number(listed[0]![2])]], `${kind}: Make buys as many, of the same kind`);
    const cups = made.holes.filter(x => x.kind === 'cup');
    assert.equal(cups.length, h.cup ? Number(listed[0]![2]) : 0, `${kind}: a cup per hinge, none in glass`);
    for (const c of cups) assert.deepEqual([c.d, c.depth], [h.cup!.d, h.cup!.depth], `${kind}: cup size`);
    assert.deepEqual(made.findings, [], `${kind}: nothing drilled runs into anything`);
  }
});

test('hinges · a door takes as many as its height asks for and as many as carry its weight, never closer than they fit', () => {
  // A light door: its height alone.
  assert.deepEqual([900, 1600, 2000, 2400].map(mm => hingesCarrying(mm, 1, 4)), [2, 3, 4, 5]);
  // By weight: 20 kg hangs on five 4 kg hinges, a little more takes a sixth; five 5 kg hinges carry 25.
  assert.deepEqual([hingesCarrying(2400, 20, 4), hingesCarrying(2400, 20.1, 4), hingesCarrying(2400, 25, 5), hingesCarrying(900, 12, 4)], [5, 6, 5, 3]);
  // Never more than fit along the edge, 10 cm in from each end and 8 cm apart: a 400 mm door has room for three.
  assert.equal(hingesCarrying(400, 100, 4), 3);
  assert.equal(hingesCarrying(2400, 20, 0), 5, 'a hinge with no rating is counted by height');
  assert.deepEqual(hingeStations(240, 6), [10, 54, 98, 142, 186, 230]);

  // On a piece: every leaf's count is the one Make drills and buys, and what the engine weighs is within the rating.
  const MIRROR = 'agc-glass-mirox-silver-mnge';
  const cases: [string, EditorState][] = [['chipboard', wardrobe()], ['a mirror leaf', Object.assign(wardrobe(), { fronts: { leaves: { '0.0.0': { decor: MIRROR } } } })],
    ['26 mm fronts', Object.assign(wardrobe(), { frontThickness: 2.6 })], ['low and wide', Object.assign(wardrobe(), { h: 90, frontThickness: 2.6 })]];
  for (const [name, s] of cases) {
    const input = { pieces: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, design: s }] }, made = makePiece(PLATFORM_STUDIO, input, 1)!;
    const doors = made.boards.map((b, i) => ({ b, i })).filter(({ b }) => b.stock === 'door').sort((a, b) => a.b.x0 - b.b.x0);
    const leaves = cabinetDoorLeaves(PLATFORM_STUDIO, s, createWardrobeGeometry(PLATFORM_STUDIO, () => s).widths()).sort((a, b) => a.x0 - b.x0);
    assert.equal(doors.length, leaves.length, name);
    const loads = buildModel(PLATFORM_STUDIO, input).pieces[0]!.loads.filter(l => l.kind === 'hinge-load');
    assert.equal(loads.length, doors.length, `${name}: every door is weighed`);
    leaves.forEach((leaf, k) => {
      const { b, i } = doors[k]!, kind = resolveHinge(PLATFORM_STUDIO, leaf, s, leafClamped(PLATFORM_STUDIO, s, leaf)), length = b.y1 - b.y0;
      const count = leafHingeCount(PLATFORM_STUDIO, s, leaf, kind, length), kg = leafKg(PLATFORM_STUDIO, s, leaf, length);
      assert.ok(Number.isFinite(kg) && kg > 0, `${name}: leaf ${k} weighs ${kg} kg`);
      assert.equal(count, hingesCarrying(Math.round(length * 10), kg, kind.loadKg), `${name}: leaf ${k}`);
      assert.equal(made.holes.filter(h => h.board === i && h.kind === 'cup').length, count, `${name}: leaf ${k} takes ${count} cups`);
      const load = loads.find(l => l.board === i)!;
      assert.ok(Math.abs(load.measured - kg) < 1e-6, `${name}: the engine weighs leaf ${k} as the count does (${load.measured} against ${kg})`);
      assert.ok(load.utilisation <= 1 + 1e-9, `${name}: leaf ${k} is carried (${Math.round(load.utilisation * 100)}%)`);
    });
    assert.equal(made.buy.filter(x => x.kind === 'hinge').reduce((n, x) => n + x.qty, 0), made.holes.filter(h => h.kind === 'cup').length, `${name}: as many bought as bored`);
  }
});

test('hinges · a glass door takes the clamp hinge unless one is set; an unknown kind is refused', () => {
  const glass = wardrobe();
  glass.doors = 'glass';
  glass.materials = { ...glass.materials!, frontDecorId: 'agc-glass-planibel-grey-float' };
  const input = { pieces: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, design: glass }] };
  assert.ok(hardwareList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, input)).flatMap(t => t.rows).some(r => r[0] === hinge(PLATFORM_STUDIO, 'glass').name));
  assert.match(frontsProblems(platformStudio(), { leaves: { '0.0': { hingeKind: 'piano' as never } } }, undefined).join(), /unknown hinge "piano": use standard, wide/);
});

test('a short door whose top plate meets the next door\'s on the same upright moves its other hinge to make room', () => {
  // A 27.7 cm door over the top of a bay, beside a full-height door hinged on the other face of the same partition,
  // whose top plate is at 207.9 cm: the screws keep 5 mm clear of it. Stepping its lower hinge first left the upper
  // one nowhere clear 6.4 cm away, and it stayed on the other door's plate (200 cm sloped Auto design, confirmat).
  const pitch = 3.2, other = 207.9, base = 190.2, top = 217.9;
  const isClear = (y: number) => y >= base + 3 && y <= top - 3 && y + pitch / 2 <= top - 2 && Math.abs(y - other) >= pitch + .5;
  const ys = staggerHingeStations(base, top, [[25.9, 27.7]], pitch, isClear, 2);
  assert.equal(ys.length, 2);
  for (const y of ys) assert.ok(isClear(y), `${y} clear of the other door's plate`);
  assert.ok(Math.abs(ys[0]! - ys[1]!) >= 2 * pitch, 'its own hinges a System 32 step apart');
});
