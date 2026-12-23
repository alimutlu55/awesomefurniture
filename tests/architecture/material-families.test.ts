import { FRONT_STYLES, type FrontStyleDef, madeIn } from '../../src/catalogue/domain/wardrobe/front-style-items';
import test from 'node:test';
import assert from 'node:assert/strict';
import { collection } from '../../src/setup/domain/collections';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import type { ChoiceFieldDescriptor } from '../../src/catalogue/domain/construction/field-descriptors';
import { decorCatalog } from '../../src/catalogue/domain/materials/decor-catalog';
import { CATEGORY_PHYSICS } from '../../src/catalogue/domain/materials/decor-factory';
import { MATERIAL_FAMILIES, type BoardDecorSKU } from '../../src/catalogue/domain/materials/decor-types';
import { matchesMaterialFilter } from '../../src/catalogue/domain/materials/material-browser';
import { MATERIAL_FAMILIES_COLLECTION } from '../../src/catalogue/domain/materials/material-collections';
import { completeProfile } from '../helpers/complete-profile';

// B82: material families are a collection. A business adds its own family based on a platform one; its materials are
// made as the base family, and a style is made in them when it names either.

const OILED = { id: 'oiled-wood', name: 'Oiled wood', basedOn: 'natural_veneer' };
const walnut = (category: string) => ({
  id: 'walnut', name: 'Oiled walnut', code: 'W-1', supplier: 'Atelier', category, construction: 'veneered_mdf', zones: ['fronts'],
  thicknessMm: 19, edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm walnut lipping', grain: 'vertical',
  colour: '#5b4030', description: 'Oiled walnut veneer',
});
const style = (decors: string[]) => ({
  id: 'plain', name: 'Plain', code: 'P-1', supplier: 'Atelier', geometry: 'slab', edge: 'square', profileMm: 10, decors,
});
const profile = (category = 'b:biz:oiled-wood', decors = ['b:biz:oiled-wood']) => (completeProfile({
  collections: {
    'material-families': { own: [OILED] },
    materials: { own: [walnut(category)] },
    'front-styles': { own: [style(decors)] },
  },
}));
const resolve = (p: ReturnType<typeof profile>) => resolveCatalog(p, { business: 'biz' });
const catalog = (p = profile()) => {
  const result = resolve(p);
  if (!result.ok) assert.fail(JSON.stringify(result.problems));
  return result.catalog;
};
const problems = (p: ReturnType<typeof profile>) => {
  const result = resolve(p);
  assert.equal(result.ok, false);
  return result.ok ? [] : result.problems;
};

test('the platform families are the collection, each based on itself, in MATERIAL_FAMILIES order', () => {
  const platform = catalog().collections.get('material-families').known.filter(e => e.layer === 'platform');
  assert.deepEqual(platform.map(e => [e.id, e.label]), Object.entries(MATERIAL_FAMILIES));
  for (const entry of platform) assert.equal((entry.item as { basedOn: string }).basedOn, entry.id);
});

test('an own family shows in the own material category options and the own style "Made in" options', () => {
  const category = collection('materials').ownItem!.fields.find(f => f.key === 'category') as ChoiceFieldDescriptor;
  const decors = collection('front-styles').ownItem!.fields.find(f => f.key === 'decors') as ChoiceFieldDescriptor;
  // Both fields draw their options from the families the business offers.
  assert.deepEqual(category.from, { collection: MATERIAL_FAMILIES_COLLECTION.key });
  assert.deepEqual(decors.from, { collection: MATERIAL_FAMILIES_COLLECTION.key });
  const offered = catalog().collections.get('material-families').offered;
  assert.deepEqual(offered.at(-1), { ...offered.at(-1), id: 'b:biz:oiled-wood', label: 'Oiled wood', layer: 'own' });
});

test('a family that is not known is refused, with the field named', () => {
  assert.deepEqual(problems(profile('b:biz:nope')).map(p => p.path), ['collections.materials.own[0].category']);
  assert.deepEqual(problems(profile(undefined, ['natural_veneer', 'b:biz:nope'])).map(p => p.path), ['collections.front-styles.own[0].decors[1]']);
  assert.deepEqual(problems({ ...profile(), collections: { ...profile().collections, 'material-families': { own: [{ ...OILED, basedOn: 'wood' }] } } })
    .map(p => p.path).slice(0, 1), ['collections.material-families.own[0].basedOn']);
});

test('a material in an own family is made as its base family: physics, category, glass behaviour and browser filter', () => {
  const made = catalog().collections.get('materials').get('b:biz:walnut')!.item as BoardDecorSKU;
  const veneer = catalog(profile('natural_veneer')).collections.get('materials').get('b:biz:walnut')!.item as BoardDecorSKU;
  assert.equal(made.category, 'natural_veneer');
  assert.equal(made.family, 'b:biz:oiled-wood');
  assert.equal(veneer.family, undefined, 'a platform family is the category itself');
  const { baseHex: _own, ...physics } = made.pbr, { baseHex: _base, ...platform } = CATEGORY_PHYSICS.natural_veneer;
  assert.deepEqual(physics, platform);
  assert.deepEqual({ ...made, family: undefined }, { ...veneer, family: undefined });
  assert.ok(matchesMaterialFilter(made, 'veneer'));
  assert.ok(!matchesMaterialFilter(made, 'glass'));
  // A family based on glass makes glass.
  const glassy = catalog({ ...profile(), collections: { ...profile().collections, 'material-families': { own: [{ ...OILED, basedOn: 'glass_mirror' }] } } });
  assert.ok(matchesMaterialFilter(glassy.collections.get('materials').get('b:biz:walnut')!.item as BoardDecorSKU, 'glass'));
});

test('a style is made in an own-family material when it names the own family or its base family', () => {
  const made = catalog().collections.get('materials').get('b:biz:walnut')!.item as BoardDecorSKU;
  const own = catalog().collections.get('front-styles').get('b:biz:plain')!.item as FrontStyleDef;
  const base = catalog(profile(undefined, ['natural_veneer'])).collections.get('front-styles').get('b:biz:plain')!.item as FrontStyleDef;
  const matte = catalog(profile(undefined, ['unicolor_matte'])).collections.get('front-styles').get('b:biz:plain')!.item as FrontStyleDef;
  assert.deepEqual(own.decors, ['b:biz:oiled-wood']);
  assert.ok(madeIn(own, made));
  assert.ok(madeIn(base, made));
  assert.ok(!madeIn(matte, made));
  // A platform veneer is not in the own family: a style naming only the own family is not made in it.
  const platformVeneer = decorCatalog.find(d => d.category === 'natural_veneer' && d.allowedZones.includes('fronts'))!;
  assert.ok(!madeIn(own, platformVeneer));
  assert.ok(madeIn(base, platformVeneer));
  // Every platform style and decor answer as before: by category.
  for (const s of FRONT_STYLES as readonly FrontStyleDef[]) for (const d of decorCatalog) assert.equal(madeIn(s, d), s.decors.includes(d.category));
});
