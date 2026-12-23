import { readyMadeOffer } from '../../src/ideas/domain/ready-made-offer';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { specOffer } from '../../src/spec/application/spec-offer';
import { setPieces } from '../../src/spec/domain/sets/furniture-set';


const ROOM = { width: 520, depth: 420 };

test('a studio adds sets and rooms of its own: its pieces in them, its own sets in its rooms, each checked where it is written', () => {
  const profile = deserializeBusinessProfile(readFileSync('tests/fixtures/businesses/joinery.json', 'utf8'));
  const resolved = resolveCatalog(profile, { business: 'joinery', assets: '/businesses/joinery/' });
  assert.ok(resolved.ok, resolved.ok ? '' : JSON.stringify(resolved.problems));
  const offer = specOffer(resolved.catalog);
  const set = offer.furnitureSets.find(entry => entry.id === 'b:joinery:oak-chest-wall');
  assert.ok(set && set.layer === 'own', 'the own set is offered');
  assert.deepEqual(setPieces(set.item).map(({ piece }) => 'storage' in piece && piece.storage.piece), ['b:joinery:oak-chest', 'bookcase', 'b:joinery:oak-chest']);
  assert.equal(set.item.shape, 'straight', 'what it does not say is its base\'s');
  const room = readyMadeOffer(offer.studioCtx).roomTemplates.find(entry => entry.id === 'b:joinery:oak-living');
  assert.ok(room, 'the own room is offered');
  assert.equal(room.item.room, 'living');
  assert.deepEqual(room.item.spec.sets, [{ set: 'b:joinery:oak-chest-wall', against: 1, from: 0, fill: true }]);
  const built = buildFromSpec({ ...room.item.spec, name: room.label }, 'p', { offer });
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


test('a set a studio cannot build is not offered, and the build names what it lacks at the piece', () => {
  const resolved = resolveCatalog(deserializeBusinessProfile(readFileSync('tests/fixtures/businesses/minimal.json', 'utf8')), { business: 'minimal', assets: '/businesses/minimal/' });
  assert.ok(resolved.ok);
  const offer = specOffer(resolved.catalog);
  // minimal offers the regular shape alone: the under-stairs sets are its own wardrobes in the under-stairs shape.
  assert.ok(offer.studioCtx.offered('furniture-sets').some(entry => entry.id === 'under-stairs'), 'the studio states the set');
  assert.ok(!offer.furnitureSets.some(entry => entry.id === 'under-stairs'), 'but it is not shown');
  const built = buildFromSpec({ specVersion: 1, room: ROOM, sets: [{ set: 'under-stairs', against: 1, from: 0 }] } as never, 'p', { offer });
  assert.ok(!built.ok);
  assert.match(built.problems[0]!.path, /^sets\[0\]\.legs\[0\]\.floor\[\d+\]$/);
  assert.match(built.problems[0]!.message, /Under-stairs shape is not offered here/);
});
