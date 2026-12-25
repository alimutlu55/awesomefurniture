import { test } from 'node:test';
import assert from 'node:assert/strict';
import { besideTools, contextualActions, overflowActions, moreActionsFor, furnitureContexts, usableTools, TOOL_ACTIONS } from '../../src/layout/domain/pieces/contextual-actions.js';
import { heldBySection, opensSection } from '../helpers/left-bar-sections';
import { createNextSteps } from '../../src/editor/presentation/next-steps';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { FURNITURE } from '../../src/furniture/domain/furniture';
import { moduleCapabilities } from '../../src/furniture/domain/part-capabilities';
import { furnishingPiece, fixturePiece } from '../../src/layout/domain/pieces/pieces';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';

// Beside the left bar the toolbar holds what is done to the selection at once; what a person chooses from is a section of the
// left bar, and nothing stands in both (left-bar-sections.ts).
const all = () => true, keys = (list: readonly (readonly string[])[] = []) => list.map(([key]) => key as string);
// That a piece turns where it stands is the room's to say, not its kind's (part-capabilities.ts).
const CAN: Readonly<Record<string, object>> = {
  ...Object.fromEntries(FURNITURE.map(kind => [kind.key, { ...moduleCapabilities(kind), turn: true }])),
  'room-furnishing': furnishingPiece(PLATFORM_STUDIO, { id: 'p1', kind: 'bed' } as never).capabilities, 'room-fixture': fixturePiece(PLATFORM_STUDIO, { id: 'f1', kind: 'toilet', type: 'wall-hung' } as never).capabilities,
};
const SELECTIONS = [...furnitureContexts, 'leaf', 'item', 'divider', 'shelf', 'none', 'all', 'run', 'several', 'placing', 'studio', 'installation', 'fixture', 'make', 'wall', 'opening', 'door', 'ceiling', 'stairs', 'slope',
  'room-fixture', 'room-furnishing'];
const beside = (selection: string, allowed: (key: string) => boolean = all) => besideTools(selection, CAN[selection], allowed, TOOL_ACTIONS);

test('no tool of the bar opens a section of the left bar or stands in one, and none stands twice', () => {
  for (const selection of SELECTIONS) {
    const shown = keys(beside(selection)), has = usableTools(selection, CAN[selection]);
    assert.deepEqual(shown.filter(key => opensSection(key, has) || heldBySection(key)), [], selection);
    assert.equal(new Set(shown).size, shown.length, `${selection}: ${shown.join(', ')}`);
  }
});

test('a phone has every tool a wider screen has in its left bar and toolbar together, and no tool of a phone is lost there', () => {
  for (const selection of SELECTIONS) {
    const can = CAN[selection], wide = new Set(keys(beside(selection))), bar = contextualActions(selection, can);
    const phone = keys([...bar, ...overflowActions(selection, can), ...(bar.some(([key]) => key === 'more') ? moreActionsFor(selection, all, can) ?? [] : [])]).filter(key => !['more', 'undo', 'redo'].includes(key));
    assert.deepEqual(phone.filter(key => !wide.has(key) && !opensSection(key, phone) && !heldBySection(key)), [], `${selection}: neither in the left bar nor on the toolbar`);
  }
});

test('each selection has the tools that act on it at once, in one order, and last what takes it away', () => {
  const piece = ['open-fronts', 'duplicate', 'copy-finish', 'turn-piece', 'measure', 'reset', 'remove'];
  const expected: Readonly<Record<string, readonly string[]>> = {
    none: ['measure'], all: ['open-all', 'measure', 'select-several'], run: ['open-all', 'measure', 'select-several'], wardrobe: piece, kitchen: piece,
    leaf: ['leaf-open', 'leaf-hinge', 'leaves-1', 'leaves-2', 'leaf-facts', 'leaf-remove'], item: ['open-drawer', 'stores', 'item-hinge', 'duplicate', 'remove'], divider: ['duplicate', 'remove'],
    several: ['line-up', 'several-duplicate', 'several-done'], make: ['make-done'], placing: [], installation: ['duplicate', 'copy-finish', 'remove'],
    studio: ['draw-wall', 'measure'], wall: ['split', 'remove'], opening: ['duplicate', 'remove'], door: ['door-opens', 'duplicate', 'remove'], stairs: ['flip', 'remove'], slope: ['slope-wall', 'remove'],
    'room-furnishing': ['turn', 'duplicate', 'remove'], 'room-fixture': ['duplicate', 'remove'],
  };
  for (const [selection, tools] of Object.entries(expected)) assert.deepEqual(keys(beside(selection)), tools, selection);
  assert.ok(!keys(besideTools('wardrobe', { ...CAN.wardrobe, turn: undefined }, all)).includes('turn-piece'), 'a hung piece does not turn');
});

test('a tool that is switched off stands nowhere', () => {
  assert.deepEqual(keys(beside('all', key => key !== 'open-all')), ['measure', 'select-several']);
});

const wardrobe = (change: object = {}) => ({ ...createEditorState(PLATFORM_STUDIO), ...change });
const scene = (states: readonly object[]) => ({ wardrobes: states.map((state, i) => ({ id: i + 1, name: 'Piece ' + (i + 1), state, x: i * 400, y: 0, z: 0, angle: 0 })), activeWardrobe: 1 }) as unknown as EditorScene;
const stepsOf = (selection: string, states: readonly object[] = []) => createNextSteps({ model: { scene: scene(states) }, studioCtx: PLATFORM_STUDIO })(selection);

test('a phone is offered what comes next for the piece that is chosen, and nothing where nothing follows', () => {
  const inside = wardrobe({ secs: [[{ k: 'shelves', h: 60 }]], n: 1, w: 80 }), next = (selection: string, state?: object) => stepsOf(selection, state ? [state] : []).map(({ tool }) => tool);
  assert.deepEqual(next('wardrobe', wardrobe({ secs: [[]], n: 1, w: 80 })), ['auto'], 'a piece with nothing inside');
  assert.deepEqual(next('wardrobe', { ...inside, doors: 'hinged' }), ['make'], 'one that is whole');
  assert.deepEqual(next('wardrobe', wardrobe({ secs: [[]], n: 1, w: 80, doors: 'hinged', dividers: [{ i: 0, orientation: 'horizontal', x: 0, y: 40 }] })), ['make'], 'a fixed shelf is a fitting too');
  for (const selection of ['none', 'all', 'leaf', 'item', 'wall', 'several', 'placing']) assert.deepEqual(next(selection, inside), [], selection);
  const said = (items: readonly object[]) => stepsOf('wardrobe', [wardrobe({ secs: [items], n: 1, w: 80, h: 200, doors: 'none' })])[0]!.text;
  assert.equal(said([{ k: 'drawer', h: 20 }]), 'See how it is built.', 'a piece with room left is not called filled');
  assert.equal(said([{ k: 'shelf', h: 60 }, { k: 'shelf', h: 60 }, { k: 'shelf', h: 65 }]), 'Filled. See how it is built.');
});
