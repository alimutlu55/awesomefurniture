import type { DesignFronts } from '../../src/design/domain/wardrobe/front-settings';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { hangsItsFront } from '../../src/furniture/domain/kitchen/fitting-fronts';
import type { ProjectDocument } from '../../src/design/domain/project/project';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import { PLATFORM_OFFER } from './platform-offer';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { generateDesignedLayouts } from '../../src/planner/domain/wardrobe-composer';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createProject } from '../../src/design/domain/project/project';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createDesignSpecJsonSchema, createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { SHAPE_TEMPLATES, createFromTemplate } from '../../src/furniture/domain/wardrobe/shape/shape-templates';
import { maxHeight } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { KITCHEN_PRESETS, createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { resolveFronts } from '../../src/furniture/domain/wardrobe/front-styles';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { worked } from '../helpers/worked';
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());

/** Fronts (style, overlay, reveal, per-opening settings) save, load and travel in specs; defaults are never written,
 * and every design saved before fronts existed opens and saves to the same bytes. */

const scene = (...states: EditorDesign[]): EditorScene =>
  ({ wardrobes: states.map((state, i) => ({ id: i + 1, name: `W${i + 1}`, x: i * 300, y: 0, z: 0, angle: 0, state, chosen: nothingChosen() })), activeWardrobe: 1, nextWardrobeId: states.length + 1 });
const save = (s: EditorScene) => createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('p', 'P'), s));
const reopen = (json: string) => projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(json))!;

/** Designs as the editor makes them: every wardrobe shape, planned by Auto design, and every kitchen preset. */
function fixtures(): EditorDesign[] {
  const wardrobes = SHAPE_TEMPLATES.map(t => {
    const state = createEditorState(platformPort), start = createFromTemplate(t.id, { studioCtx: PLATFORM_STUDIO, w: state.w, h: state.h, maxN: 6 });
    Object.assign(state, { shape: start.shape, n: start.n, wt: start.wt, h: maxHeight(start.shape) });
    const best = generateDesignedLayouts(PLATFORM_STUDIO, createWardrobeGeometry(PLATFORM_STUDIO, () => state).plannerConfig())[0];
    if (best) createDesignCommands(PLATFORM_STUDIO, worked(() => state), {}, { fittings: undefined, items: platformPort, limits: platformPort.limits }).applyProposal(best as never);
    return state;
  });
  const kitchens = KITCHEN_PRESETS.map(p => Object.assign(createEditorState(platformPort), createKitchenDesign(PLATFORM_STUDIO, p.unit as never, p.key)) as EditorDesign);
  return [createEditorState(platformPort), ...wardrobes, ...kitchens];
}

test('fronts · every fixture project opens and saves to the same bytes', () => {
  for (const state of fixtures()) {
    const json = save(scene(state));
    // A design that never set its fronts writes none, but for the openings its fittings' hung fronts close (C2: a fridge's
    // door, a flap, a corner's front, a cover), each with its type and nothing else (kitchen/fitting-fronts.ts).
    const leaves = (JSON.parse(json) as ProjectDocument).wardrobes.flatMap(w => w.fronts ? [w.fronts] : []);
    assert.ok(leaves.every(f => Object.keys(f).join() === 'leaves' && Object.values(f.leaves!).every(l => Object.keys(l).join() === 'type')),
      'a design that never set its fronts writes none but its fittings\' front types');
    assert.equal(leaves.length > 0, state.secs.some(sec => sec.some(it => hangsItsFront(it.k))), 'only a piece with a fitting\'s hung front writes them');
    assert.equal(save(reopen(json)), json, `${state.shape?.template ?? state.unit ?? 'regular'}: unchanged after load and save`);
  }
});

test('fronts · style, overlay, reveal and per-opening settings round-trip', () => {
  const state = createEditorState(platformPort);
  Object.assign(state, { n: 2, wt: [100, 100, 100, 100, 100, 100] });
  const fronts: DesignFronts = { style: 'shaker', overlay: 'inset', reveal: 3, leaves: { '0.0': { leaves: 2 }, '1.0.1': { hinge: 'left' } } };
  state.fronts = fronts;
  const json = save(scene(state)), back = reopen(json).wardrobes[0]!.state;
  assert.deepEqual(back.fronts, fronts);
  assert.equal(save(reopen(json)), json, 'stable after a second save');
});

test('fronts · defaults are never written', () => {
  const plain = createEditorState(platformPort), explicit = createEditorState(platformPort);
  explicit.fronts = { style: 'slab', overlay: 'full', reveal: 2, leaves: { '0.0': {} } };
  assert.equal(save(scene(explicit)), save(scene(plain)));
  const shaker = createEditorState(platformPort);
  shaker.fronts = { style: 'shaker', overlay: 'full', reveal: 2 };
  assert.deepEqual(JSON.parse(save(scene(shaker))).wardrobes[0].fronts, { style: 'shaker' }, 'only what differs from the default');
});

test('fronts · unknown values are refused with a clear error', () => {
  const bad = (fronts: unknown) => {
    const project = JSON.parse(save(scene(createEditorState(platformPort))));
    project.wardrobes[0].fronts = fronts;
    try { createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(JSON.stringify(project)); } catch (e) { return (e as { issues: { message: string }[] }).issues.map(i => i.message).join('\n'); }
    return 'accepted';
  };
  assert.match(bad({ style: 'gothic' }), /Unknown front style "gothic": use slab, shaker, profiled, rail/);
  assert.match(bad({ overlay: 'flush' }), /Unknown front overlay "flush": use full, half, inset/);
  assert.match(bad({ reveal: 5 }), /Unknown reveal \(mm\) 5: use 2, 3, 4/);
  assert.match(bad({ style: 'shaker', overlay: 'half' }), /shaker front cannot be hung half: use full, inset/);
  assert.match(bad({ leaves: { '4.0': { leaves: 2 } } }), /no bay 4/);
  assert.match(bad({ leaves: { left: {} } }), /"left" is not a door opening/);
  assert.match(bad({ leaves: { '0.0': { leaves: 9 } } }), /0 \(left open\) to 2 leaves/);
  assert.equal(bad({ leaves: { '0.0': { leaves: 0 } } }), 'accepted', 'an opening left open, with no door (a sketch draws one)');
  assert.match(bad({ leaves: { '0.0.1': { leaves: 2 } } }), /on the opening \(0\.0\)/);
  assert.match(bad({ colour: 'red' }), /colour/);
});

test('fronts · a design saved before styles keeps the style its materials name', () => {
  const state = createEditorState(platformPort);
  state.materials = { ...state.materials!, frontProfile: 'micro_shaker' };
  assert.equal(resolveFronts(PLATFORM_STUDIO, state).style, 'shaker');
  assert.deepEqual(resolveFronts(PLATFORM_STUDIO, createEditorState(platformPort)), { style: 'slab', overlay: 'full', reveal: 2, leaves: {}, openByDefault: false });
});

test('fronts · a spec accepts, validates and builds them', () => {
  const spec = createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, wardrobes: [{ width: 200, fronts: { style: 'profiled', reveal: 4, leaves: { '0.0': { hinge: 'right' } } } }] });
  const built = buildFromSpec(spec, 'p', { offer: PLATFORM_OFFER });
  assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
  assert.deepEqual(built.project.wardrobes[0]!.fronts, { style: 'profiled', reveal: 4, leaves: { '0.0': { hinge: 'right' } } });
  assert.throws(() => createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, wardrobes: [{ fronts: { style: 'gothic' } }] }), /wardrobes\.0\.fronts\.style: Unknown front style "gothic"/);
  assert.throws(() => createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, wardrobes: [{ fronts: { style: 'rail', overlay: 'inset' } }] }), /wardrobes\.0\.fronts: A handle rail front cannot be hung inset/);
  const far = buildFromSpec(createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, wardrobes: [{ width: 100, fronts: { leaves: { '5.0': { leaves: 2 } } } }] }), 'p', { offer: PLATFORM_OFFER });
  assert.equal(far.ok, false);
  assert.deepEqual(!far.ok && far.problems.map(p => p.path), ['wardrobes[0].fronts']);
  const schema = JSON.stringify(createDesignSpecJsonSchema(platformStudio()));
  assert.match(schema, /"fronts"/);
  assert.match(schema, /How the fronts are made/);
});
