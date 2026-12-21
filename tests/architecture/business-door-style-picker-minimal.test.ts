import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { doorStyleHtml } from '../../src/presentation/editor/door-style-picker';

/** B20 with minimal installed: the Doors & handles panel's door picker shows only the one style minimal offers. Its own
 * file: it installs a catalog for the whole process. */
const fixture = (name: string) => deserializeBusinessProfile(readFileSync(new URL(`../fixtures/businesses/${name}.json`, import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business: 'minimal', profile: fixture('minimal') });
const ids = (html: string, attr: string) => [...html.matchAll(new RegExp(`${attr}="([^"]+)"`, 'g'))].map(m => m[1]);

test('minimal · the door picker shows one style card, Shaker, drawn from its numbers', () => {
  const html = doorStyleHtml(studioContext(testCatalog));
  assert.deepEqual(ids(html, 'data-front-style'), ['shaker']);
  assert.match(html, />Shaker<\/span>/);
  assert.deepEqual(ids(html, 'data-front-overlay'), ['full', 'half', 'inset'], 'its overlays, by their names');
});
