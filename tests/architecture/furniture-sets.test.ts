import '../helpers/install-platform';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER } from './platform-offer';
import { buildFromSpec } from '../../src/application/spec/build-from-spec';
import { setSizes } from '../../src/application/spec/build-spec-sets';
import { parseDesignSpec } from '../../src/infrastructure/serialization/design-spec-codec';
import { platformKnownItems } from '../../src/domain/catalog/known-items';
import { projectToScene } from '../../src/application/projects/editor-mapper';
import { makeReport } from '../../src/application/spec/make-report';
import { describeScene } from '../../src/application/spec/describe-scene';
import { FURNITURE_SETS } from '../../src/domain/sets/furniture-sets';
import { layoutSet, legRange } from '../../src/domain/sets/set-layout';
import type { FurnitureSet } from '../../src/domain/sets/furniture-set';

/** Furniture sets: laid out in their own frame, placed whole with the editor's own commands, every piece built. */

const build = (spec: object) => buildFromSpec(parseDesignSpec({ specVersion: 1, ...spec }, platformKnownItems()), 'p', { offer: PLATFORM_OFFER });
/** A room large enough for any set, its first leg against wall 1. */
const ROOM = { width: 520, depth: 420 };

for (const set of FURNITURE_SETS as readonly FurnitureSet[]) {
  test(`${set.id}: laid out with no two pieces of a row overlapping`, () => {
    const layout = layoutSet(set, setSizes(PLATFORM_OFFER));
    assert.ok(layout.ok, JSON.stringify(!layout.ok && layout.problems));
    for (const row of ['floor', 'wall'] as const) {
      const pieces = layout.pieces.filter(p => p.row === row);
      for (const a of pieces) for (const b of pieces) {
        if (a === b) continue;
        const ax = a.turn % 180 === 0 ? a.w : a.d, az = a.turn % 180 === 0 ? a.d : a.w;
        const bx = b.turn % 180 === 0 ? b.w : b.d, bz = b.turn % 180 === 0 ? b.d : b.w;
        const overlap = Math.min(a.x + ax / 2, b.x + bx / 2) - Math.max(a.x - ax / 2, b.x - bx / 2) > .05
          && Math.min(a.z + az / 2, b.z + bz / 2) - Math.max(a.z - az / 2, b.z - bz / 2) > .05;
        assert.ok(!overlap, `${a.path} overlaps ${b.path}`);
      }
    }
  });

  test(`${set.id}: built against a wall and on the open floor, every piece buildable`, () => {
    for (const where of [{ room: ROOM, sets: [{ set: set.id, against: 1, from: 0 }] }, { sets: [{ set: set.id }] }]) {
      const built = build(where);
      assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
      const scene = projectToScene(built.project)!;
      const expected = set.legs.reduce((n, leg) => n + leg.floor.length + (leg.tops?.length ?? 0) + (leg.wall?.length ?? 0), 0);
      assert.equal(describeScene(scene).wardrobes.length, expected, 'every piece stands');
      const made = makeReport(scene);
      for (const piece of made.pieces) assert.ok(piece.buildable, `${piece.name}: ${JSON.stringify(piece.defects)}`);
    }
  });
}

test('a leg takes a length within its pieces\' widths, flex pieces sharing it, and refuses one outside', () => {
  const set = FURNITURE_SETS.find(s => s.id === 'kitchen-straight')! as FurnitureSet, sizes = setSizes(PLATFORM_OFFER);
  const [lo, hi] = legRange(set.legs[0]!, sizes) as [number, number];
  const longer = layoutSet(set, sizes, [lo + 30]);
  assert.ok(longer.ok);
  assert.equal(longer.lengths[0], lo + 30);
  const refused = layoutSet(set, sizes, [hi + 1]);
  assert.ok(!refused.ok);
  assert.match(refused.problems[0]!.message, /This leg is/);
});

test('a set against a wall fills it, and a set at a place stands there', () => {
  const filled = build({ room: { width: 400, depth: 300 }, sets: [{ set: 'kitchen-straight', against: 1, from: 0, fill: true }] });
  assert.ok(filled.ok, JSON.stringify(!filled.ok && filled.problems));
  const run = describeScene(projectToScene(filled.project)!).wardrobes.filter(w => w.kind === 'kitchen:base' || w.kind === 'kitchen:tall');
  assert.equal(Math.round(run.reduce((n, w) => n + w.width, 0)), 400);
  const refused = build({ room: { width: 200, depth: 300 }, sets: [{ set: 'kitchen-straight', against: 1, from: 0 }] });
  assert.ok(!refused.ok);
  assert.match(refused.problems[0]!.path, /^sets\[0\]\.legs\[0\]/);
});

test('every room template builds: its room, and every set in it standing where it says, every piece buildable', async () => {
  const { ROOM_TEMPLATES } = await import('../../src/domain/rooms/room-templates');
  for (const template of ROOM_TEMPLATES) {
    const built = buildFromSpec(parseDesignSpec(template.spec, platformKnownItems()), 'p', { offer: PLATFORM_OFFER });
    assert.ok(built.ok, `${template.id}: ${JSON.stringify(!built.ok && built.problems)}`);
    const made = makeReport(projectToScene(built.project)!);
    for (const piece of made.pieces) assert.ok(piece.buildable, `${template.id} ${piece.name}: ${JSON.stringify(piece.defects)}`);
  }
});

test('a set or a room opens from a starter link only where it is offered and its feature is on', async () => {
  const { starterDesignFromUrl } = await import('../../src/domain/project/starter-design');
  const { buildStarterDesign } = await import('../../src/application/projects/build-starter-design');
  const url = (query: string) => new URL('https://furnidraw.com/editor/?' + query);
  assert.deepEqual(starterDesignFromUrl(url('starter=set&set=kitchen-l'), PLATFORM_OFFER), { kind: 'set', set: 'kitchen-l' });
  assert.deepEqual(starterDesignFromUrl(url('starter=room&room=kitchen-corner'), PLATFORM_OFFER), { kind: 'room', room: 'kitchen-corner' });
  assert.equal(starterDesignFromUrl(url('starter=set&set=nothing'), PLATFORM_OFFER), null, 'a set not offered');
  assert.equal(starterDesignFromUrl(url('starter=set&set=kitchen-l'), PLATFORM_OFFER, () => false), null, 'the feature off');
  assert.equal(starterDesignFromUrl(url('starter=room&room=kitchen-corner'), PLATFORM_OFFER, key => key === 'set'), null, 'rooms off, sets on');
  for (const set of FURNITURE_SETS) {
    const project = buildStarterDesign({ kind: 'set', set: set.id }, 'p', PLATFORM_OFFER);
    assert.ok(project, `${set.id} opens`);
    assert.ok(project.studio, `${set.id} opens in a room`);
    assert.equal(project.name, set.name);
  }
  const room = buildStarterDesign({ kind: 'room', room: 'kitchen-corner' }, 'p', PLATFORM_OFFER);
  assert.ok(room && room.wardrobes.length > 5 && room.studio, 'the corner kitchen opens furnished');
});
