import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BUSINESS_SCRIPT_ID, NO_PAGE_ENTRY, readBusinessCatalogSource } from '../../src/app/business-entry';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { chooseLanguage, LANGUAGE_KEY } from '../../src/kit/presentation/i18n/languages';
import { currentLanguage, initializeLanguage, setLanguage } from '../../src/kit/presentation/i18n/language';
import { currentLengthUnit, setLengthUnit, useFirstVisitLengthUnit } from '../../src/kit/presentation/length-unit-state';

const fakeDoc = (content: string | null): Pick<Document, 'getElementById'> => ({
  getElementById: (id: string) => (id === BUSINESS_SCRIPT_ID && content !== null ? ({ textContent: content } as HTMLElement) : null),
});

test('readBusinessCatalogSource throws when absent, parses valid payloads, and throws on invalid ones', () => {
  // The page is the only source (B86): no entry fails closed.
  assert.throws(() => readBusinessCatalogSource(fakeDoc(null)), { message: NO_PAGE_ENTRY });
  assert.equal(NO_PAGE_ENTRY, 'This page has no studio entry.');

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

test('initializeLanguage preserves public app persistence on first visit while keeping business firstVisit unpersisted', async () => {
  const store = new Map<string, string>();
  const prevStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const prevLocation = Object.getOwnPropertyDescriptor(globalThis, 'location');
  const prevNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  let languages = ['en-US'];

  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
    },
  });
  Object.defineProperty(globalThis, 'location', {
    configurable: true,
    value: { href: 'http://localhost:5173/editor/' },
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { get languages() { return languages; }, get language() { return languages[0]; } },
  });

  try {
    // Public app: first visit in English persists 'en' so a later browser change to French keeps 'en'.
    await initializeLanguage();
    assert.equal(currentLanguage(), 'en');
    assert.equal(store.get(LANGUAGE_KEY), 'en');
    languages = ['fr-FR'];
    await initializeLanguage();
    assert.equal(currentLanguage(), 'en', 'public app keeps saved English after browser language changes');

    // Business studio: firstVisit default ('fr') applies without persisting until the user chooses.
    store.clear();
    languages = ['en-US'];
    await initializeLanguage({ firstVisit: 'fr' });
    assert.equal(currentLanguage(), 'fr');
    assert.equal(store.has(LANGUAGE_KEY), false, 'business firstVisit default must not be persisted');

    // Once the user picks a language, it persists and wins over firstVisit.
    await setLanguage('de');
    assert.equal(store.get(LANGUAGE_KEY), 'de');
    await initializeLanguage({ firstVisit: 'fr' });
    assert.equal(currentLanguage(), 'de', 'explicit user choice wins over business firstVisit');
  } finally {
    if (prevStorage) Object.defineProperty(globalThis, 'localStorage', prevStorage);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
    if (prevLocation) Object.defineProperty(globalThis, 'location', prevLocation);
    else delete (globalThis as { location?: unknown }).location;
    if (prevNavigator) Object.defineProperty(globalThis, 'navigator', prevNavigator);
    else delete (globalThis as { navigator?: unknown }).navigator;
  }
});
