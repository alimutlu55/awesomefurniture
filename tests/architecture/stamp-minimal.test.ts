import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createEditorState } from '../../src/application/projects/editor-state';
import { installCatalog } from '../../src/domain/catalog/active-catalog';
import { resolveFronts } from '../../src/domain/wardrobe/front-styles';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { activeCatalog } from '../../src/domain/catalog/active-catalog';
const installedPort = () => catalogPort(activeCatalog());

test('a minimal wardrobe saves the fixture’s material, handle and front defaults', () => {
  const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/minimal.json', import.meta.url), 'utf8'));
  installCatalog({ business: 'minimal', profile });
  const wardrobe = createEditorState(installedPort()), collections = profile.collections!;
  const materials = collections.materials!.defaults!;
  assert.equal(wardrobe.materials?.carcassDecorId, materials.carcass!.wardrobe);
  assert.equal(wardrobe.materials?.frontDecorId, materials.fronts!.wardrobe);
  assert.equal(wardrobe.materials?.backingDecorId, materials.backing!.wardrobe);
  assert.equal(wardrobe.materials?.drawerDecorId, materials.drawers!.wardrobe);
  assert.equal(wardrobe.materials?.handleFinish, collections['handle-finishes']!.defaults!.handles!.wardrobe);
  assert.equal(wardrobe.materials?.handleKind, collections.handles!.defaults!.fronts!.wardrobe);
  assert.equal(resolveFronts(wardrobe).style, collections['front-styles']!.defaults!.fronts!.wardrobe);
});
