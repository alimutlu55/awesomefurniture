// The small bar over a chosen fitting, divider or board: when it is shown, what its buttons say and whether another one can be
// made, and where it stands. The piece and its sizes are the real ones; a centimetre on its front is a pixel of the picture.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { createItemActions } from '../../src/editor/presentation/item-actions.js';
import { createSelectionState } from '../../src/editing/presentation/selection-state.js';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';

type Chosen = 'a fitting' | 'the board under a fitting' | 'a divider' | 'a loose shelf' | 'its bay';
const button = () => ({ title: '', disabled: false, hidden: false, dataset: {} as Record<string, string> });

/** A wardrobe 100 wide and 200 high, its left side 350 pixels from the left of a picture of `width` by `height`, which begins
 * 10 right and 20 below the view. Its floor is `floor` pixels over the bottom of the picture. */
function bar(chosen: Chosen, { width = 800, height = 600, floor = 200, far = 2000 } = {}) {
  const model = createEditorModel(PLATFORM_STUDIO), state = model.activeCabinet().state;
  Object.assign(state, { w: 100, h: 200, d: 60, n: 1, secs: [[{ k: 'drawer', h: 22, y: 0, x: 0, w: 96.4 }, { k: 'folded', h: 28, y: 22, x: 0, w: 96.4 }], [], [], [], [], []],
    dividers: [{ i: 0, orientation: 'vertical', x: 45, y0: 130, y1: 180 }, { i: 0, orientation: 'horizontal', y: 120, x0: 0, x1: 96.4 }] });
  const selection = createSelectionState(), geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => state), group = new THREE.Group();
  Object.assign(selection, { focusOn: true, deep: true });
  if (chosen === 'a fitting') model.choose({ item: 0 });
  if (chosen === 'the board under a fitting') { model.choose({ item: 1 }); selection.board = { wardrobe: 1, bay: 0, item: 1, edge: 'top' }; }
  if (chosen === 'a divider') model.choose({ divider: 0 });
  if (chosen === 'a loose shelf') model.choose({ divider: 1 });
  const cam = new THREE.OrthographicCamera(-400, width - 400, height - floor, -floor, 1, far);
  cam.position.set(0, 0, 500); cam.updateMatrixWorld(true);
  const buttons = { dup: button(), del: button(), typ: button() }, said: Record<string, string> = {}, kinds = ['drawer', 'folded', 'short', 'hob'].map(kind => ({ hidden: false, dataset: { itm: kind } }));
  const box = (left: number, top: number, w: number, h: number) => ({ left, top, width: w, height: h, right: left + w, bottom: top + h });
  const el = { hidden: true, offsetWidth: 120, offsetHeight: 40, style: { transform: '' }, setAttribute: (name: string, value: string) => { said[name] = value; },
    querySelector: (selector: string) => buttons[/data-ib=(\w+)/.exec(selector)![1] as keyof typeof buttons], getBoundingClientRect: () => box(400, 100, 120, 40) };
  const menu = { hidden: true, offsetWidth: 90, offsetHeight: 160, style: { transform: '' }, querySelectorAll: () => kinds };
  Object.assign(selection, { itemBar: el, itemTypeMenu: menu, ctxMenu: { hidden: true } });
  const interaction: Record<string, unknown> = { moveMode: null, drag: null, dividerGesture: null, wardrobeGesture: null, rotationGesture: null, itemEdgeGesture: null };
  const render = { Gr: group as THREE.Group | null, buildStamp: 1, overlayHeld: false }, page = { editing: false, inside: true };
  const actions = createItemActions({
    studioCtx: PLATFORM_STUDIO, model, geometry, selectionState: selection, interactionState: interaction, renderState: render, commands: {}, interactions: {}, offer: { offersFitting: () => true },
    dom: { $: () => ({ getBoundingClientRect: () => box(0, 0, 900, 700) }), document: { querySelector: () => page.editing ? {} : null } }, resources: { cam, cv: { getBoundingClientRect: () => box(10, 20, width, height) } },
    callbacks: { inside: () => page.inside, divWord: (i: number) => state.dividers[i]!.orientation === 'horizontal' ? 'shelf' : 'divider' },
  } as unknown as Parameters<typeof createItemActions>[0]);
  /** The bar as it is seen once it is brought up to date. */
  const seen = () => {
    actions.updateItemBar();
    if (el.hidden) return 'put away';
    const [, x, y] = /translate\((-?\d+)px,(-?\d+)px\)/.exec(el.style.transform)!;
    return { at: [Number(x), Number(y)], called: said['aria-label'], again: buttons.dup.hidden ? 'no button' : (buttons.dup.disabled ? 'off: ' : '') + buttons.dup.title, out: buttons.del.title, type: !buttons.typ.hidden };
  };
  return { seen, model, state, selection, interaction, render, page, el, menu, kinds, geometry, buttons };
}
const looks = (chosen: Chosen, view = {}) => { const seen = bar(chosen, view).seen(); assert.notEqual(seen, 'put away'); return seen as Exclude<typeof seen, string>; };

test('the bar says what it is for: a fitting, the board it brought, a divider or a loose shelf', () => {
  const { at: _, ...fitting } = looks('a fitting');
  assert.deepEqual(fitting, { called: 'Item actions', again: 'Duplicate (Ctrl/Cmd+D)', out: 'Remove (Delete)', type: true });
  const { at: _b, ...board } = looks('the board under a fitting');
  assert.deepEqual(board, { called: 'Shelf actions', again: 'no button', out: 'Remove this shelf', type: false });
  const { at: _d, ...divider } = looks('a divider');
  assert.deepEqual(divider, { called: 'Divider actions', again: 'Duplicate this divider (Ctrl/Cmd+D)', out: 'Remove this divider', type: false });
  const { at: _s, ...shelf } = looks('a loose shelf');
  assert.deepEqual(shelf, { called: 'Shelf actions', again: 'Duplicate this shelf (Ctrl/Cmd+D)', out: 'Remove this shelf', type: false });
});
test('where no other one goes in, the button is off, and a divider’s says so', () => {
  const full = (chosen: Chosen) => { const b = bar(chosen); b.geometry.fittingCopy = () => null; b.geometry.boardCopy = () => null; return b; };
  const fitting = full('a fitting').seen(), divider = full('a divider').seen();
  assert.ok(typeof fitting === 'object' && typeof divider === 'object');
  assert.deepEqual([fitting.again, divider.again], ['off: Duplicate (Ctrl/Cmd+D)', 'off: No room for another divider in this piece']);
});

test('it stands over the right end of a wide fitting and over the middle of a narrow one, and never leaves the picture', () => {
  // The drawer is 96.4 wide and too narrow for the bar and 60 beside it: over its middle, 26 over its top (the plinth and it: 8 + 1.8 + 22).
  assert.deepEqual(looks('a fitting').at, [350, 322]);
  const wide = bar('a fitting'), items = wide.state.secs[0]!;
  wide.state.w = 300; wide.state.n = 1; items[0]!.w = 296.4;
  const over = wide.seen();
  assert.ok(typeof over === 'object');
  assert.deepEqual(over.at, [424, 322]);
  assert.deepEqual(looks('a divider').at, [347, 164]);
  // No room over it: under it; none there either: at the top.
  assert.deepEqual(looks('a divider', { height: 420, floor: 200 }).at, [347, 126]);
  assert.deepEqual(looks('a divider', { height: 200, floor: -40 }).at, [347, 26], 'under it the buttons of the picture are in the way');
  assert.deepEqual(looks('a fitting', { height: 120, floor: 40 }).at, [350, 26]);
  assert.deepEqual(looks('a fitting', { width: 430 }).at, [314, 322], 'it stays in at the right');
});

test('it is put away while nothing in the piece is chosen, while something is held, and while a size is typed', () => {
  const now = (change: (b: ReturnType<typeof bar>) => void, chosen: Chosen = 'a fitting') => {
    const b = bar(chosen);
    assert.equal(typeof b.seen(), chosen === 'its bay' ? 'string' : 'object');
    b.menu.hidden = false;
    change(b);
    return [b.seen(), b.menu.hidden];
  };
  assert.deepEqual(now(() => {}, 'its bay'), ['put away', true]);
  assert.deepEqual(now(b => { b.selection.focusOn = false; }), ['put away', true]);
  assert.deepEqual(now(b => { b.page.inside = false; }), ['put away', true]);
  assert.deepEqual(now(b => { b.page.editing = true; }), ['put away', true]);
  assert.deepEqual(now(b => { b.render.overlayHeld = true; }), ['put away', true]);
  for (const held of ['moveMode', 'drag', 'dividerGesture', 'wardrobeGesture', 'rotationGesture', 'itemEdgeGesture']) assert.deepEqual(now(b => { b.interaction[held] = {}; }), ['put away', true], held);
  // A fitting that is no more, a piece not drawn, or one behind the eye: only the bar goes.
  assert.deepEqual(now(b => { b.model.choose({ item: 5 }); }), ['put away', true]);
  assert.deepEqual(now(b => { b.render.Gr = null; }), ['put away', false]);
  assert.equal(bar('a fitting', { far: 100 }).seen(), 'put away');
});
test('a fault while it is brought up to date puts it away and is not passed on', () => {
  const b = bar('a fitting');
  b.geometry.itemMeasurements = () => { throw new Error('gone'); };
  assert.equal(b.seen(), 'put away');
});

test('it follows another choice and a piece built anew; a size changed without that waits for it', () => {
  const b = bar('a fitting'), top = () => { const seen = b.seen(); assert.ok(typeof seen === 'object'); return seen.at[1]; };
  assert.equal(top(), 322);
  b.state.secs[0]![0]!.h = 21;
  assert.equal(top(), 322, 'the piece is not built anew yet');
  b.render.buildStamp++;
  assert.equal(top(), 323);
  b.model.choose({ item: 1 });
  assert.notEqual(top(), 323);
  b.model.choose({ item: -1, divider: 0 });
  assert.equal(top(), 164);
  b.model.choose({ divider: 1 });
  assert.notEqual(top(), 164);
});

test('the list of types stays open beside it and offers what goes in the piece; for a board and a divider it is shut', () => {
  const b = bar('a fitting');
  b.menu.hidden = false;
  b.seen();
  assert.deepEqual([b.menu.hidden, b.kinds.filter(kind => !kind.hidden).map(kind => kind.dataset.itm), b.menu.style.transform], [false, ['drawer', 'folded', 'short'], 'translate(430px,146px)']);
  for (const chosen of ['a divider', 'the board under a fitting'] as const) {
    const other = bar(chosen);
    other.menu.hidden = false;
    other.seen();
    assert.equal(other.menu.hidden, true, chosen);
  }
});
