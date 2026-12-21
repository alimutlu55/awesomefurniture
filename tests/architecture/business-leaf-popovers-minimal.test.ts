import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import { createEditorState } from '../../src/application/projects/editor-state';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformStudio } from '../../src/domain/catalog/studio-context';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import { resolveMaterials } from '../../src/domain/materials/configured-materials';
import { createProject } from '../../src/domain/project/project';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { createLeafPopovers } from '../../src/presentation/editor/leaf-popovers';
import { alone } from './rule-fixtures';
const installedPort = () => catalogPort(testCatalog);

/** B68 with minimal installed: the per-door popovers list what it offers (1 style, 1 handle, 1 handle finish, 1 front
 * material), and a saved door holding a material it does not offer still opens, draws and shows it chosen (D3). Its own
 * file: it installs a catalog for the whole process. */
const fixture = (name: string) => deserializeBusinessProfile(readFileSync(new URL(`../fixtures/businesses/${name}.json`, import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business: 'minimal', profile: fixture('minimal') });
const testKnown = studioContext(testCatalog);
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: testKnown });
const catalog = catalogPort(testCatalog);
const { leafMaterialPopover, drawerMaterialPopover, leafHandlePopover, leafStylePopover } = createLeafPopovers({ studioCtx: catalog });
const FRONT = 'kronospan-k7166-bs', NOT_OFFERED = 'egger-h3170-st12';

/** Just enough of a document for the popovers: they write `innerHTML` and look up a body to write into. */
function fakeDocument() {
  const element = (): { innerHTML: string; className: string; dataset: Record<string, string>; querySelector: (s: string) => unknown; querySelectorAll: () => never[]; addEventListener: () => void } => {
    const children = new Map<string, ReturnType<typeof element>>();
    const el = {
      innerHTML: '', className: '', dataset: {} as Record<string, string>,
      querySelector: (s: string) => s.includes('reset') ? null : (children.get(s) ?? children.set(s, element()).get(s)),
      querySelectorAll: () => [] as never[],
      addEventListener: () => {},
    };
    return el;
  };
  return { createElement: element } as unknown as Document;
}
/** Everything a popover drew: its own markup and its body's. */
const drawn = (panel: HTMLElement) => {
  const el = panel as unknown as { innerHTML: string; querySelector(s: string): { innerHTML: string } };
  return el.innerHTML + el.querySelector('[data-leaf-body]').innerHTML + el.querySelector('[data-drawer-body]').innerHTML;
};
const ids = (html: string, attr: string) => [...new Set([...html.matchAll(new RegExp(`${attr}="([^"]+)"`, 'g'))].map(m => m[1]))];
const chosen = (html: string, attr: string) => [...html.matchAll(new RegExp(`class="[^"]*\\bon\\b[^"]*" ${attr}="([^"]+)"`, 'g'))].map(m => m[1]);

/** A hinged wardrobe dressed as minimal dresses one: its front material, shaker doors, a matte black knob. */
function door(): EditorState {
  const state = createEditorState(installedPort());
  Object.assign(state, { doors: 'hinged', n: 2 });
  state.materials = { ...resolveMaterials(state), carcassDecorId: FRONT, frontDecorId: FRONT, handleKind: 'knob', handleFinish: 'matte_black', linkedDecors: true };
  state.fronts = { style: 'shaker' };
  state.secs[0] = [{ k: 'drawer', h: 22 }] as never;
  return state;
}
const no = () => true;

test('minimal · the Material popover lists its one front material, the drawer one its one drawer material', () => {
  const html = drawn(leafMaterialPopover(fakeDocument(), door(), '0.0.0', no));
  assert.deepEqual(ids(html, 'data-leaf-decor-id'), [FRONT]);
  const drawer = drawn(drawerMaterialPopover(fakeDocument(), door(), 0, 0, no));
  assert.deepEqual(ids(drawer, 'data-drawer-decor-id'), [FRONT]);
});

test('minimal · the Handle popover lists its one handle and one finish, and no Push to open', () => {
  const html = drawn(leafHandlePopover(fakeDocument(), door(), '0.0.0', no));
  assert.deepEqual(ids(html, 'data-leaf-handle-kind'), ['knob']);
  assert.deepEqual(ids(html, 'data-leaf-handle-finish'), ['matte_black']);
  assert.ok(!html.includes('data-leaf-handle-none'), 'push to open is not offered');
});

test('minimal · the Style popover shows one style card, and no glazing to choose', () => {
  const html = drawn(leafStylePopover(fakeDocument(), door(), '0.0.0', no, no));
  assert.deepEqual(ids(html, 'data-style-key'), ['shaker']);
  assert.deepEqual(ids(html, 'data-leaf-glass-id'), []);
});

test('minimal · a saved door holding a material it does not offer opens, draws, and shows it chosen beside the offered one', () => {
  const saved = door();
  // Saved before the studio narrowed its fronts: slab doors (a shaker front is not made in this oak).
  saved.fronts = { leaves: { '0.0.0': { decor: NOT_OFFERED } } };
  const scene = { wardrobes: [{ id: 1, name: 'Wardrobe 1', x: 0, y: 0, z: 0, angle: 0, state: saved }], activeWardrobe: 1, nextWardrobeId: 2 };
  const json = createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('saved', 'Saved'), scene as never));
  const opened = projectToScene(createProjectCodec({ studioCtx: studioContext(testCatalog) }).deserializeProject(json))!, state = opened.wardrobes[0]!.state as EditorState;
  assert.equal(state.fronts?.leaves?.['0.0.0']?.decor, NOT_OFFERED, 'it opens with its own material');
  assert.ok(JSON.stringify(placePieces(testKnown, alone(state))).includes(NOT_OFFERED), 'and draws in it');
  const html = drawn(leafMaterialPopover(fakeDocument(), state, '0.0.0', no));
  assert.deepEqual(ids(html, 'data-leaf-decor-id').sort(), [FRONT, NOT_OFFERED].sort());
  assert.deepEqual(chosen(html, 'data-leaf-decor-id'), [NOT_OFFERED]);
  // Setting it again is refused; clearing it is not.
  const said: string[] = [], commands = createDesignCommands(testKnown, () => state, { report: m => { said.push(m); } }, { fittings: undefined, items: catalog, limits: catalog.limits });
  assert.equal(commands.setLeafDecor('0.0.1', NOT_OFFERED), false);
  assert.match(said.at(-1) ?? '', / is not offered here\.$/);
  assert.ok(commands.setLeafDecor('0.0.0', null));
});

test('joinery · the Handle popover shows its own handle', () => {
  const resolved = resolveCatalog(fixture('joinery'), { business: 'joinery', assets: '/businesses/joinery/' });
  assert.ok(resolved.ok);
  const joinery = catalogPort(resolved.catalog), state = createEditorState(installedPort());
  const { leafHandlePopover } = createLeafPopovers({ studioCtx: joinery });
  state.doors = 'hinged';
  const html = drawn(leafHandlePopover(fakeDocument(), state, '0.0.0', no));
  assert.ok(ids(html, 'data-leaf-handle-kind').includes('b:joinery:oak-bar'));
});
