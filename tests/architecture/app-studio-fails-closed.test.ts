import assert from 'node:assert/strict';
import test from 'node:test';
import { appStudio } from '../../src/app/audience';
import { installCatalog } from '../../src/domain/catalog/active-catalog';
import { completeProfile } from '../helpers/complete-profile';

/** B66: the app reads its studio from the installed profile and fails closed when it has none (own file: it installs a
 * catalog for the whole process). B87: with nothing installed there is no catalog to read it from. */
test('appStudio() throws when nothing is installed, and when the installed profile has no studio', () => {
  assert.throws(() => appStudio(), { message: 'No studio catalog is installed.' });
  installCatalog({ business: 'no-studio', profile: completeProfile() });
  assert.throws(() => appStudio(), /The installed profile has no studio section\./);
});
