import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { moveWall, splitWall } from '../../src/room/domain/studio-edit';
import { ceilingAt, ceilingFrame, ceilingProblems, moveCeilingPoint, reshapeCeilingPoint, splitCeilingPanel } from '../../src/room/domain/studio-ceiling';
import { studioProblems } from '../../src/room/domain/studio-validation';
import { wallLine, type Studio } from '../../src/design/domain/studio/studio';

const room = (): Studio => ({ ...rectangleStudio(400, 250), ceilings: [{ id: 'k1', wall: 'w1', run: 'along', depth: 80,
  profile: [{ t: 30, y: 220 }, { t: 100, y: 220 }, { t: 100, y: 160 }, { t: 103, y: 160 }, { t: 370, y: 240 }] }] });

test('dividing a vertical face preserves its surface and rejects a fold back or duplicate point', () => {
  const divided = splitCeilingPanel(room(), 'k1', 1, undefined, .314159)!;
  const c = divided.ceilings![0]!;
  assert.deepEqual(ceilingProblems(divided, c), []);
  assert.equal(c.profile[2]!.t, 100);
  assert.ok(Math.abs(c.profile[2]!.y - (220 - 60 * .314159)) < 1e-8);
  const folded = moveCeilingPoint(divided, 'k1', 2, 100, 230)!;
  assert.match(ceilingProblems(folded, folded.ceilings![0]!).join(), /folds back/);
  const duplicate = moveCeilingPoint(divided, 'k1', 2, 100, 220)!;
  assert.match(ceilingProblems(duplicate, duplicate.ceilings![0]!).join(), /points meet/);
});

test('moving a step preserves its vertical face and leaves unrelated corners and thickness alone', () => {
  const studio = room(), next = reshapeCeilingPoint(studio, 'k1', 2, 90, 150)!;
  assert.deepEqual(next.ceilings![0]!.profile.slice(1, 3), [{ t: 90, y: 220 }, { t: 90, y: 150 }]);
  for (const k of [0, 3, 4]) assert.deepEqual(next.ceilings![0]!.profile[k], studio.ceilings![0]!.profile[k]);
  assert.deepEqual(next.walls, studio.walls);
  assert.deepEqual(studioProblems(PLATFORM_STUDIO, next), []);
});

test('pushing an oblique wall keeps adjoining walls on their original lines', () => {
  const base = rectangleStudio(400, 250);
  const studio = { ...base, corners: base.corners.map((c, k) => k === 1 ? { ...c, x: c.x - 80 } : c) };
  const next = moveWall(PLATFORM_STUDIO, studio, 'w1', 20)!;
  for (const id of ['w1', 'w2', 'w4']) {
    const w = studio.walls.find(w => w.id === id)!, a = wallLine(studio, w)!, b = wallLine(next, w)!;
    assert.ok(Math.abs(a.ux * b.uz - a.uz * b.ux) < .0005, id + ' stays parallel');
    assert.equal(next.walls.find(x => x.id === id)!.thickness, w.thickness);
  }
  assert.deepEqual(studioProblems(PLATFORM_STUDIO, next), []);
});

for (const run of ['along', 'across'] as const) test(`wall split preserves the full ${run} ceiling surface and unique identities`, () => {
  const base = room(), studio = run === 'along' ? base : { ...base, ceilings: [{ ...base.ceilings![0]!, run, depth: 180,
    profile: [{ t: 0, y: 140 }, { t: 180, y: 260 }] }] };
  const next = splitWall(PLATFORM_STUDIO, studio, 'w1', 200.12345)!;
  assert.equal(next.ceilings!.length, 2);
  assert.equal(new Set(next.ceilings!.map(c => c.id)).size, 2);
  assert.deepEqual(studioProblems(PLATFORM_STUDIO, next), []);
  const fr = ceilingFrame(studio, studio.ceilings![0]!)!;
  for (let s = 35; s < 370; s += 3) for (const d of [5, 35, 75]) {
    const p = fr.at(s, d);
    assert.ok(Math.abs(ceilingAt(next, p) - ceilingAt(studio, p)) < 1e-6);
  }
});

test('shortening a wall trims a slope at its actual height instead of making a vertical spike', () => {
  const studio = { ...room(), ceilings: [{ ...room().ceilings![0]!, profile: [{ t: 30, y: 120 }, { t: 370, y: 240 }] }] };
  const next = moveWall(PLATFORM_STUDIO, studio, 'w2', 100)!;
  const before = studio.ceilings![0]!, after = next.ceilings![0]!;
  const end = after.profile.at(-1)!;
  assert.ok(end.t < before.profile.at(-1)!.t);
  assert.ok(Math.abs(end.y - (120 + (end.t - 30) * 120 / 340)) < 1e-8);
  assert.deepEqual(studioProblems(PLATFORM_STUDIO, next), []);
});
