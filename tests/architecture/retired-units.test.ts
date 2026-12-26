// The Wine cooler and Bar-height cabinet are no longer kitchen units: what was written with them still opens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkSpec, specFromLink } from '../../src/assistants/app/agent-api';
import { furnitureOffer } from '../../src/furniture/domain/furniture-offer';
import { withoutRetiredItems, withoutRetiredParameters } from '../../src/setup/domain/retired-profile-items';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { parseBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';

const spec = (kitchen: object[]) => ({ specVersion: 1, room: { width: 420, depth: 400 }, kitchen });
const opened = (kitchen: object[]) => checkSpec(PLATFORM_STUDIO, specFromLink('#spec=' + encodeURIComponent(JSON.stringify(spec(kitchen)))), { opening: true, planned: true });

test('a link that names one opens as the base cabinet it was, at its size, with what it held', () => {
  const { result, project } = opened([{ unit: 'wine-cooler', against: 1, from: 20 }, { unit: 'wine-cooler', width: 60, steps: [{ do: 'door-hang', side: 'right' }] },
    { unit: 'bar-counter', against: 4, from: 60, width: 120 }]);
  assert.ok(result.ok, JSON.stringify(result));
  assert.deepEqual(project!.wardrobes.map(piece => [piece.dimensions.width, piece.dimensions.height, piece.sections.flatMap(section => section.items.map(item => item.kind))]),
    [[30, 86, ['wine']], [60, 86, ['wine']], [120, 100, []]]);
});

test('one in the middle of a row closes the row, and one too small for a cooler opens at the least it goes in', () => {
  const { project } = opened([{ unit: 'base', against: 1, from: 0 }, { unit: 'wine-cooler' }, { unit: 'drawers' }]);
  const at = project!.wardrobes.map(({ position, dimensions }) => [position.x - dimensions.width / 2, position.x + dimensions.width / 2]);
  assert.deepEqual(at.slice(1).map(([left], k) => Math.round((left! - at[k]![1]!) * 10) / 10), [0, 0]);
  const small = opened([{ unit: 'wine-cooler', against: 1, from: 20, height: 75, depth: 50 }]);
  assert.ok(small.result.ok, JSON.stringify(small.result));
});

test('they are offered to no one, and a new spec that names one is refused', () => {
  const { offersKitchenPreset } = furnitureOffer(PLATFORM_STUDIO);
  for (const unit of ['wine-cooler', 'bar-counter']) {
    assert.ok(!offersKitchenPreset(unit));
    assert.equal(checkSpec(PLATFORM_STUDIO, spec([{ unit }])).result.ok, false, unit);
  }
});

test('a business profile written while they were there still resolves', () => {
  const profile = JSON.parse(readFileSync('businesses/furnidraw/profile.json', 'utf8'));
  const was = structuredClone(profile);
  was.collections['kitchen-presets'].allow.push('wine-cooler');
  was.collections['kitchen-presets'].declined.push('bar-counter');
  was.parameters.wineCoolerPresetWidth = was.parameters.barCounterPresetHeight = { min: 150, max: 1500, defaults: { kitchen: 300 } };
  assert.deepEqual(withoutRetiredItems(was.collections), profile.collections);
  assert.deepEqual(withoutRetiredParameters(was.parameters), profile.parameters);
  assert.ok(resolveCatalog(parseBusinessProfile(was), { business: 'furnidraw' }).ok);
});
