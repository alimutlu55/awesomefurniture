import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import { createEditorModel } from '../../src/application/projects/editor-model';
import type { BusinessProfile } from '../../src/domain/catalog/business-profile';
import { catalogPort, type CatalogPort } from '../../src/domain/catalog/catalog-port';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { createProject } from '../../src/domain/project/project';
import type { SlidingFronts } from '../../src/domain/wardrobe/front-styles';
import { slidingLeaves, slidingSetup } from '../../src/domain/wardrobe/sliding-doors';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { createSlidingDoorsChoices } from '../../src/presentation/editor/sliding-doors-choices';
import { completeCollection } from '../helpers/complete-profile';
import { collection } from '../../src/domain/catalog/collections';
import { type CollectionChoice } from '../../src/domain/catalog/resolve-collection';

/** B83 with minimal installed: it offers board leaves only (`sliding-leaf-builds`) and no glass. Its panel shows Plain
 * alone and no glass, an aluminium frame is refused, and a piece saved with one still opens, draws and can be changed.
 * Profiles narrowed from it, not installed, exercise the gear (`sliding-systems`). Its own file: it installs a catalog. */
const text = readFileSync(new URL('../fixtures/businesses/minimal.json', import.meta.url), 'utf8');
const testCatalog = catalogFromSource({ business: 'minimal', profile: deserializeBusinessProfile(text) });
const testKnown = studioContext(testCatalog);
const { slidingChoices } = createSlidingDoorsChoices({ studioCtx: testKnown });
const port = catalogPort(testCatalog);
const OFFERED_DECOR = 'kronospan-k7166-bs';

/** A port over minimal with its collections changed (not installed). */
const narrowed = (collections: Record<string, unknown>): CatalogPort => {
  const profile = structuredClone(deserializeBusinessProfile(text)) as BusinessProfile & { collections: Record<string, unknown> };
  // B91: each changed collection made complete again (what it no longer allows, declined).
  for (const [key, choice] of Object.entries(collections)) {
    const { declined: _declined, ...kept } = (profile.collections[key] ?? {}) as CollectionChoice;
    profile.collections[key] = completeCollection(collection(key as never), { ...kept, ...choice as CollectionChoice });
  }
  const resolved = resolveCatalog(profile, { business: 'minimal' });
  if (resolved.ok === false) throw new Error(resolved.problems.map(p => `${p.path}: ${p.message}`).join(', '));
  return catalogPort(resolved.catalog);
};

/** A 200 cm wardrobe under `items`, with hinged doors or the sliding fronts given, and its design commands. */
function piece(items: CatalogPort, sliding?: SlidingFronts) {
  const model = createEditorModel(items), said: string[] = [], state = model.activeCabinet().state;
  Object.assign(state, { w: 200, h: 224, d: 64, doors: 'hinged' });
  if (sliding) state.fronts = { ...state.fronts, sliding };
  const design = createDesignCommands(testKnown, () => model.activeCabinet().state, { report: (m: string) => { said.push(m); } }, { fittings: undefined, items, limits: items.limits });
  return { model, state: () => model.activeCabinet().state, design, said };
}

test('minimal · the panel shows one build card, Plain, no layout row and the Front swatch alone', () => {
  const p = piece(port);
  assert.ok(p.design.setSlidingDoors({}), p.said.join(' | '));
  assert.equal(slidingSetup(testKnown, p.state()).build, 'board', 'board leaves: the panels row is hidden');
  const choices = slidingChoices(p.state());
  assert.deepEqual(choices.builds.map(c => c.name), ['Plain']);
  assert.deepEqual(choices.glasses, [], 'minimal offers no glass: the swatches are Front alone');
});

test('minimal · an aluminium frame is refused on a sliding board piece', () => {
  const p = piece(port);
  assert.ok(p.design.setSlidingDoors({}));
  const before = JSON.stringify(p.state());
  assert.equal(p.design.setSlidingDoors({ build: 'aluminium' }), false);
  assert.equal(p.said.at(-1), 'Aluminium frame is not offered here.');
  assert.equal(JSON.stringify(p.state()), before);
});

test('minimal · a design saved with an aluminium leaf opens, draws, shows its frame kept and takes other changes', () => {
  const saved = piece(port, { leaves: 2, build: 'aluminium', panels: { '0': { at: [100] } } });
  const known = studioContext(testCatalog);
  const { slidingChoices } = createSlidingDoorsChoices({ studioCtx: known });
  const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: known });
  const { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: known });
  const json = serializeProject(sceneToProject(createProject('saved', 'Saved'), saved.model.scene));
  const scene = projectToScene(deserializeProject(json))!;
  const p = piece(port), state = p.model.activeCabinet().state;
  Object.assign(state, structuredClone(scene.wardrobes[0]!.state));
  const leaf = slidingLeaves(known, state)[0]!;
  assert.equal(leaf.build, 'aluminium');
  assert.equal(leaf.panels.length, 2);
  const choices = slidingChoices(state);
  assert.deepEqual(choices.builds.map(c => [c.name, c.kept]), [['Aluminium frame', true], ['Plain', false]], 'its frame first, marked');
  assert.ok(p.design.setSlidingDoors({ softClose: false }), p.said.join(' | '));
  assert.ok(p.design.setSlidingLeafDecor(1, OFFERED_DECOR), p.said.join(' | '));
  assert.equal(slidingSetup(known, p.state()).build, 'aluminium', 'still framed');
  assert.ok(p.design.setSlidingDoors({ build: 'board' }), 'another build is taken');
  assert.equal(p.design.setSlidingDoors({ build: 'aluminium' }), false, 'and the retired one is not taken back');
});

test('gear · a business offering top-hung-double alone starts pieces top-hung and offers nothing else', () => {
  const top = narrowed({ 'sliding-systems': { allow: ['top-hung-double'] } }), p = piece(top);
  assert.ok(p.design.setSlidingDoors({}), p.said.join(' | '));
  assert.equal(p.state().fronts?.sliding?.carriage, 'top');
  assert.equal(slidingSetup(testKnown, p.state()).system.key, 'top-hung-double');
  const choices = createSlidingDoorsChoices({ studioCtx: top }).slidingChoices(p.state());
  assert.deepEqual(choices.carriages.map(c => c.name), ['Top-hung']);
  assert.equal(choices.threeTracks, false, 'the three-track button is disabled');
  assert.equal(p.design.setSlidingDoors({ carriage: 'bottom' }), false);
  assert.match(p.said.at(-1) ?? '', / is not offered here\.$/);
  assert.equal(p.design.setSlidingDoors({ leaves: 3, tracks: 3 }), false, 'no top-hung three-track gear either');
});

test('gear · a business offering triple-track alone is refused; one offering no system offers no sliding doors', () => {
  assert.throws(() => narrowed({ 'sliding-systems': { allow: ['triple-track'] } }), /Offer a 2-track sliding system: a piece starts sliding on two tracks\./);
  const none = narrowed({ 'sliding-systems': { allow: [] } }), p = piece(none);
  assert.equal(createSlidingDoorsChoices({ studioCtx: none }).slidingChoices(p.state()).offered, false, 'the Sliding card is hidden');
  assert.equal(p.design.setSlidingDoors({}), false);
  assert.equal(p.said.at(-1), 'Sliding doors are not offered here.');
});
