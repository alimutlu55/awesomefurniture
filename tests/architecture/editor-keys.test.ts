// What a key does to the piece in view: which one thing Escape lets go of, and what the other keys move, choose, take out or
// add, whatever is chosen at the time. The model and its commands are the real ones; what only the page can do (the panels,
// a gesture, a fitting carried to another bay) is told in words.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { MODS } from '../../src/furniture/domain/wardrobe/catalog.js';
import { bindEscapeKey } from '../../src/editor/presentation/bindings/keyboard.js';
import { createInteractionState } from '../../src/editing/presentation/interaction-state.js';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { createChanges } from '../../src/editing/application/changes';
import { editsOf } from '../helpers/edits';
import { selectionOf } from '../helpers/selection';

type Held = { target?: string; shiftKey?: boolean; ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean; repeat?: boolean };
type Chosen = 'a door' | 'a board' | 'a fitting' | 'a divider' | 'a shelf' | 'its bay' | 'the piece' | 'nothing';

/** A wardrobe of two bays, a door on each: a drawer, folded clothes, free space and a rail in the first, with a divider; a
 * drawer in the second, with a loose shelf. `press` answers what the key did, in words; `kept` when the page does not get the key too. */
function editor(chosen: Chosen, make: { active: boolean } | null = null) {
  const model = createEditorModel(PLATFORM_STUDIO), state = model.activeCabinet().state, told: string[] = [];
  Object.assign(state, { n: 2, doors: 'hinged', secs: [
    [{ k: 'drawer', h: 22 }, { k: 'folded', h: 28 }, { k: 'void', h: 20 }, { k: 'short', h: 60 }], [{ k: 'drawer', h: 22 }], [], [], [], []],
    dividers: [{ i: 0, orientation: 'vertical', x: 45, y0: 155, y1: 200 }, { i: 1, orientation: 'horizontal', y: 120, x0: 0, x1: 95 }] });
  const interaction = createInteractionState(), classes = new Set<string>();
  const root = { activeElement: null as unknown }, wizard = { hidden: true };
  const app = { dataset: {} as Record<string, string>, classList: { contains: (name: string) => classes.has(name) }, getRootNode: () => root, querySelectorAll: () => [] };
  const near = chosen !== 'nothing', inside = near && chosen !== 'the piece';
  const changes = createChanges(), selection = selectionOf(model, { focusOn: near, deep: inside, leaf: chosen === 'a door' ? { wardrobe: 1, bay: 0, key: '0.0.0' } : null,
    board: chosen === 'a board' ? { wardrobe: 1, bay: 0, item: 1, edge: 'top' } : null,
    inside: chosen === 'a shelf' ? { bay: 1, divider: 1 } : chosen === 'a divider' ? { divider: 0 } : chosen === 'a board' || chosen === 'a fitting' ? { item: 1 } : {} }, changes);
  const effects = { checkpoint: () => { told.push('one undo step'); }, discardCheckpoint() {}, workInside() {}, closeInspector() {}, report: (message: string) => { told.push(message); } };
  const commands = createDesignCommands(PLATFORM_STUDIO, () => model.activeCabinet(), effects, { fittings: undefined, items: PLATFORM_STUDIO, limits: PLATFORM_STUDIO.limits });
  const { history } = editsOf(model), fronts = { open: false };
  history.checkpoint = effects.checkpoint;
  let listening: (event: unknown) => void = () => {};
  bindEscapeKey({
    studioCtx: PLATFORM_STUDIO, model, commands, selectionState: selection, changes, interactionState: interaction,
    sceneCommands: createSceneCommands(() => model.scene, { studioCtx: PLATFORM_STUDIO, ...effects }), history, make,
    dom: { window: {}, $: (id: string) => id === '#wizard' ? wizard : id === '#app' ? app : { click: () => { classes.delete('props-open'); told.push('panel closed'); } } },
    interactions: { cancelMovement: () => { interaction.drag = interaction.moveMode = null; }, keyboardMove: (key: string) => told.push('fitting carried ' + key.slice(5).toLowerCase()) },
    inspector: { hidePop() {}, clearFocus: () => told.push('piece let go'), itemAction: (what: string) => told.push('board: ' + what), goUp: (to: string) => told.push('up to the ' + to) },
    planner: { closeWizard: () => { wizard.hidden = true; told.push('Auto design closed'); } }, shell: { toast: (message: string) => told.push(message) },
    doors: { back: () => { const was = fronts.open; fronts.open = false; if (was) told.push('Fronts closed'); return was; } },
    lifetime: { listen: (_target: unknown, _type: string, run: typeof listening) => { listening = run; } },
  } as unknown as Parameters<typeof bindEscapeKey>[0]);

  const seen = () => ({ turned: model.activeCabinet().angle, bay: model.activeCabinet().chosen.bay + 1, fitting: model.activeCabinet().chosen.item + 1, fittings: state.secs.flat().map(item => item.k),
    divider: state.dividers.find(d => d.orientation === 'vertical')?.x, shelf: state.dividers.find(d => d.orientation === 'horizontal')?.y,
    doors: piecefronts(PLATFORM_STUDIO, state).fronts.map(front => front.leaf).join(' '), door: !!selection.leaf, board: !!selection.board });
  function press(key: string, { target = 'CANVAS', ...held }: Held = {}) {
    const before = seen(); let kept = false;
    told.length = 0;
    listening({ key, target: { tagName: target, closest: () => null }, preventDefault: () => { kept = true; }, ...held });
    const after = seen(), changed = (Object.keys(after) as (keyof typeof after)[]).filter(name => JSON.stringify(after[name]) !== JSON.stringify(before[name]));
    const words = changed.map(name => name === 'door' || name === 'board' ? name + ' let go'
      : name === 'fittings' ? (after.fittings.length > before.fittings.length ? 'added ' : 'left ') + after.fittings.join(' ') : `${name} ${after[name] || 'none'}`);
    return [...told, ...words, ...kept ? ['kept'] : []].join(', ') || 'nothing';
  }
  return { press, selection, interaction, state, model, classes, wizard, fronts, root, app };
}

/** What is left once the thing chosen is taken out, and nothing else with it. */
const TAKEN_OUT: Partial<Record<Chosen, string>> = { 'a door': 'one undo step, doors 0.1.0 0.2.0 1.0.0 1.0.1, door let go, kept', 'a board': 'board: del, kept',
  // The doors over the spaces the divider parted are one space's again.
  'a fitting': 'one undo step, fitting none, left drawer void short drawer, kept', 'a divider': 'one undo step, divider none, doors 0.0.0 0.0.1 1.0.0 1.0.1, kept', 'a shelf': 'one undo step, shelf none, kept' };
/** What each key does with each thing chosen; `else` with every other. */
const DOES: Record<string, Partial<Record<Chosen, string>> & { else: string }> = {
  'Escape': { 'a door': 'door let go', 'a board': 'board let go', 'a fitting': 'up to the section', 'a divider': 'up to the section', 'a shelf': 'up to the section',
    'its bay': 'up to the wardrobe', else: 'piece let go' },
  // R turns the piece; with a part of it chosen it does nothing, and with no piece chosen it is the letter of the shoe shelves.
  'r': { 'its bay': 'one undo step, turned 90, kept', 'the piece': 'one undo step, turned 90, kept', 'nothing': 'one undo step, added drawer folded void short shoe drawer', else: 'nothing' },
  'ArrowRight': { 'a door': 'bay 2, door let go', 'a board': 'bay 2, fitting none, board let go', 'a fitting': 'bay 2, fitting none', 'a shelf': 'bay 1', else: 'bay 2' },
  'ArrowLeft': { 'a door': 'bay 2, door let go', 'a board': 'bay 2, fitting none, board let go', 'a fitting': 'bay 2, fitting none', 'a shelf': 'bay 1', else: 'bay 2' },
  // Up from the folded clothes is the rail: free space is not a thing.
  'ArrowUp': { 'a door': 'fitting 1, door let go, kept', 'a board': 'fitting 4, board let go, kept', 'a fitting': 'fitting 4, kept', else: 'fitting 1, kept' },
  'ArrowDown': { 'a door': 'fitting 4, door let go, kept', 'a board': 'fitting 1, board let go, kept', 'a fitting': 'fitting 1, kept', 'a shelf': 'fitting 1, kept', else: 'fitting 4, kept' },
  'Shift ArrowUp': { 'a door': 'fitting 1, door let go, kept', 'a board': 'fitting carried up, kept', 'a fitting': 'fitting carried up, kept', 'a divider': 'kept', 'a shelf': 'one undo step, shelf 121, kept', else: 'fitting 1, kept' },
  'Shift ArrowDown': { 'a door': 'fitting 4, door let go, kept', 'a board': 'fitting carried down, kept', 'a fitting': 'fitting carried down, kept', 'a divider': 'kept', 'a shelf': 'one undo step, shelf 119, kept', else: 'fitting 4, kept' },
  'Shift ArrowRight': { 'a door': 'bay 2, door let go', 'a board': 'fitting carried right, kept', 'a fitting': 'fitting carried right, kept', 'a divider': 'one undo step, divider 46, kept', 'a shelf': 'kept', else: 'bay 2' },
  'Shift ArrowLeft': { 'a door': 'bay 2, door let go', 'a board': 'fitting carried left, kept', 'a fitting': 'fitting carried left, kept', 'a divider': 'one undo step, divider 44, kept', 'a shelf': 'kept', else: 'bay 2' },
  // Both take out what is chosen, whatever it is. With nothing chosen in the bay Backspace takes its topmost fitting; Delete does nothing.
  'Backspace': { ...TAKEN_OUT, 'nothing': 'kept', else: 'one undo step, left drawer folded void drawer, kept' },
  'Delete': { ...TAKEN_OUT, else: 'nothing' },
  'd': { 'a board': 'one undo step, fitting none, added drawer folded void short drawer drawer', 'a fitting': 'one undo step, fitting none, added drawer folded void short drawer drawer',
    else: 'one undo step, added drawer folded void short drawer drawer' },
};
const CHOSEN: Chosen[] = ['a door', 'a board', 'a fitting', 'a divider', 'a shelf', 'its bay', 'the piece', 'nothing'];

for (const chosen of CHOSEN) test(`the keys with ${chosen} chosen`, () => {
  for (const [keys, does] of Object.entries(DOES)) {
    const key = keys.split(' ').at(-1)!;
    assert.equal(editor(chosen).press(key, { shiftKey: keys.startsWith('Shift ') }), does[chosen] ?? does.else, keys);
  }
});

test('a sliding leaf stays, and so does what is behind it: it goes only with its piece\'s doors', () => {
  for (const key of ['Backspace', 'Delete']) {
    const e = editor('a door');
    Object.assign(e.state, { fronts: { sliding: {} } }); e.selection.change({ leaf: { wardrobe: 1, bay: 0, key: 'sliding:0' } });
    assert.equal(e.press(key), 'kept', key);
  }
});

test('Escape lets go of one thing at a press, the outermost open thing first', () => {
  const e = editor('a door');
  e.wizard.hidden = false; e.classes.add('props-open'); e.fronts.open = true;
  assert.equal(e.press('Escape'), 'Auto design closed');
  assert.equal(e.press('Escape'), 'panel closed');
  assert.equal(e.press('Escape'), 'Fronts closed');
  assert.equal(e.press('Escape'), 'door let go');
  assert.equal(e.press('Escape'), 'up to the wardrobe');
});

test('Escape during a move cancels it and lets go of nothing else, and what the pointer then does is no tap', () => {
  for (const gesture of ['drag', 'moveMode'] as const) {
    const e = editor('a door');
    e.wizard.hidden = false; e.fronts.open = true;
    Object.assign(e.interaction, { [gesture]: {} });
    e.interaction.ptrs.set(1, {});
    assert.equal(e.press('Escape'), 'Move cancelled.', gesture);
    assert.deepEqual([e.interaction.ptrs.size, e.interaction.moved], [0, 99]);
    assert.equal(e.press('Escape'), 'Auto design closed', 'the next press goes on from there');
  }
});

test('a cancelled move and a closed panel end the key; after every other release Escape goes on to the keys below', t => {
  // No key below answers to Escape, so the shoe shelves are given it as their letter here: they are added where it went on.
  const shoes = (MODS as Record<string, { k: string }>).shoe!, letter = shoes.k;
  shoes.k = 'Escape';
  t.after(() => { shoes.k = letter; });
  const goesOn = (chosen: Chosen, set: (e: ReturnType<typeof editor>) => void = () => {}) => { const e = editor(chosen); set(e); return /\bshoe\b/.test(e.press('Escape')); };
  assert.equal(goesOn('a door', e => { e.interaction.drag = {} as never; }), false, 'a drag cancelled');
  assert.equal(goesOn('a door', e => { e.interaction.moveMode = {} as never; }), false, 'a move cancelled');
  assert.equal(goesOn('a door', e => { e.classes.add('props-open'); }), false, 'the panel closed');
  assert.equal(goesOn('a door', e => { e.wizard.hidden = false; }), true, 'Auto design closed');
  assert.equal(goesOn('a door', e => { e.fronts.open = true; }), true, 'Fronts closed');
  for (const chosen of CHOSEN) assert.equal(goesOn(chosen), true, chosen);
});

test('a key for a field, a button, the browser or Auto design leaves the piece as it is; Escape is heard everywhere', () => {
  const keys = Object.keys(DOES).filter(key => key !== 'Escape').map(keys => keys.split(' ').at(-1)!);
  const elsewhere: [string, Held][] = [...['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].map((target): [string, Held] => [target, { target }]), ['Ctrl', { ctrlKey: true }], ['Alt', { altKey: true }], ['Cmd', { metaKey: true }]];
  for (const [name, held] of elsewhere) {
    for (const key of keys) assert.equal(editor('a fitting').press(key, held), 'nothing', `${name} ${key}`);
    assert.equal(editor('a fitting').press('Escape', held), 'up to the section', name);
  }
  const e = editor('a fitting');
  e.wizard.hidden = false;
  for (const key of keys) assert.equal(e.press(key), 'nothing', `Auto design ${key}`);
});

test('R turns the piece once a press, and not while a hand is on something else', () => {
  assert.equal(editor('the piece').press('R', { shiftKey: true }), 'one undo step, turned 90, kept');
  assert.equal(editor('the piece').press('r', { repeat: true }), 'kept', 'a held key does not spin it');
  const quiet = (held: string, set: (e: ReturnType<typeof editor>) => void) => { const e = editor('the piece'); set(e); assert.equal(e.press('r'), 'nothing', held); };
  quiet('a field of the page', e => { e.root.activeElement = { closest: () => ({}) }; });
  quiet('a value slid by its label', e => { e.app.dataset.scrubbing = ''; });
  for (const gesture of ['drag', 'moveMode', 'wardrobeGesture', 'rotationGesture'] as const) quiet(gesture, e => { Object.assign(e.interaction, { [gesture]: {} }); });
});

test('where R does not turn a piece it adds the shoe shelves, as every fitting letter does', () => {
  const shoes = 'one undo step, added drawer folded void short shoe drawer';
  const e = editor('the piece'), plan = editor('the piece');
  e.selection.change({ focusOn: false, room: { kind: 'wall', id: 'w1' } }); plan.selection.change({ viewMode: 'studio', studioView: '2d' });
  assert.equal(e.press('r'), shoes, 'a wall chosen');
  assert.equal(plan.press('r'), 'nothing', 'in the plan no letter adds a fitting');
  assert.equal(editor('the piece', { active: true }).press('r'), shoes, 'Make open');
});

test('in a bay with nothing in it the arrows find nothing and Backspace takes nothing', () => {
  const e = editor('its bay');
  e.state.secs[0] = [];
  for (const key of ['ArrowUp', 'ArrowDown', 'Backspace']) assert.equal(e.press(key), 'kept', key);
});
