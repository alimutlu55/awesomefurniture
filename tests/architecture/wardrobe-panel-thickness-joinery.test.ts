import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { activeCatalog, installCatalog } from '../../src/domain/catalog/active-catalog';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { commitPanelThickness } from '../../src/presentation/editor/wardrobe-shelf-thickness';

/** B76 with joinery installed (own file: it installs a catalog for the whole process): the wardrobe's panel thickness
 * field asks joinery's limit (19–22 mm) before the command, so a refusal is said once, in the studio's words. */
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
installCatalog({ business: 'joinery', profile, assets: '/businesses/joinery/' });
const catalog = catalogPort(activeCatalog());

const typed = (value: number) => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const { state } = createSceneCommands(() => scene, { catalog }).addCabinet()!;
  const said: string[] = [];
  let applied = 0;
  const changed = commitPanelThickness({ limits: catalog.limits, key: 'carcassThickness', state, value,
    apply: () => { applied++; return true; }, report: message => { said.push(message); } });
  return { said, applied, changed };
};

test('joinery · 18 mm on the carcass is refused once, in the studio\'s words, and the command is not asked', () => {
  assert.deepEqual(typed(18), { said: ['Atelier du Bois: Panel thickness is 19–22 mm here.'], applied: 0, changed: false });
});

test('joinery · 20 mm on the carcass is applied', () => {
  assert.deepEqual(typed(20), { said: [], applied: 1, changed: true });
});

test('joinery · 19.5 mm is not a whole millimetre: the field\'s own words', () => {
  const { said, applied } = typed(19.5);
  assert.equal(applied, 0);
  assert.equal(said.length, 1);
  assert.match(said[0]!, /^Enter a whole number/);
  // B28: a joinery wardrobe stands on Sockel 120 legs (18–22 mm boards), which hold the range's upper end with joinery's.
  assert.equal(said[0], 'Enter a whole number from 19 to 22 mm (Sockel 120)');
});
