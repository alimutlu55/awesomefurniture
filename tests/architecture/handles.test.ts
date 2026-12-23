import type { HandleSize } from '../../src/design/domain/wardrobe/material-choices';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import { Box3, MeshStandardMaterial, Vector3 } from 'three';
import { handleMesh } from '../../src/view-3d/presentation/hardware';
import assert from 'node:assert/strict';
import { DEFAULT_HANDLE, HANDLES, HANDLE_FINISH_DEFS, HANDLE_KINDS, HANDLE_SOURCE, handleCentres, handleExtent, handleKind, handleLabel, handleSizeFits, resolveHandle, type HandleDef } from '../../src/catalogue/domain/wardrobe/handles';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createProject } from '../../src/design/domain/project/project';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
import { compileFactoryJob } from '../../src/documents/domain/factory/compile-factory-job';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { makePiece } from '../../src/build/domain/make-parts';
import { designerPalettes } from '../../src/catalogue/domain/materials/designer-palettes';
import { KITCHEN_PRESETS, createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { worked } from '../helpers/worked';
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platform = studioContext(platformCatalog());

/** The handle catalogue: every kind and finish walked through, old designs keeping their 128 mm bar in their finish, and
 * Make drilling the chosen handle's centres. */

const defs = HANDLES as readonly HandleDef[];

test('handles · kinds, sizes and finishes are complete', () => {
  assert.equal(new Set(HANDLE_KINDS).size, defs.length, 'kinds are unique');
  for (const h of defs) {
    assert.match(h.key, /^[a-z]+$/, `${h.key}: one lowercase word, it is saved in projects`);
    assert.ok(h.name.length > 0 && h.projectionMm >= 0, `${h.key}: name and projection`);
    const sizes = h.sizes as readonly HandleSize[];
    assert.equal(sizes.length === 0, h.fixing === 'single', `${h.key}: only a one-screw handle has no size`);
    const numbers = sizes.filter((s): s is number => s !== 'full');
    assert.deepEqual(numbers, [...numbers].sort((a, b) => a - b), `${h.key}: sizes smallest first`);
    for (const s of numbers) assert.ok([96, 128, 160, 192, 320].includes(s), `${h.key}: ${s} mm is a sold centre-to-centre`);
    for (const s of sizes) assert.ok(handleSizeFits(PLATFORM_STUDIO, h.key as never, s), `${h.key}: ${s} fits`);
    assert.equal(handleKind(PLATFORM_STUDIO, h.key), h);
  }
  // B87: an unknown id throws, never the first handle instead.
  assert.throws(() => handleKind(PLATFORM_STUDIO, 'b:joinery:oak-bar'), { message: 'Unknown handle: b:joinery:oak-bar' });
  assert.deepEqual(HANDLE_FINISH_DEFS.map(f => f.key), ['matte_black', 'brushed_brass', 'anodized_champagne', 'handleless_tip_on', 'satin_nickel', 'dark_bronze'], 'saved finish keys stay');
  for (const f of HANDLE_FINISH_DEFS) assert.match(f.colour, /^#[0-9a-f]{6}$/, `${f.key}: colour`);
  assert.match(HANDLE_SOURCE, /common practice; check the maker's template/);
});

const scene = (state: EditorDesign): EditorScene => ({ wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 });
const save = (s: EditorScene) => createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('p', 'P'), s));

test('handles · every design saved before handle kinds keeps a 128 mm bar in its own finish', () => {
  const fixtures: EditorDesign[] = [createEditorState(platform),
    ...designerPalettes.map(p => Object.assign(createEditorState(platform), { materials: structuredClone(p.materials) })),
    ...KITCHEN_PRESETS.map(p => Object.assign(createEditorState(platform), createKitchenDesign(PLATFORM_STUDIO, p.unit as never, p.key)) as EditorDesign)];
  for (const state of fixtures) {
    const json = save(scene(state)), back = projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(json))!.wardrobes[0]!.state;
    const handle = resolveHandle(PLATFORM_STUDIO, back.materials);
    assert.deepEqual([handle.kind.key, handle.size, handle.finish], [DEFAULT_HANDLE.kind, DEFAULT_HANDLE.size, state.materials!.handleFinish]);
    assert.ok(!json.includes('handleKind') && !json.includes('handleSize'), 'nothing new is written');
    assert.equal(save(projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(json))!), json, 'same bytes after load and save');
  }
});

test('handles · choosing one is one undo step, saves, and the 128 mm bar is never written', () => {
  const state = createEditorState(platform);
  let steps = 0;
  const commands = createDesignCommands(PLATFORM_STUDIO, worked(() => state), { checkpoint: () => { steps++; } }, { fittings: undefined, items: platform, limits: platform.limits });
  assert.ok(commands.setHandle('knob'));
  assert.equal(steps, 1);
  assert.deepEqual([state.materials!.handleKind, state.materials!.handleSize], ['knob', undefined]);
  commands.setHandle('bar', 192);
  assert.equal(resolveHandle(PLATFORM_STUDIO, state.materials).size, 192);
  commands.setHandle('edge', 999 as never);
  assert.equal(state.materials!.handleSize, 128, 'a size the kind does not come in becomes 128 mm');
  commands.setHandle('profile', 128);
  assert.equal(state.materials!.handleSize, 'full', 'or the kind\'s only size');
  commands.setHandle('edge', 999 as never);
  const json = save(scene(state));
  assert.equal(JSON.parse(json).wardrobes[0].materials.handleKind, 'edge');
  commands.setHandle('bar', 128);
  assert.ok(!('handleKind' in state.materials!) && !('handleSize' in state.materials!));
  const project = JSON.parse(json);
  project.wardrobes[0].materials.handleSize = 100;
  assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(JSON.stringify(project)), /does not come in that size/);
});

function holes(kind: string, size?: HandleSize) {
  const state = createEditorState(platform);
  Object.assign(state, { w: 60, n: 1, doors: 'hinged', secs: [[], [], [], [], [], []] });
  state.materials = { ...state.materials!, handleKind: kind as never, ...(size === undefined ? {} : { handleSize: size }) };
  const input = { pieces: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, design: state }] }, made = makePiece(PLATFORM_STUDIO, input, 1)!;
  const door = made.boards.findIndex(b => b.stock === 'door');
  return { state, made, input, at: made.holes.filter(h => h.kind === 'handle' && h.board === door).map(h => h.at), door: made.boards[door]! };
}

test('handles · Make drills the chosen handle: its centres, one screw, from the back, or none', () => {
  for (const size of [96, 128, 160, 192, 320] as const) {
    const { at } = holes('bar', size);
    assert.equal(at.length, 2, `bar ${size}`);
    assert.ok(Math.abs(Math.abs(at[1]![1] - at[0]![1]) * 10 - size) < .01, `bar ${size}: holes ${size} mm apart`);
  }
  assert.equal(holes('knob').at.length, 1, 'a knob: one screw');
  const edge = holes('edge', 128);
  assert.equal(edge.at.length, 2);
  assert.ok(edge.at.every(p => Math.abs(p[2] - edge.door.z0) < 1e-9), 'an edge pull is screwed from the back');
  assert.equal(holes('recessed', 128).at.length, 0, 'a recessed pull is routed, not drilled');
  const full = holes('full', 'full');
  assert.ok(Math.abs(Math.abs(full.at[1]![1] - full.at[0]![1]) - (full.door.y1 - full.door.y0 - 10)) < .01, 'a full-height bar spans the door less 5 cm each end');
  assert.deepEqual(handleCentres(handleKind(PLATFORM_STUDIO, 'profile'), 'full', 200), []);
  for (const kind of HANDLE_KINDS) assert.deepEqual(holes(kind, (handleKind(PLATFORM_STUDIO, kind).sizes as readonly HandleSize[])[0]).made.findings, [], `${kind}: nothing drilled runs into anything`);
});

test('handles · the hardware list names the kind, size and finish', () => {
  const { input, state } = holes('bar', 320);
  const rows = hardwareList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, input)).flatMap(t => t.rows).filter(r => r[0] === 'Handle');
  assert.deepEqual(rows.map(r => r[1]), [handleLabel(PLATFORM_STUDIO, resolveHandle(PLATFORM_STUDIO, state.materials))]);
  assert.match(rows[0]![1]!, /^Bar handle 320 mm · /);
});

test('handles · identical pulls in different metals are separate purchases in drawings and the factory kit', () => {
  const { input, state } = holes('bridge', 192);
  state.w = 100;
  state.materials = { ...state.materials!, handleFinish: 'satin_nickel' };
  state.fronts = { leaves: { '0.0.0': { handle: { finish: 'dark_bronze' } } } };
  const expected = ['Bridge pull 192 mm · dark bronze', 'Bridge pull 192 mm · satin nickel'];
  const rows = hardwareList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, input)).flatMap(t => t.rows).filter(r => r[0] === 'Handle');
  assert.deepEqual(rows.map(r => r[1]).sort(), expected);
  const pulls = compileFactoryJob(PLATFORM_STUDIO, input).hardware.purchasing.filter(line => line.key === 'handle');
  assert.deepEqual(pulls.map(line => line.size).sort(), expected);
  assert.ok(pulls.every(line => line.qty === 1));
});

test('modern pulls meet the face, rotate for drawers and use the drilling centres shown in Make', () => {
  const material = new MeshStandardMaterial();
  for (const kind of ['bridge', 'bow', 'tbar']) {
    const h = resolveHandle(PLATFORM_STUDIO, { handleKind: kind, handleSize: 192, handleFinish: 'satin_nickel' });
    const { at } = holes(kind, h.size);
    assert.equal(at.length, kind === 'tbar' ? 1 : 2);
    if (at.length === 2) assert.ok(Math.abs(Math.abs(at[1]![1] - at[0]![1]) - 19.2) < .001);
    for (const vertical of [true, false]) {
      const pull = handleMesh(h, 60, material, vertical)!;
      const bounds = new Box3().setFromObject(pull), extent = bounds.getSize(new Vector3());
      assert.equal(pull.children.length, 1, 'one metal mesh');
      assert.ok(Math.abs(bounds.min.z) < .01 && Math.abs(bounds.max.z * 10 - h.kind.projectionMm) < .1, kind);
      assert.equal(extent.y > extent.x, vertical);
      const fit = handleExtent(h, 60);
      assert.ok(Math.abs((vertical ? extent.x : extent.y) - fit.across) < .01, kind + ' width');
      const length = vertical ? extent.y : extent.x;
      assert.ok(length <= fit.along + .001 && length >= fit.along - .2, kind + ' length');
    }
  }
});
