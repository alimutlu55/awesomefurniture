import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { agentGuide, checkSpec } from '../../src/app/agent-api';
import { activeCatalog, installCatalog } from '../../src/domain/catalog/active-catalog';
import { knownItems } from '../../src/domain/catalog/known-items';
import { parseDesignSpec } from '../../src/infrastructure/serialization/design-spec-codec';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';

/** B67 with minimal installed: the agent guide names what minimal offers (one front style, handle, finish and front
 * decor), and the spec's texts too; a known item it does not offer is still accepted (refusing it is B68's) (own file:
 * it installs a catalog for the whole process). */
const text = readFileSync(new URL('../fixtures/businesses/minimal.json', import.meta.url), 'utf8');
installCatalog({ business: 'minimal', profile: deserializeBusinessProfile(text) });
const known = knownItems(activeCatalog());
const guide = agentGuide({ known });
const line = (start: string) => {
  const found = guide.split('\n').find(l => l.startsWith(start));
  assert.ok(found, `no line starting ${start}`);
  return found;
};

test('the guide\'s style, handle and finish lines name only what minimal offers', () => {
  assert.equal(line('- `fronts.style`:'), '- `fronts.style`: `shaker` (Shaker; hung full or inset).');
  const handle = line('- `handle`:');
  assert.match(handle, /`kind` \(`knob` Knob\)/);
  assert.doesNotMatch(handle, /`bar`|`edge`|`recessed`|`profile`|`full`/);
  assert.match(guide, /and `finish` \(`matte_black`\)\. Left out: a 128 mm bar\./);
});

test('the guide\'s decor sentence names minimal\'s one front decor', () => {
  const decor = guide.match(/\(a front decor id, for a glass or mirror leaf among wood ones([^)]*\)?)\)\./);
  assert.ok(decor, 'no decor sentence');
  assert.deepEqual([...decor[1]!.matchAll(/`([^`]+)`/g)].map(m => m[1]), ['kronospan-k7166-bs']);
});

test('a known style minimal does not offer is still accepted by the codec; an unknown one names shaker only', () => {
  assert.doesNotThrow(() => parseDesignSpec({ specVersion: 1, wardrobes: [{ width: 120, doors: 'hinged', fronts: { style: 'slab' } }] }, known));
  const { result } = checkSpec({ specVersion: 1, wardrobes: [{ width: 120, height: 220, depth: 60, doors: 'hinged', fronts: { style: 'nope' } }] });
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.ok(result.problems.length > 0);
  for (const { message } of result.problems) assert.equal(message, 'Unknown front style "nope": use shaker.');
});
