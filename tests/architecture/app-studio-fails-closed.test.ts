import assert from 'node:assert/strict';
import test from 'node:test';
import { appStudio } from '../../src/app/audience';
import { installCatalog } from '../../src/domain/catalog/active-catalog';

/** B66: the app reads its studio from the installed profile and fails closed when it has none (own file: it installs a
 * catalog for the whole process). */
test('appStudio() throws when nothing with a studio is installed, and when the installed profile has no studio', () => {
  assert.throws(() => appStudio(), /The installed profile has no studio section\./);
  installCatalog({ business: 'no-studio', profile: { schemaVersion: 1 } });
  assert.throws(() => appStudio(), /The installed profile has no studio section\./);
});
