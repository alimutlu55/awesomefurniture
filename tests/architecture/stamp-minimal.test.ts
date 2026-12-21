import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createEditorState } from '../../src/application/projects/editor-state';
import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { resolveFronts } from '../../src/domain/wardrobe/front-styles';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { catalogPort } from '../../src/domain/catalog/catalog-port';

test('a minimal wardrobe saves the fixture’s material, handle and front defaults', () => {
  const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/minimal.json', import.meta.url), 'utf8'));
  const catalog = catalogFromSource({ business: 'minimal', profile });
  const wardrobe = createEditorState(catalogPort(catalog)), collections = profile.collections!;
  const materials = collections.materials!.defaults!;
  assert.equal(wardrobe.materials?.carcassDecorId, materials.carcass!.wardrobe);
  assert.equal(wardrobe.materials?.frontDecorId, materials.fronts!.wardrobe);
  assert.equal(wardrobe.materials?.backingDecorId, materials.backing!.wardrobe);
  assert.equal(wardrobe.materials?.drawerDecorId, materials.drawers!.wardrobe);
  assert.equal(wardrobe.materials?.handleFinish, collections['handle-finishes']!.defaults!.handles!.wardrobe);
  assert.equal(wardrobe.materials?.handleKind, collections.handles!.defaults!.fronts!.wardrobe);
  assert.equal(resolveFronts(studioContext(catalog), wardrobe).style, collections['front-styles']!.defaults!.fronts!.wardrobe);
});
