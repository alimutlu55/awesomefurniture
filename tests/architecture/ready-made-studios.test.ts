import '../helpers/install-platform';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { buildFromSpec, specOffer } from '../../src/application/spec/build-from-spec';
import { whileAnswering } from '../../src/domain/catalog/installed-items';
import { platformKnownItems } from '../../src/domain/catalog/known-items';
import { FURNITURE_SETS } from '../../src/domain/sets/furniture-sets';
import { setPieces } from '../../src/domain/sets/furniture-set';
import { setLegsShapeProblems } from '../../src/domain/sets/set-shape';

/** Every set a studio offers builds under it, against a wall of a room large enough for it: the offer shows a set only
 * where nothing in it is refused (set-requirements.ts), so the build finds nothing missing either. The test studios each
 * time; furnidraw, which offers every set (as the platform, at its own sizes), with `npm run check:ready-made`. */
const ALL = process.env['READY_MADE'] === 'all';
const STUDIOS = [...(ALL ? ['businesses/furnidraw/profile.json'] : []),
  ...['joinery', 'kitchen-studio', 'minimal'].map(b => `tests/fixtures/businesses/${b}.json`)];
const ROOM = { width: 520, depth: 420 };

for (const file of STUDIOS) {
  const business = file.includes('/furnidraw/') ? 'furnidraw' : file.split('/').at(-1)!.replace('.json', '');
  test(`${business}: every offered furniture set builds`, () => {
    const resolved = resolveCatalog(deserializeBusinessProfile(readFileSync(file, 'utf8')), { business, assets: `/businesses/${business}/` });
    assert.ok(resolved.ok, resolved.ok ? '' : JSON.stringify(resolved.problems));
    const offer = specOffer(resolved.catalog);
    // The studio's own items answer every lookup the build reaches (its decors, its presets), as in its editor (B87).
    whileAnswering(offer.known, () => {
      // One set per studio proves the offer and the build agree; every set is `npm run check:ready-made`.
      for (const { id } of ALL ? offer.furnitureSets : offer.furnitureSets.slice(0, 1)) {
        const built = buildFromSpec({ specVersion: 1, room: ROOM, sets: [{ set: id, against: 1, from: 0 }] } as never, 'p', { offer });
        assert.ok(built.ok, `${id}: ${JSON.stringify(!built.ok && built.problems)}`);
      }
      // A studio's own rooms open as its editor opens one: built from the room's spec, its sets laid out in it.
      for (const { id, item, layer } of offer.roomTemplates) {
        if (layer !== 'own') continue;
        const built = buildFromSpec({ ...item.spec, name: id }, 'p', { offer });
        assert.ok(built.ok, `${id}: ${JSON.stringify(!built.ok && built.problems)}`);
      }
    });
  });
}

test('a studio adds sets and rooms of its own: its pieces in them, its own sets in its rooms, each checked where it is written', () => {
  const profile = deserializeBusinessProfile(readFileSync('tests/fixtures/businesses/joinery.json', 'utf8'));
  const resolved = resolveCatalog(profile, { business: 'joinery', assets: '/businesses/joinery/' });
  assert.ok(resolved.ok, resolved.ok ? '' : JSON.stringify(resolved.problems));
  const offer = specOffer(resolved.catalog);
  const set = offer.furnitureSets.find(entry => entry.id === 'b:joinery:oak-chest-wall');
  assert.ok(set && set.layer === 'own', 'the own set is offered');
  assert.deepEqual(setPieces(set.item).map(({ piece }) => 'storage' in piece && piece.storage.piece), ['b:joinery:oak-chest', 'bookcase', 'b:joinery:oak-chest']);
  assert.equal(set.item.shape, 'straight', 'what it does not say is its base\'s');
  const room = offer.roomTemplates.find(entry => entry.id === 'b:joinery:oak-living');
  assert.ok(room, 'the own room is offered');
  assert.equal(room.item.room, 'living');
  assert.deepEqual(room.item.spec.sets, [{ set: 'b:joinery:oak-chest-wall', against: 1, from: 0, fill: true }]);
  const built = whileAnswering(offer.known, () => buildFromSpec({ ...room.item.spec, name: room.label }, 'p', { offer }));
  assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
  assert.equal(built.project.wardrobes.length, 3, 'two oak chests and a bookcase');
  // Written wrong: a piece the studio does not have, a turn on the first leg, a worktop on open floor, a set no one has.
  const broken = structuredClone(profile) as unknown as { collections: Record<string, { own?: Record<string, unknown>[] }> };
  const own = broken.collections['furniture-sets']!.own![0]!;
  own['legs'] = [{ turn: 'left', floor: [{ open: [60, 90] }, { piece: { storage: { piece: 'no-such-piece', colour: 'red' } } }], tops: [{ piece: { kitchen: { unit: 'sink-top' } }, on: 0 }] }];
  broken.collections['room-templates']!.own![0]!['sets'] = [{ set: 'b:joinery:nothing' }];
  const refused = resolveCatalog(broken as never, { business: 'joinery', assets: '/businesses/joinery/' });
  assert.ok(!refused.ok);
  const paths = refused.problems.map(p => p.path);
  for (const path of ['legs[0].turn', 'legs[0].floor[1].piece.storage.piece', 'legs[0].floor[1].piece.storage.colour', 'legs[0].tops[0].on']) {
    assert.ok(paths.some(p => p.endsWith('furniture-sets.own[0].' + path)), `${path} in ${paths.join(', ')}`);
  }
  assert.ok(paths.some(p => p.endsWith('room-templates.own[0].sets[0].set')), paths.join(', '));
});

test('every platform set is written as an own set may be: the profile check accepts each one\'s legs', () => {
  const lookup = (collection: string, id: string) => !!platformKnownItems().get(collection, id);
  for (const set of FURNITURE_SETS) assert.deepEqual(setLegsShapeProblems(set.legs, 'legs', lookup), [], set.id);
});

test('a set a studio cannot build is not offered, and the build names what it lacks at the piece', () => {
  const resolved = resolveCatalog(deserializeBusinessProfile(readFileSync('tests/fixtures/businesses/minimal.json', 'utf8')), { business: 'minimal', assets: '/businesses/minimal/' });
  assert.ok(resolved.ok);
  const offer = specOffer(resolved.catalog);
  // minimal offers the regular shape alone: the under-stairs sets are its own wardrobes in the under-stairs shape.
  assert.ok(offer.port.offered('furniture-sets').some(entry => entry.id === 'under-stairs'), 'the studio states the set');
  assert.ok(!offer.furnitureSets.some(entry => entry.id === 'under-stairs'), 'but it is not shown');
  const built = whileAnswering(offer.known, () => buildFromSpec({ specVersion: 1, room: ROOM, sets: [{ set: 'under-stairs', against: 1, from: 0 }] } as never, 'p', { offer }));
  assert.ok(!built.ok);
  assert.match(built.problems[0]!.path, /^sets\[0\]\.legs\[0\]\.floor\[\d+\]$/);
  assert.match(built.problems[0]!.message, /Under-stairs shape is not offered here/);
});
