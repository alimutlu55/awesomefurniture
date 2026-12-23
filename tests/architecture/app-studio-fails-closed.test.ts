import assert from 'node:assert/strict';
import test from 'node:test';
import { appStudio } from '../../src/app/audience';
import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { completeProfile } from '../helpers/complete-profile';

/** B66: the app reads its studio from the page's profile and fails closed when it has none. */
test('appStudio() throws when the page\'s profile has no studio', () => {
  const source = { business: 'no-studio', profile: completeProfile() }, catalog = catalogFromSource(source);
  assert.throws(() => appStudio({ source, catalog, studioCtx: studioContext(catalog, source) }), /The page's profile has no studio section\./);
});
