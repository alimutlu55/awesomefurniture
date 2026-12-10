import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { cabinetDoorLeaves } from '../../src/domain/wardrobe/door-layout';
import { frontsProblems, leafKey, resolveFronts } from '../../src/domain/wardrobe/front-styles';
import { projectToScene, sceneToProject } from '../../src/application/projects/editor-mapper';
import { deserializeProject, serializeProject } from '../../src/infrastructure/serialization/project-codec';
import { createProject } from '../../src/domain/project/project';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import { platformKnownItems } from '../../src/domain/catalog/known-items';
import { defaultCatalogPort } from '../../src/domain/catalog/catalog-port';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const platform = catalogPort(platformCatalog());

/** A chosen door leaf's tools (P1-05b): which side it hangs on and how many leaves its opening has, each one undo step,
 * saved with the design. */

const hinged = (): EditorState => ({ ...createEditorState(platform), w: 50, doors: 'hinged' });
const leaves = (state: EditorState) => cabinetDoorLeaves(state, createWardrobeGeometry(() => state).widths()).map(l => [leafKey(l.bay, l.row, l.leaf), l.hinge]);
const scene = (state: EditorState): EditorScene => ({ wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2 });
const save = (s: EditorScene) => serializeProject(sceneToProject(createProject('p', 'P'), s), platformKnownItems());

test('a leaf hangs on its other side, one undo step, saved and loaded', () => {
  const state = hinged();
  let steps = 0;
  const commands = createDesignCommands(() => state, { checkpoint: () => { steps++; } }, { fittings: undefined, items: defaultCatalogPort(), limits: defaultCatalogPort().limits });
  const [[key, side]] = leaves(state) as [[string, string]];
  assert.equal(leaves(state).length, 1, 'a 50 cm wardrobe has one leaf');
  assert.ok(commands.flipLeafHinge(key));
  assert.equal(steps, 1);
  assert.deepEqual(leaves(state), [[key, side === 'left' ? 'right' : 'left']]);
  assert.ok(commands.flipLeafHinge(key));
  assert.deepEqual(leaves(state), [[key, side]], 'and back');
  assert.equal(commands.flipLeafHinge('9.0.0'), false, 'a leaf that is not there');
  commands.flipLeafHinge(key);
  const loaded = projectToScene(deserializeProject(save(scene(state)), platformKnownItems()))!.wardrobes[0]!.state;
  assert.deepEqual(leaves(loaded), leaves(state));
  assert.deepEqual(frontsProblems(state.fronts!, undefined, platformKnownItems()), []);
});

test('an opening splits into two leaves and back into one; the gone leaf\'s settings go with it', () => {
  const state = hinged();
  let steps = 0;
  const commands = createDesignCommands(() => state, { checkpoint: () => { steps++; } }, { fittings: undefined, items: defaultCatalogPort(), limits: defaultCatalogPort().limits });
  assert.ok(commands.setOpeningLeaves('0.0.0', 2));
  assert.equal(steps, 1);
  assert.deepEqual(leaves(state).map(([k]) => k), ['0.0.0', '0.0.1']);
  assert.equal(commands.flipLeafHinge('0.0.1'), false, 'a 2-door pair leaf cannot hinge on its unsupported centre edge');
  assert.ok(commands.setLeafDecor('0.0.1', 'agc-glass-mirox-silver-mnge'));
  assert.equal(state.fronts?.leaves?.['0.0.1']?.decor, 'agc-glass-mirox-silver-mnge');
  assert.equal(commands.setOpeningLeaves('0.0.1', 2), false, 'already two: nothing to do, no undo step');
  assert.equal(commands.setOpeningLeaves('0.0.0', 3), false, 'no more than MAX_LEAVES');
  steps = 0;
  assert.ok(commands.setOpeningLeaves('0.0.1', 1));
  assert.equal(steps, 1);
  assert.deepEqual(leaves(state).map(([k]) => k), ['0.0.0']);
  assert.ok(!('0.0.1' in (state.fronts?.leaves ?? {})), 'the second leaf\'s settings are not kept');
  assert.deepEqual(frontsProblems(state.fronts!, undefined, platformKnownItems()), []);
});

test('no doors, no leaf to change', () => {
  const state = { ...hinged(), doors: 'none' } as EditorState;
  const commands = createDesignCommands(() => state, {}, { fittings: undefined, items: defaultCatalogPort(), limits: defaultCatalogPort().limits });
  assert.equal(commands.flipLeafHinge('0.0.0'), false);
  assert.equal(commands.setOpeningLeaves('0.0.0', 2), false);
  assert.equal(state.fronts, undefined);
});

test('the cabinet\'s door style, gap and overlay: one undo step each, an overlay the style cannot hang falls back to its own', () => {
  const state = { ...createEditorState(platform), doors: 'hinged' } as EditorState;
  let steps = 0;
  const commands = createDesignCommands(() => state, { checkpoint: () => { steps++; } }, { fittings: undefined, items: defaultCatalogPort(), limits: defaultCatalogPort().limits });
  assert.ok(commands.setFrontOverlay('half'));
  assert.equal(resolveFronts(state).overlay, 'half');
  assert.ok(commands.setFrontStyle('shaker'));
  assert.deepEqual([resolveFronts(state).style, resolveFronts(state).overlay], ['shaker', 'full'], 'Shaker is not hung half overlay');
  assert.equal(commands.setFrontOverlay('half'), false, 'nor can it be set so');
  assert.ok(commands.setFrontReveal(4));
  assert.equal(resolveFronts(state).reveal, 4);
  assert.equal(commands.setFrontReveal(5 as never), false);
  assert.equal(commands.setFrontStyle('nope' as never), false);
  assert.equal(commands.setFrontStyle('shaker'), false, 'no change, no undo step');
  assert.equal(steps, 3);
  assert.deepEqual(frontsProblems(state.fronts!, undefined, platformKnownItems()), []);
  const loaded = projectToScene(deserializeProject(save(scene(state)), platformKnownItems()))!.wardrobes[0]!.state;
  assert.deepEqual(resolveFronts(loaded), resolveFronts(state), 'saved and loaded');
});
