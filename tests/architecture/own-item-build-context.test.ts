import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defineCollection } from '../../src/catalogue/domain/collection-registry';
import { COLLECTIONS } from '../../src/setup/domain/collections';
import { checkCollectionShape } from '../../src/setup/domain/business-profile';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { completeProfile } from '../helpers/complete-profile';

// B82: an own item's build may read an item of a collection one of its choice fields names (`OwnItemBuildContext.item`).
// Test-only collections use it, so the registry's part is proven without materials or families; neither
// `collection-registry.ts` nor `resolve-collection.ts` names a collection.

interface Base { readonly key: string; readonly name: string; readonly sheen: number }
interface Coat { readonly key: string; readonly name: string; readonly base: string; readonly sheen: number }
const BASES: readonly Base[] = [{ key: 'gloss', name: 'Gloss', sheen: .9 }, { key: 'flat', name: 'Flat', sheen: .1 }];

const bases = defineCollection({
  key: 'bases', label: 'Bases', items: () => BASES, idOf: b => b.key, labelOf: b => b.name,
  ownItem: {
    fields: [{ kind: 'text', key: 'name', label: 'Name', maxLength: 30 }, { kind: 'number', key: 'sheen', label: 'Sheen', unit: 'mm', min: 0, max: 1, step: .1 }],
    build: (values, id) => ({ key: id, name: values['name'] as string, sheen: values['sheen'] as number }),
  },
});

/** A coat takes its sheen from the base it is chosen on: read through `item`, or -1 where the base is not resolved. */
const coats = (ask = 'bases') => defineCollection({
  key: 'coats', label: 'Coats', items: (): readonly Coat[] => [], idOf: c => c.key, labelOf: c => c.name,
  ownItem: {
    fields: [{ kind: 'text', key: 'name', label: 'Name', maxLength: 30 }, { kind: 'choice', key: 'base', label: 'Base', from: { collection: 'bases' } }],
    build: (values, id, { item }) => {
      const base = item(ask, values['base'] as string) as Base | undefined;
      return { key: id, name: values['name'] as string, base: values['base'] as string, sheen: base?.sheen ?? -1 };
    },
  },
});

const profile = (base: string, collections = [coats(), bases]) => (completeProfile({
  collections: { bases: { own: [{ id: 'eggshell', name: 'Eggshell', sheen: .4 }] }, coats: { own: [{ id: 'hall', name: 'Hall', base }] } },
}, { collections }));
const coat = (base: string, collections = [coats(), bases]) => {
  const result = resolveCatalog(profile(base, collections), { business: 'biz', registries: { collections } });
  if (!result.ok) assert.fail(JSON.stringify(result.problems));
  return result.catalog.collections.get('coats').get('b:biz:hall')!.item as Coat;
};

test('a build reads a platform item of the collection it chooses from, in any registry order', () => {
  assert.equal(coat('gloss').sheen, .9);
  assert.equal(coat('flat', [bases, coats()]).sheen, .1);
});

test('a build reads an own item of that collection', () => {
  assert.equal(coat('b:biz:eggshell').sheen, .4);
});

test('the shape check resolves no other collection: item gives undefined and the build still builds', () => {
  assert.deepEqual(checkCollectionShape(coats(), { own: [{ id: 'hall', name: 'Hall', base: 'gloss' }] }, PLATFORM_STUDIO, []), []);
});

test('a build asking for a collection no field chooses from is refused with the entry named', () => {
  const result = resolveCatalog(profile('gloss', [coats('paints'), bases]), { business: 'biz', registries: { collections: [coats('paints'), bases] } });
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.deepEqual(result.problems.map(p => p.path), ['collections.coats.own[0]']);
  assert.match(result.problems[0]!.message, /paints/);
});

test('collection-registry.ts and resolve-collection.ts name no collection in their code', () => {
  for (const file of ['catalogue/domain/collection-registry.ts', 'setup/domain/resolve-collection.ts']) {
    // Comments may give an example key ('materials'); the code names none.
    const source = readFileSync(new URL(`../../src/${file}`, import.meta.url), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const { key } of COLLECTIONS) assert.doesNotMatch(source, new RegExp(`['"\`]${key}['"\`]`), `${file}: ${key}`);
  }
});
