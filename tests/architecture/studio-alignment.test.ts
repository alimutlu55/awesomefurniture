import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStudio } from '../../src/design/domain/studio/studio-templates';
import { addCeiling } from '../../src/room/domain/studio-ceiling';
import { alignTo } from '../../src/basics/domain/geometry/alignment';
import { depthTargets, heightTargets, liftTargets, openingTargets } from '../../src/room/presentation/studio-align';

/** Openings and ceiling shapes line up with their neighbours while dragged, through the shared rule. */

test('an opening can share a centre, an edge, a sill or a top with another on its wall', () => {
  const room = createStudio('bedroom'), [a, b] = room.openings.filter((o, _, all) => all.some(x => x !== o && x.wall === o.wall));
  if (!a || !b) return;
  const { along, up } = openingTargets(room, a);
  assert.ok(along.some(t => Math.abs(t.v - b.offset) < .1), 'centre');
  assert.ok(along.some(t => Math.abs(t.v - (b.offset - b.width / 2 + a.width / 2)) < .1), 'left edge');
  assert.ok(up.some(t => Math.abs(t.v - b.sill) < .1), 'sill');
  assert.equal(alignTo(b.offset + 2, along, null, 5)?.v, Math.round(b.offset * 10) / 10);
  assert.equal(alignTo(b.offset + 20, along, null, 5)?.v === Math.round(b.offset * 10) / 10, false, 'out of reach');
});

test('a ceiling shape offers the depths and heights of the other shapes in the room', () => {
  let room = createStudio('bedroom');
  const wall = room.walls[0]!.id;
  room = addCeiling(room, wall, 'box')!;
  room = addCeiling(room, wall, 'box')!;
  const [first, second] = room.ceilings!;
  assert.ok(depthTargets(room, second!).some(t => Math.abs(t.v - first!.depth) < .1));
  assert.ok(heightTargets(room, second!).length > 0);
  assert.ok(liftTargets(second!, heightTargets(room, second!)).length > 0);
});

test('a wall moved lines its faces up with the faces of the other parallel walls', async () => {
  const { wallTargets } = await import('../../src/room/presentation/studio-drag');
  const { wallLine } = await import('../../src/design/domain/studio/studio');
  const room = createStudio('bedroom');
  let checked = 0;
  for (const w of room.walls) {
    const line = wallLine(room, w)!, targets = wallTargets(room, w);
    for (const o of room.walls) {
      const ol = wallLine(room, o)!;
      if (o.id === w.id || Math.abs(ol.ux * line.uz - ol.uz * line.ux) > 1e-3) continue;
      const p = (ol.a.x - line.a.x) * line.nx + (ol.a.z - line.a.z) * line.nz;
      if (Math.abs(p) < .05) continue;
      assert.ok(targets.some(t => t.label === 'Flush with wall' && Math.abs(t.v - (p + (o.thickness - w.thickness) / 2)) < 1e-6 || Math.abs(t.v - (p - (o.thickness - w.thickness) / 2)) < 1e-6), `${w.id} lines up with ${o.id}`);
      checked++;
    }
  }
  assert.ok(checked > 0, 'the bedroom has parallel walls');
});

test('a shape drawn on a wall offers the corners of the other shapes on that wall, and not its own', async () => {
  const { neighbourPoints } = await import('../../src/room/presentation/studio-align');
  const { surfaceProfile } = await import('../../src/room/domain/surface-profile');
  let room = createStudio('bedroom');
  const wall = room.walls[0]!.id;
  room = addCeiling(room, wall, 'box')!;
  const first = room.ceilings!.at(-1)!;
  const alone = neighbourPoints(room, surfaceProfile(room, { kind: 'ceiling', id: first.id })!, []);
  assert.ok(alone.every(p => p.y === 0 || p.y === room.walls[0]!.height), 'alone: adjoining wall floor and top, without the shape\'s own underside');
  room = addCeiling(room, wall, 'box')!;
  const second = room.ceilings!.at(-1)!, points = neighbourPoints(room, surfaceProfile(room, { kind: 'ceiling', id: second.id })!, []);
  for (const v of surfaceProfile(room, { kind: 'ceiling', id: first.id })!.points) assert.ok(points.some(p => Math.abs(p.x - v.x) < .1 && Math.abs(p.y - v.y) < .1), 'the other shape\'s corner');
});

test('a shape reaches to the edge of a shape on a perpendicular wall, and slides to line up with it', async () => {
  const { wallLine } = await import('../../src/design/domain/studio/studio');
  const alone = addCeiling(createStudio('bedroom'), createStudio('bedroom').walls[0]!.id, 'box')!;
  const first = alone.walls[0]!, line = wallLine(alone, first)!;
  const other = alone.walls.find(w => { const l = wallLine(alone, w)!; return Math.abs(l.ux * line.uz - l.uz * line.ux) > .99; })!;
  const both = addCeiling(alone, other.id, 'box')!, a = alone.ceilings![0]!;
  assert.ok(depthTargets(both, a).length > depthTargets(alone, a).length, 'the other wall\'s shape adds depths to reach');
  const { sideTargets } = await import('../../src/room/presentation/studio-align');
  assert.ok(sideTargets(both, a, []).length > sideTargets(alone, a, []).length, 'and lines to slide to');
});
