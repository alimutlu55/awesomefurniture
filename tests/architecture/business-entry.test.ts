import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BUSINESS_SCRIPT_ID, readBusinessCatalogSource } from '../../src/app/business-entry';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { chooseLanguage } from '../../src/presentation/i18n/languages';
import { currentLengthUnit, setLengthUnit, useFirstVisitLengthUnit } from '../../src/presentation/editor/length-unit-state';

const fakeDoc = (content: string | null): Pick<Document, 'getElementById'> => ({
  getElementById: (id: string) => (id === BUSINESS_SCRIPT_ID && content !== null ? ({ textContent: content } as HTMLElement) : null),
});

test('readBusinessCatalogSource returns null when absent, parses valid payloads, and throws on invalid ones', () => {
  assert.equal(readBusinessCatalogSource(fakeDoc(null)), null);

  const profile = readFileSync(resolve('tests/fixtures/businesses/joinery.json'), 'utf8');
  const payload = JSON.stringify({
    id: 'joinery',
    agreement: ['studio', 'design-check'],
    assets: '/business-assets/',
    profile,
  });
  const source = readBusinessCatalogSource(fakeDoc(payload));
  assert.ok(source);
  assert.equal(source.business, 'joinery');
  assert.equal(source.assets, '/business-assets/');
  assert.deepEqual(source.agreement, ['studio', 'design-check']);
  assert.equal(source.profile.studio?.name, 'Atelier du Bois');

  const resolved = resolveCatalog(source.profile, {
    business: source.business,
    agreement: source.agreement,
    assets: source.assets,
  });
  assert.ok(resolved.ok);

  assert.throws(() => readBusinessCatalogSource(fakeDoc('{not-json')));
  assert.throws(() => readBusinessCatalogSource(fakeDoc(JSON.stringify({ id: 'joinery' }))), /agreement/);
  assert.throws(() => readBusinessCatalogSource(fakeDoc(JSON.stringify({
    id: 'joinery', agreement: ['studio'], assets: '/business-assets/', profile: JSON.stringify({ schemaVersion: 999 }),
  }))), /unknown profile version/);
});

test('chooseLanguage prefers query, then stored, then business firstVisit, then browser languages', () => {
  assert.equal(chooseLanguage('de', 'pl', ['en-US'], 'fr'), 'de');
  assert.equal(chooseLanguage(null, 'pl', ['en-US'], 'fr'), 'pl');
  assert.equal(chooseLanguage(null, null, ['en-US'], 'fr'), 'fr');
  assert.equal(chooseLanguage(null, null, ['de-DE'], undefined), 'de');
  assert.equal(chooseLanguage(null, null, ['ja-JP'], undefined), 'en');
});

test('useFirstVisitLengthUnit applies the business default when nothing is stored, without storing it', () => {
  const store = new Map<string, string>();
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
    },
  });
  try {
    useFirstVisitLengthUnit('mm');
    assert.equal(currentLengthUnit(), 'mm');
    assert.equal(store.has('wardrobeForge.lengthUnit'), false, 'must not persist first-visit default');

    setLengthUnit('in');
    assert.equal(store.get('wardrobeForge.lengthUnit'), 'in');
    useFirstVisitLengthUnit('mm');
    assert.equal(currentLengthUnit(), 'in', 'stored user preference must win');
  } finally {
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});
