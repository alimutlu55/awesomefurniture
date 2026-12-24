import { test } from 'node:test';
import assert from 'node:assert/strict';
import { page } from '../helpers/browser-page';
import { besideTools, contextualActions, overflowActions, moreActionsFor, furnitureContexts, usableTools, TOOL_ACTIONS } from '../../src/layout/domain/pieces/contextual-actions.js';
import { onSectionPage, opensSection } from '../../src/layout/domain/pieces/left-bar-sections';
import { createToolbarNextStep, type NextStep } from '../../src/kit/presentation/toolbar-next-step';
import { createNextSteps } from '../../src/editor/presentation/next-steps';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { FURNITURE } from '../../src/furniture/domain/furniture';
import { moduleCapabilities } from '../../src/furniture/domain/part-capabilities';
import { furnishingPiece, fixturePiece } from '../../src/layout/domain/pieces/pieces';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';

// Beside the left bar the toolbar holds what is done to the selection at once; what a person chooses from is a section of the
// left bar, and nothing stands in both (docs/superpowers/plans/2026-12-24-left-bar.md).
const all = () => true, keys = (list: readonly (readonly string[])[] = []) => list.map(([key]) => key as string);
// That a piece turns where it stands is the room's to say, not its kind's (part-capabilities.ts).
const CAN: Readonly<Record<string, object>> = {
  ...Object.fromEntries(FURNITURE.map(kind => [kind.key, { ...moduleCapabilities(kind), turn: true }])),
  'room-furnishing': furnishingPiece(PLATFORM_STUDIO, { id: 'p1', kind: 'bed' } as never).capabilities, 'room-fixture': fixturePiece(PLATFORM_STUDIO, { id: 'f1', kind: 'toilet', type: 'wall-hung' } as never).capabilities,
};
const { document } = page.window as unknown as { document: Document };
const SELECTIONS = [...furnitureContexts, 'leaf', 'item', 'divider', 'shelf', 'none', 'all', 'run', 'several', 'placing', 'studio', 'installation', 'fixture', 'make', 'wall', 'opening', 'door', 'ceiling', 'stairs', 'slope',
  'room-fixture', 'room-furnishing'];
const beside = (selection: string, allowed: (key: string) => boolean = all) => besideTools(selection, CAN[selection], allowed, TOOL_ACTIONS);

test('no tool of the bar or of its More opens a section of the left bar, and none stands twice', () => {
  for (const selection of SELECTIONS) {
    const { bar, more, leave } = beside(selection), shown = keys([...bar, ...more, ...(leave ? [leave] : [])]);
    const has = usableTools(selection, CAN[selection], all, true);
    assert.deepEqual(shown.filter(key => opensSection(key, has) || onSectionPage(key)), [], selection);
    assert.equal(new Set(shown).size, shown.length, `${selection}: ${shown.join(', ')}`);
  }
  assert.ok(!keys(beside('all').more).includes('share') && keys(moreActionsFor('all', all)).includes('share'), 'Share is a line of Make beside the bar, and in More on a phone');
});

test('a phone has every tool a wider screen has in its left bar and toolbar together, and no tool of a phone is lost there', () => {
  for (const selection of SELECTIONS) {
    const can = CAN[selection], { bar, more, leave } = beside(selection), wide = new Set(keys([...bar, ...more, ...(leave ? [leave] : [])]));
    const phone = keys([...contextualActions(selection, can), ...overflowActions(selection, can), ...(contextualActions(selection, can).some(([key]) => key === 'more') ? moreActionsFor(selection, all, can) ?? [] : [])])
      .filter(key => !['more', 'undo', 'redo', 'remove', 'leaf-remove'].includes(key));
    assert.deepEqual(phone.filter(key => !wide.has(key) && !opensSection(key, phone) && !onSectionPage(key)), [], `${selection}: neither opened by the left bar nor on the bar`);
  }
});

test('each selection has the tools that act on it at once, in one order', () => {
  const expected: Readonly<Record<string, readonly string[]>> = {
    none: ['plan', 'measure'], all: ['open-all', 'measure', 'select-several', 'plan'], run: ['open-all', 'measure', 'select-several', 'plan'],
    wardrobe: ['open-fronts', 'duplicate', 'turn-piece', 'measure'], kitchen: ['open-fronts', 'duplicate', 'turn-piece', 'measure'],
    leaf: ['leaf-open', 'leaf-hinge', 'leaves-1', 'leaves-2', 'leaf-facts'], item: ['open-drawer', 'duplicate', 'stores', 'item-hinge'], divider: ['duplicate'],
    several: ['line-up', 'several-duplicate', 'copy-finish'], make: ['make-assembly', 'make-fronts', 'make-measures', 'make-view'],
    studio: ['plan', 'measure'], wall: ['split', 'plan', 'measure'], opening: ['duplicate'], door: ['door-opens', 'duplicate'], stairs: ['flip'], slope: ['slope-wall'], placing: [], 'room-furnishing': ['furnishing-type', 'turn', 'duplicate'], 'room-fixture': ['fixture-type', 'duplicate'],
  };
  for (const [selection, tools] of Object.entries(expected)) assert.deepEqual(keys(beside(selection).bar), tools, selection);
  assert.ok(!keys(besideTools('wardrobe', { ...CAN.wardrobe, turn: undefined }, all).bar).includes('turn-piece'), 'a hung piece does not turn');
  assert.deepEqual(['make', 'several', 'wardrobe'].map(selection => beside(selection).leave?.[0]), ['make-done', 'several-done', undefined], 'the arrow back leaves Make and Select several');
  assert.deepEqual(keys(beside('make').more), [], 'Make has its own tools and no other');
});

test('a tool that is switched off stands nowhere', () => {
  const { bar } = beside('all', key => !['plan', 'open-all'].includes(key));
  assert.deepEqual(keys(bar), ['measure', 'select-several']);
});

const wardrobe = (change: object = {}) => ({ ...createEditorState(PLATFORM_STUDIO), ...change });
const scene = (states: readonly object[]) => ({ wardrobes: states.map((state, i) => ({ id: i + 1, name: 'Piece ' + (i + 1), state, x: i * 400, y: 0, z: 0, angle: 0 })), activeWardrobe: 1 }) as unknown as EditorScene;
const stepsOf = (selection: string, states: readonly object[] = []) => createNextSteps({ model: { scene: scene(states) }, studioCtx: PLATFORM_STUDIO })(selection);

test('every selection has a next step that its tools can do now', () => {
  const inside = wardrobe({ secs: [[{ k: 'shelves', h: 60 }]], n: 1, w: 80 }), steps = (selection: string, state?: object) => {
    const usable = [...usableTools(selection, undefined, all, true), 'fit-run'];
    return stepsOf(selection, state ? [state] : []).filter(step => usable.includes(step.tool)).map(step => step.label);
  };
  assert.deepEqual(steps('none'), ['Add furniture']);
  for (const selection of ['all', 'run', 'make']) assert.deepEqual(steps(selection, inside), ['Get the drawings'], selection);
  assert.deepEqual(steps('several', inside), ['Done']);
  assert.deepEqual(steps('studio'), ['Add to room']);
  assert.deepEqual(steps('wall'), ['Add a window']);
  assert.deepEqual(steps('leaf', inside), ['Change the style', 'Change the finish']);
  assert.deepEqual(steps('item', inside), ['Change the front', 'Change the finish']);
  assert.deepEqual(steps('wardrobe', wardrobe({ secs: [[]], n: 1, w: 80 })), ['Fill it for me', 'Add fittings']);
  assert.deepEqual(steps('wardrobe', { ...inside, doors: 'none' }), ['Add doors', 'See how it is built', 'Get the drawings']);
  assert.deepEqual(steps('wardrobe', { ...inside, doors: 'hinged' }), ['See how it is built', 'Get the drawings']);
  assert.deepEqual(steps('placing', inside), [], 'nothing follows while a board is being placed');
});

test('a kitchen cabinet that hangs its own fronts is not offered doors', () => {
  const labels = stepsOf('kitchen', [createKitchenDesign(PLATFORM_STUDIO, 'base')]).map(step => step.label);
  assert.ok(!labels.includes('Add doors'), labels.join(', '));
});

test('the button shows the first step whose section is not open; with none left, what to do in the open one', () => {
  const taken: string[] = [];
  const next = createToolbarNextStep(document, { take: (step: NextStep) => { taken.push(step.step); } });
  const button = next.element.querySelector('button')!, hint = next.element.querySelector('p')!, open = new Set<string>(), show = (selection: string) => next.render(stepsOf(selection, [wardrobe({ secs: [[]], n: 1, w: 80 })]), tool => open.has(tool));
  show('none');
  assert.deepEqual([next.element.hidden, button.hidden, hint.hidden, button.querySelector('b')!.textContent], [false, false, true, 'Add furniture']);
  open.add('add'); show('none');
  assert.deepEqual([next.element.hidden, button.hidden, hint.hidden, hint.textContent], [false, true, false, 'Pick a piece on the left, or drag it into the room.']);
  open.clear(); open.add('leaf-front'); show('leaf');
  assert.equal(button.querySelector('b')!.textContent, 'Change the finish');
  button.click();
  assert.deepEqual(taken, ['front-finish']);
  open.clear(); show('leaf');
  assert.equal(button.querySelector('b')!.textContent, 'Change the style');
  show('item');
  assert.equal(button.querySelector('b')!.textContent, 'Change the front', 'the same step, in a drawer’s words');
  next.render([], () => false);
  assert.equal(next.element.hidden, true);
});
