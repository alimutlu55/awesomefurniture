import { PLATFORM_KNOWN } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { projectToScene, sceneToProject } from '../../src/application/projects/editor-mapper';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { PARAMETERS, param, parameter } from '../../src/domain/construction/parameters';
import { automaticEndPanels } from '../../src/domain/kitchen/end-panels';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { endPanelWidthOf } from '../../src/domain/kitchen/panel-values';
import { grilleSwitchedOn, ventilationGrille } from '../../src/domain/kitchen/ventilation';
import { VENT_GRILLE_ENTRY } from '../../src/domain/hardware/kitchen-hardware';
import { createProject } from '../../src/domain/project/project';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { deserializeProject, serializeProject } from '../../src/infrastructure/serialization/project-codec';
import { platformKnownItems } from '../../src/domain/catalog/known-items';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const platformPort = catalogPort(platformCatalog());

/** B54 in the public app: an end panel with no thickness of its own is the carcass board (1.8 cm), a grille switched on
 * sets only the size typed, the three new values fall back to 18, 600 and 100 mm, and a saved value survives save and load. */
const stateOf = (design: EditorDesign) => ({ ...design, sel: 0, item: -1, divider: -1, space: null, open: false });
const room = () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  return { scene, commands: createSceneCommands(() => scene, { catalog: platformPort }) };
};
const assigned = (design: EditorDesign, key: 'endPanelDefaultThickness' | 'ventGrilleWidth' | 'ventGrilleHeight', mm: number) => {
  const next = parameter(key).assign!(design, mm, PLATFORM_KNOWN);
  assert.ok(next, `${key} ${mm}`);
  return next;
};

test('end panels · public: a pane added beside a base unit is 1.8 cm at x 30.9; a standalone pane is 1.8', () => {
  const { commands } = room();
  const base = commands.addKitchenUnit('base')!;
  assert.equal(base.state.construction?.endPanelThicknessMm, undefined);
  const pane = commands.addKitchenUnit('end-panel')!;
  assert.deepEqual([pane.x, pane.state.w, pane.state.d, pane.state.h], [30.9, 1.8, 58, 86]);
  const alone = room().commands.addKitchenUnit('end-panel')!;
  assert.equal(alone.state.w, 1.8);
});

test('end panels · public: a pane added beside a selected filler is 1.8', () => {
  const { commands } = room();
  commands.addKitchenUnit('base');
  assert.equal(commands.addKitchenUnit('filler')!.state.unit, 'filler');
  const pane = commands.addKitchenUnit('end-panel')!;
  assert.deepEqual([pane.state.unit, pane.state.w], ['end-panel', 1.8]);
});

test('vent grille · public: a fridge unit with the width typed has no height and no grille, as before B54', () => {
  const { scene, commands } = room();
  const fridge = commands.addKitchenUnit('fridge-under')!;
  assert.equal(fridge.state.construction?.ventGrilleWidthMm, undefined);
  assert.ok(commands.setKitchenConstruction('ventilationWidth', 45));
  const state = scene.wardrobes[0]!.state;
  assert.deepEqual([state.ventilationWidth, state.ventilationHeight, ventilationGrille(state)], [45, undefined, undefined]);
  assert.ok(commands.setKitchenConstruction('ventilationHeight', 6));
  const done = scene.wardrobes[0]!.state;
  assert.deepEqual(ventilationGrille(done), { x0: 7.5, x1: 52.5, y0: 1, y1: 7, z: 52, width: 45, height: 6 });
});

test('end panels and vent grille · the three values fall back to 18, 600 and 100 mm, and nothing applies the grille ones', () => {
  const base = createKitchenDesign('base', PLATFORM_KNOWN), fridge = createKitchenDesign('base', PLATFORM_KNOWN, 'fridge-under');
  assert.equal(param(base, 'endPanelDefaultThickness', PLATFORM_KNOWN), 18);
  assert.equal(param(base, 'ventGrilleWidth', PLATFORM_KNOWN), 600);
  assert.equal(param(base, 'ventGrilleWidth', PLATFORM_KNOWN), Math.max(...VENT_GRILLE_ENTRY.sizesMm!));
  assert.equal(param(base, 'ventGrilleHeight', PLATFORM_KNOWN), 100);
  assert.deepEqual(parameter('ventGrilleWidth').platform, { min: 450, max: 600, step: 1 });
  assert.equal(endPanelWidthOf(base, PLATFORM_KNOWN), 1.8);
  // A unit that saves no grille size switches on only the size typed.
  assert.equal(grilleSwitchedOn(fridge, 'ventilationWidth', 45), undefined);
  assert.equal(grilleSwitchedOn(fridge, 'ventilationHeight', 6), undefined);
  // On a pane the value is its width; a pane has no grille size.
  const pane = createKitchenDesign('end-panel', PLATFORM_KNOWN);
  assert.equal(param(pane, 'endPanelDefaultThickness', PLATFORM_KNOWN), 18);
  assert.equal(assigned(pane, 'endPanelDefaultThickness', 25).w, 2.5);
  assert.equal(parameter('ventGrilleWidth').appliesTo(pane, PLATFORM_KNOWN), false);
  assert.equal(parameter('endPanelDefaultThickness').appliesTo(createKitchenDesign('filler', PLATFORM_KNOWN), PLATFORM_KNOWN), false, 'a filler has no end panels');
  assert.equal(parameter('endPanelDefaultThickness').appliesTo(createKitchenDesign('sink-top', PLATFORM_KNOWN), PLATFORM_KNOWN), false, 'nor a sink');
});

test('vent grille · switching on: only a size above 0 on a unit with no grille, fitted to the unit', () => {
  const fridge = assigned(assigned(createKitchenDesign('base', PLATFORM_KNOWN, 'fridge-under'), 'ventGrilleWidth', 600), 'ventGrilleHeight', 300);
  assert.equal(grilleSwitchedOn(fridge, 'ventilationWidth', 45), 8, 'no taller than the 8 cm plinth');
  assert.equal(grilleSwitchedOn(fridge, 'ventilationHeight', 6), 60, 'no wider than the 60 cm unit');
  assert.equal(grilleSwitchedOn(fridge, 'ventilationWidth', 0), undefined, 'switching off');
  assert.equal(grilleSwitchedOn(fridge, 'fridgeSplit', 45), undefined, 'another key');
  assert.equal(grilleSwitchedOn({ ...fridge, ventilationWidth: 45 }, 'ventilationHeight', 6), undefined, 'a grille already there');
  assert.equal(grilleSwitchedOn({ ...fridge, ventilationWidth: 0, ventilationHeight: 0 }, 'ventilationHeight', 6), 60, 'both 0 is no grille');
});

test('end panels · a pane made beside a unit keeps none of the unit\'s panel or grille values', () => {
  const base = assigned(assigned(assigned(createKitchenDesign('base', PLATFORM_KNOWN), 'endPanelDefaultThickness', 22), 'ventGrilleWidth', 450), 'ventGrilleHeight', 80);
  const units = [{ id: 1, x: 0, y: 0, z: 29, angle: 0, state: { ...base, endPanelSides: [1] as (-1 | 1)[] } }];
  const [panel] = automaticEndPanels<EditorDesign>(units, PLATFORM_KNOWN);
  assert.equal(panel!.state.w, 2.2);
  assert.equal(panel!.state.construction?.endPanelThicknessMm, undefined);
  assert.equal(panel!.state.construction?.ventGrilleWidthMm, undefined);
  assert.equal(panel!.state.construction?.ventGrilleHeightMm, undefined);
});

test('end panels and vent grille · saved values survive save and load; a project with none reads the fallbacks', () => {
  const roundTrip = (design: EditorDesign) => {
    const scene = { activeWardrobe: 1, nextWardrobeId: 2, wardrobes: [{ id: 1, name: 'K', x: 0, y: 0, z: 0, angle: 0, state: stateOf(design) }] };
    return projectToScene(deserializeProject(serializeProject(sceneToProject(createProject('p', 'Panels'), scene, PLATFORM_KNOWN), platformKnownItems()), platformKnownItems()), PLATFORM_KNOWN)!.wardrobes[0]!.state;
  };
  const design = assigned(assigned(assigned(createKitchenDesign('base', PLATFORM_KNOWN, 'fridge-under'), 'endPanelDefaultThickness', 25), 'ventGrilleWidth', 450), 'ventGrilleHeight', 80);
  const saved = roundTrip(design);
  assert.deepEqual([saved.construction?.endPanelThicknessMm, saved.construction?.ventGrilleWidthMm, saved.construction?.ventGrilleHeightMm], [25, 450, 80]);
  assert.equal(endPanelWidthOf(saved, PLATFORM_KNOWN), 2.5);
  const old = roundTrip(createKitchenDesign('base', PLATFORM_KNOWN, 'fridge-under'));
  assert.deepEqual([old.construction?.endPanelThicknessMm, old.construction?.ventGrilleWidthMm, old.construction?.ventGrilleHeightMm], [undefined, undefined, undefined]);
  assert.deepEqual([param(old, 'endPanelDefaultThickness', PLATFORM_KNOWN), param(old, 'ventGrilleWidth', PLATFORM_KNOWN), param(old, 'ventGrilleHeight', PLATFORM_KNOWN)], [18, 600, 100]);
  assert.equal(endPanelWidthOf(old, PLATFORM_KNOWN), 1.8);
});

test('end panels · guards: three new parameters, one panel-side function', () => {
  const keys = PARAMETERS.map(p => p.key);
  for (const key of ['endPanelDefaultThickness', 'ventGrilleWidth', 'ventGrilleHeight'] as const) assert.equal(keys.filter(k => k === key).length, 1, key);
  for (const key of ['endPanelDefaultThickness', 'ventGrilleWidth', 'ventGrilleHeight'] as const) {
    assert.deepEqual(parameter(key).levels, ['business', 'piece'], key);
    assert.equal(parameter(key).field, false, key);
  }
  assert.doesNotMatch(readFileSync('src/domain/kitchen/kitchen-runs.ts', 'utf8'), /\bsidePanel\b/);
  assert.doesNotMatch(readFileSync('src/domain/kitchen/end-panels.ts', 'utf8'), /export (const|function) (sidePanelThickness|panelAtSide|endPanelThickness)\b/);
});
