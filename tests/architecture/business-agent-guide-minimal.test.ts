import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { agentGuide, checkSpec } from '../../src/app/agent-api';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { parameterLimits } from '../../src/domain/catalog/parameter-limits-port';
import { createDesignSpecCodec } from '../../src/infrastructure/serialization/design-spec-codec';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';

/** B67 with minimal installed: the agent guide names what minimal offers (one front style, handle, finish and front
 * decor), and the spec's texts too; a known item it does not offer is still accepted (refusing it is B68's) (own file:
 * it installs a catalog for the whole process). */
const text = readFileSync(new URL('../fixtures/businesses/minimal.json', import.meta.url), 'utf8');
const testCatalog = catalogFromSource({ business: 'minimal', profile: deserializeBusinessProfile(text) });
const known = studioContext(testCatalog);
const { parseDesignSpec } = createDesignSpecCodec({ studioCtx: known });
const guide = agentGuide({ studioCtx: known, limits: parameterLimits(testCatalog) });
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
  assert.doesNotThrow(() => parseDesignSpec({ specVersion: 1, wardrobes: [{ width: 120, doors: 'hinged', fronts: { style: 'slab' } }] }));
  const { result } = checkSpec(testCatalog, { specVersion: 1, wardrobes: [{ width: 120, height: 220, depth: 60, doors: 'hinged', fronts: { style: 'nope' } }] });
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.ok(result.problems.length > 0);
  for (const { message } of result.problems) assert.equal(message, 'Unknown front style "nope": use shaker.');
});

test('B68 · the build refuses a known style, handle, finish and leaf decor minimal does not offer, at their paths', () => {
  const problems = (wardrobe: Record<string, unknown>) => {
    const { result } = checkSpec(testCatalog, { specVersion: 1, wardrobes: [{ width: 120, doors: 'hinged', ...wardrobe }] });
    return result.ok ? [] : result.problems;
  };
  assert.deepEqual(problems({ fronts: { style: 'slab' } }), [{ path: 'wardrobes[0].fronts.style', message: 'Slab is not offered here: use shaker.' }]);
  assert.deepEqual(problems({ handle: { kind: 'bar', finish: 'brushed_brass' } }).map(p => p.path), ['wardrobes[0].handle.kind', 'wardrobes[0].handle.finish']);
  assert.match(problems({ handle: { kind: 'bar' } })[0]!.message, /: use knob\.$/);
  assert.deepEqual(problems({ fronts: { leaves: { '0.0.0': { decor: 'egger-u708-st9' } } } }).map(p => p.path), ['wardrobes[0].fronts.leaves.0.0.0.decor']);
  assert.deepEqual(problems({ fronts: { style: 'shaker' }, handle: { kind: 'knob', finish: 'matte_black', size: undefined } }), []);
  // A size alone keeps the studio's knob rather than asking for the platform's bar.
  assert.deepEqual(problems({ handle: { finish: 'matte_black' } }), []);
});
