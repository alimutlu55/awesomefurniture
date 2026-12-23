import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { z } from 'zod';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { checkRetirement } from '../../src/setup/domain/retirement';
import { PIECE_PRESETS, type PiecePreset } from '../../src/furniture/domain/piece-presets';
import { FITTINGS } from '../../src/design/domain/wardrobe/fittings';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { completeCollection } from '../helpers/complete-profile';
import { collection } from '../../src/setup/domain/collections';

/** B74: an own storage preset may carry a layout (the design spec's `layout`), a front style and a handle. The profile
 * holds each to its rule and says where it is wrong: the layout's shape (sketchNodeShapeProblems), whether it fits the
 * piece the preset makes (sketchProblems, the fittings its base takes), and whether its front style and handle are
 * offered. */
const text = readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8');
const OAK = 'b:joinery:oak-chest';
const drawers = { fill: 'drawers', count: 4, front: 'open' };

type Profile = { collections: Record<string, { own?: Record<string, unknown>[]; retired?: string[] }> };
/** joinery with its Oak chest changed by `oak`, and the rest of the profile by `rest`. */
function joinery(oak: Record<string, unknown>, rest: (profile: Profile) => void = () => {}) {
  const profile = JSON.parse(text) as Profile;
  const own = profile.collections['piece-presets']!.own!;
  own[0] = { ...own[0], ...oak };
  rest(profile);
  return JSON.stringify(profile);
}
const pathOf = (path: readonly PropertyKey[]) => path.map((s, i) => typeof s === 'number' ? `[${s}]` : (i ? '.' : '') + String(s)).join('');

/** The profile's problems, as the codec and then the catalog report them. */
function problems(json: string): { path: string; message: string }[] {
  try {
    const resolved = resolveCatalog(deserializeBusinessProfile(json), { business: 'joinery', assets: '/businesses/joinery/' });
    return resolved.ok ? [] : resolved.problems.map(p => ({ path: p.path, message: p.message }));
  } catch (error) {
    if (!(error instanceof z.ZodError)) throw error;
    return error.issues.map(issue => ({ path: pathOf(issue.path), message: issue.message }));
  }
}
const at = (json: string) => problems(json).map(p => p.path);
const OWN = 'collections.piece-presets.own[0]';

test('own preset layouts · an Oak chest with four drawers, a front style and a handle resolves and keeps them', () => {
  const json = joinery({ layout: drawers, frontStyle: 'shaker', handle: 'knob' });
  const resolved = resolveCatalog(deserializeBusinessProfile(json), { business: 'joinery', assets: '/businesses/joinery/' });
  assert.ok(resolved.ok, JSON.stringify(resolved.ok || resolved.problems));
  const entry = resolved.catalog.collections.get('piece-presets').get(OAK)!, oak = entry.item as PiecePreset;
  assert.deepEqual(oak.layout, drawers);
  assert.equal(oak.frontStyle, 'shaker');
  assert.equal(oak.handle, 'knob');
  assert.deepEqual(entry.values?.['layout'], drawers, 'kept as written, for retirement to compare');
});

test('own preset layouts · an own preset without them is as before: no layout, front style or handle', () => {
  const resolved = resolveCatalog(deserializeBusinessProfile(joinery({ layout: undefined })), { business: 'joinery', assets: '/businesses/joinery/' });
  assert.ok(resolved.ok);
  const oak = resolved.catalog.collections.get('piece-presets').get(OAK)!.item as PiecePreset;
  assert.ok(!('layout' in oak) && !('frontStyle' in oak) && !('handle' in oak));
  // The platform's own: a front style and handle never; a layout only on the dressings (B81), in the registry.
  for (const entry of resolved.catalog.collections.get('piece-presets').known.filter(e => e.layer === 'platform')) {
    const preset = entry.item as PiecePreset;
    assert.ok(!preset.frontStyle && !preset.handle, preset.id);
    assert.equal(preset.layout, (PIECE_PRESETS as readonly PiecePreset[]).find(p => p.id === preset.id)!.layout, preset.id);
  }
});

test('own preset layouts · a count of 41 is refused at layout.count', () => {
  assert.deepEqual(at(joinery({ layout: { ...drawers, count: 41 } })), [`${OWN}.layout.count`]);
});

test('own preset layouts · a split without b is refused at layout.b', () => {
  assert.deepEqual(at(joinery({ layout: { axis: 'v', at: 40, a: drawers } })), [`${OWN}.layout.b`]);
});

test('own preset layouts · an unknown key or fill is refused at its place', () => {
  assert.deepEqual(at(joinery({ layout: { axis: 'h', at: 40, a: drawers, b: { fill: 'boxes', front: 'open' } } })), [`${OWN}.layout.b.fill`]);
  assert.deepEqual(at(joinery({ layout: { ...drawers, colour: 'oak' } })), [`${OWN}.layout.colour`]);
});

test('own preset layouts · drawers in a part narrower than a drawer allows are refused at that part', () => {
  const found = problems(joinery({ layout: { axis: 'v', at: 10, a: { ...drawers, count: 2 }, b: { fill: 'empty', front: 'open' } } }));
  assert.deepEqual(found.map(p => p.path), [`${OWN}.layout.a`]);
  assert.match(found[0]!.message, /Drawers need \d+ cm of width/);
});

test('own preset layouts · more drawers than the chest holds are refused at the space', () => {
  const found = problems(joinery({ layout: { ...drawers, count: 40 } }));
  assert.deepEqual(found.map(p => p.path), [`${OWN}.layout`]);
  assert.match(found[0]!.message, /drawers fit this space, not 40/);
});

test('own preset layouts · a fitting the chest does not take is refused at its space', () => {
  // A chest of drawers takes no hanging rail, so the rail space above the drawers has none to take.
  const rail = problems(joinery({ layout: { axis: 'h', at: 30, a: { ...drawers, count: 1 }, b: { fill: 'rail', front: 'open' } } }));
  assert.deepEqual(rail.map(p => p.path), [`${OWN}.layout.b`]);
  assert.match(rail[0]!.message, /No hanging rail is offered here/);
  // A shoe cabinet takes shelves and shoe racks, not drawers.
  const shoes = problems(joinery({ basedOn: 'shoe-cabinet', category: 'shoe-cabinets', widthCm: 80, layout: { axis: 'h', at: 40, a: { fill: 'shelves', count: 1, front: 'door' }, b: drawers } }));
  assert.deepEqual(shoes.map(p => p.path), [`${OWN}.layout.b`]);
  assert.match(shoes[0]!.message, /is not a fitting a shoe cabinet takes/);
});

test('own preset layouts · a front style or handle the business does not offer is refused at its field', () => {
  assert.deepEqual(at(joinery({ layout: drawers, frontStyle: 'shaker' }, p => { p.collections['front-styles'] = { ...p.collections['front-styles'], retired: ['shaker'] }; })), [`${OWN}.frontStyle`]);
  assert.deepEqual(at(joinery({ layout: drawers, handle: 'knob' }, p => { p.collections['handles']!.retired = ['knob']; })), [`${OWN}.handle`]);
  assert.deepEqual(at(joinery({ frontStyle: 'arched' })), [`${OWN}.frontStyle`], 'not a known style');
  assert.deepEqual(at(joinery({ handle: 'nope' })), [`${OWN}.handle`], 'not a known handle');
});

test('own preset layouts · drawers the business does not offer are refused at their space', () => {
  const allow = FITTINGS.map(f => f.key).filter(k => k !== 'drawer');
  const found = problems(joinery({ layout: { axis: 'h', at: 40, a: { ...drawers, count: 2 }, b: { fill: 'shelves', count: 1, front: 'open' } } },
    p => { p.collections['fittings'] = completeCollection(collection('fittings'), { allow }) as never; }));
  const own = found.filter(p => p.path.startsWith(OWN));
  assert.deepEqual(own, [{ path: `${OWN}.layout.a`, message: 'Drawer is not offered here' }], JSON.stringify(found));
});

test('own preset layouts · B71: a changed layout under the same id is refused; the same layout, keys reordered, is not', () => {
  const resolve = (json: string) => {
    const resolved = resolveCatalog(deserializeBusinessProfile(json), { business: 'joinery', assets: '/businesses/joinery/' });
    assert.ok(resolved.ok, JSON.stringify(resolved.ok || resolved.problems));
    return resolved.catalog;
  };
  const split = { axis: 'h', at: 40, a: { fill: 'drawers', count: 2, front: 'open' }, b: { fill: 'shelves', count: 1, front: 'pair', glass: 'glass' } };
  const v1 = resolve(joinery({ layout: split }));
  const changed = resolve(joinery({ layout: { ...split, b: { ...split.b, glass: 'mirror' } } }));
  assert.deepEqual(checkRetirement(v1, changed).map(p => [p.path, p.id]), [['collections.piece-presets.own', OAK]]);
  const reordered = { b: { glass: 'glass', front: 'pair', count: 1, fill: 'shelves' }, a: { front: 'open', count: 2, fill: 'drawers' }, at: 40, axis: 'h' };
  assert.deepEqual(checkRetirement(v1, resolve(joinery({ layout: reordered }))), []);
});

test('own preset layouts · a layout that fits the chest but not a new one at the business\'s starting height is refused', () => {
  // The Oak chest leaves its height to the chest's: joinery starts chests 70 cm high, where a board at 60 cm leaves no
  // room above it. The preset's own check builds at the chest's 90 cm; the catalog's builds the piece as it is made.
  const layout = { axis: 'h', at: 60, a: { fill: 'drawers', count: 3, front: 'open' }, b: { fill: 'empty', front: 'open' } };
  assert.deepEqual(at(joinery({ layout })), [], 'fits at 90 cm');
  const found = problems(joinery({ layout }, p => {
    const parameters = (p as unknown as { parameters: Record<string, { defaults: object }> }).parameters;
    parameters['chestPieceDefaultHeight'] = { ...parameters['chestPieceDefaultHeight']!, defaults: { wardrobe: 700 } };
  }));
  assert.deepEqual(found, [{ path: `${OWN}.layout.b`, message: 'Two boards overlap here: move one of them.' }]);
});

test('own preset layouts · the catalog\'s refusal names the own item it is in', () => {
  const allow = FITTINGS.map(f => f.key).filter(k => k !== 'drawer');
  const found = problems(joinery({ layout: { fill: 'shelves', count: 2, front: 'open' } }, p => {
    p.collections['fittings'] = completeCollection(collection('fittings'), { allow }) as never;
    p.collections['piece-presets']!.own!.push({ id: 'oak-drawers', name: 'Oak drawers', basedOn: 'chest', category: 'chests', layout: drawers });
  }));
  assert.deepEqual(found.filter(p => p.path.startsWith('collections.piece-presets')),
    [{ path: 'collections.piece-presets.own[1].layout', message: 'Drawer is not offered here' }], JSON.stringify(found));
});
