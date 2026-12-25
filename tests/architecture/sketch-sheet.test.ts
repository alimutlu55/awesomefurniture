// The sketch sheet opened in a page and used as a person uses it: what it says and shows as a piece is drawn (its status
// line, its sizes, which buttons can be pressed), and what each key does while it is open.
import '../helpers/vite-imports';
import { page } from '../helpers/browser-page';
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createCornerChanges } from '../../src/furniture/application/commands/corner-commands';
import { createSketchCommands } from '../../src/ideas/application/commands/sketch-commands';
import { storagePieceSize } from '../../src/furniture/domain/catalog/stamp';
import { readyMadeOffer } from '../../src/ideas/domain/ready-made-offer';
import { newSketch, type SketchCell, type SketchNode } from '../../src/design/domain/sketch/sketch';
import { emptyDrawing, type SketchDrawing } from '../../src/ideas/domain/sketch/sketch-panels';
import { drawingFromSketch, recognize } from '../../src/ideas/domain/sketch/sketch-recognize';
import { stillThere, type Picked } from '../../src/ideas/presentation/sketch/sketch-desk';
import { createSketchSheet } from '../../src/ideas/presentation/sketch/sketch-sheet';
import { sketchStatus, type SketchMoment } from '../../src/ideas/presentation/sketch/sketch-status';
import { createEditorLifetime } from '../../src/kit/presentation/viewport/editor-lifetime.js';
import { PLATFORM_STUDIO as studioCtx } from '../helpers/platform-catalog';

const commands = createSketchCommands({ studioCtx, active: () => { throw new Error('unused'); }, checkpoint: () => {} });
const OPEN: SketchCell = { fill: 'empty', front: 'open' }, DRAW = 'Draw a line for a shelf or an upright. Add drawers, rails and the rest, and tap anything to change it.';
/** A piece 100 wide and 200 high. */
const piece = (root: SketchNode): SketchDrawing => drawingFromSketch({ ...newSketch(100, 200, 60), root });
const drawers = (...at: number[]): SketchCell => ({ fill: 'fittings', front: 'open', items: at.map(y => ({ k: 'drawer' as const, h: 20, y })) as unknown as NonNullable<SketchCell['items']> });

/** The sheet, open on `start`. */
async function openSheet(t: TestContext, start: SketchDrawing = emptyDrawing(60), refused = '') {
  page.open('/editor/', '<div id="app"></div>');
  const app = page.window.document.querySelector<HTMLElement>('#app')!, lifetime = createEditorLifetime(), made: unknown[] = [];
  const sheet = createSketchSheet({
    studioCtx, lifetime: lifetime as never, dom: { document: page.window.document, $: () => app } as never, check: sketch => commands.check(sketch),
    finish: sketch => { made.push([sketch.w, sketch.h, sketch.d]); return refused ? [{ path: 'frame', message: refused }] : []; },
    offer: readyMadeOffer(studioCtx), startOf: preset => storagePieceSize(studioCtx, preset), boardsOf: () => ({ boardThickness: 1.8, plinthHeight: 8 }), cornerOffer: createCornerChanges({ studioCtx }).cornerOffer,
  });
  t.after(async () => { lifetime.dispose(); await page.pause(0); });
  sheet.open(start, 'Build in 3D');
  await page.pause();
  const { root } = sheet, find = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!, svg = find('.sk-svg');
  /** A point of the drawing (cm) as a place in the window. */
  const place = (x: number, y: number) => { const [left, top, w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number]; return { x: (x - left) / w, y: (-y - top) / h }; };
  let reached = false;
  root.addEventListener('keydown', () => { reached = true; });
  return {
    sheet, root, svg, find, made,
    /** What the status line says, and how: a hint (only a desk shows it), something wrong, or plain. */
    get says() { const { textContent, classList } = find('.sk-status'); return [textContent, classList.contains('is-bad') ? 'wrong' : classList.contains('is-hint') ? 'hint' : 'plain']; },
    can: (act: string) => !find<HTMLButtonElement>(`[data-act="${act}"]`).disabled,
    lit: (selector: string) => find(selector).getAttribute('aria-pressed'),
    size: (key: string) => find<HTMLInputElement>(`[data-frame="${key}"]`).value,
    /** Where its boards inside are, and its fittings: their kind and height off the floor of their space. */
    get boards() { const seen = recognize(sheet.drawing); return sheet.drawing.panels.filter(p => seen.roles.get(p.id) === 'inner').map(p => p.axis + p.at).sort(); },
    get fittings() { return recognize(sheet.drawing).cells.flatMap(c => (c.cell.items ?? []).map(it => it.k + ' ' + it.y)).sort(); },
    tap: (x: number, y: number) => page.tap(svg, place(x, y)),
    draw: (...points: [number, number][]) => page.drag(svg, place(...points[0]!), points.slice(1).map(p => place(...p))),
    hold: (kind: string, x: number, y: number) => svg.dispatchEvent(new page.window.PointerEvent(kind, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', clientX: place(x, y).x * 1280, clientY: place(x, y).y * 800 })),
    /** A key pressed: whether the sheet took it (nothing else gets it then, the browser neither). */
    async key(key: string, held: KeyboardEventInit = {}, at: EventTarget = svg) {
      const press = new page.window.KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true, ...held });
      reached = false;
      at.dispatchEvent(press);
      await page.pause();
      return press.defaultPrevented && !reached ? 'taken' : press.defaultPrevented || !reached ? 'half taken' : 'left';
    },
  };
}
const CTRL = { ctrlKey: true };

test('an empty sheet says how to begin, then to go on, and with two sides and a top there is a piece with its sizes', async t => {
  const on = await openSheet(t);
  assert.deepEqual(on.says, ['Draw the outline of the piece, or its sides and top.', 'hint']);
  assert.deepEqual([on.can('undo'), on.can('redo'), on.can('build'), on.find('.sk-size').hidden, on.find('.sk-empty').hidden, on.size('d')], [false, false, false, true, false, '60']);
  await on.draw([20, 10], [20, 100], [20, 200]);
  assert.deepEqual(on.says, ['Keep going: two sides and a top make the piece.', 'hint']);
  assert.deepEqual([on.can('undo'), on.can('build'), on.find('.sk-size').hidden, on.find('.sk-empty').hidden], [true, false, true, true]);
  await on.draw([140, 10], [140, 100], [140, 200]);
  await on.draw([20, 200], [80, 200], [140, 200]);
  assert.deepEqual([on.says, on.can('build'), on.find('.sk-size').hidden], [[DRAW, 'hint'], true, false]);
  const { w, h } = recognize(on.sheet.drawing).sketch!;
  assert.deepEqual([on.size('w'), on.size('h')], [String(w), String(h)]);
});

test('the status line says what each tool does, what is wrong, what was refused and what is in hand', async t => {
  const on = await openSheet(t, piece({ axis: 'h', at: 60, a: OPEN, b: OPEN }));
  assert.deepEqual([on.says, on.lit('[data-tool="draw"]')], [[DRAW, 'hint'], 'true']);
  await page.press('Move');
  assert.deepEqual([on.says, on.lit('[data-tool="draw"]'), on.lit('[data-tool="move"]')], [['Drag anything to move it. Drag the paper to look around.', 'hint'], 'false', 'true']);
  await page.press('Erase');
  assert.deepEqual(on.says, ['Tap what should go, or rub over it.', 'hint']);
  await page.press('Drawer');
  assert.deepEqual(on.says, ['Drawer: tap where it goes.', 'plain']);
  await page.press('Drawer');
  assert.deepEqual(on.says, ['Tap what should go, or rub over it.', 'hint'], 'pressed again, it is put back');
  await page.type('Depth', '300');
  assert.match(on.says[0]!, /^The depth must be /);
  assert.deepEqual([on.says[1], on.can('build')], ['wrong', false], 'a piece that cannot be built says why');
  await page.press('Undo');
  assert.deepEqual([on.size('d'), on.can('build')], ['60', true]);
  await page.type('Width', '5');
  assert.equal(on.says[1], 'wrong', 'a size it cannot have is said');
  assert.equal(on.can('build'), true, 'and is not made');
  await page.press('Draw');
  assert.deepEqual(on.says, [DRAW, 'hint'], 'said until the next thing is done');
});

test('what is in hand stays there while the piece drawn takes it, and is put back when it does not', async t => {
  const on = await openSheet(t, piece(OPEN)), pressed = () => [...on.root.querySelectorAll('.sk-kit [aria-pressed="true"]')].map(card => card.textContent);
  const start = async (template: string) => { await page.press('Start from…'); on.find('[data-catalog-group="storage"]').click(); await page.pause(); on.find(`[data-sketch-template="${template}"]`).click(); await page.pause(); };
  await page.press('Drawer');
  await start('chest');
  assert.deepEqual([on.says, pressed()], [['Drawer: tap where it goes.', 'plain'], ['Drawer']], 'a chest takes a drawer');
  await page.press('Undo');
  await page.press('Hanging rail');
  await start('chest');
  assert.deepEqual([on.says, pressed()], [[DRAW, 'hint'], []], 'and no rail');
});

test('a field being typed in keeps what is typed while the drawing is drawn again', async t => {
  const on = await openSheet(t, piece(OPEN)), width = page.the('field', 'Width') as HTMLInputElement;
  width.focus();
  width.value = '12';
  on.svg.dispatchEvent(Object.assign(new page.window.WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 40 }), { clientX: 600, clientY: 400 }));
  assert.equal(width.value, '12');
  width.blur();
  await page.press('Move');
  assert.equal(width.value, '100', 'left without a change, it says the size again');
});

test('See inside is there while there are doors, and shows what is behind them', async t => {
  const on = await openSheet(t, piece({ axis: 'v', at: 40, a: { fill: 'shelves', count: 2, front: 'door' }, b: OPEN }));
  const inside = () => [on.root.classList.contains('has-doors'), on.lit('[data-act="fronts"]'), on.svg.querySelectorAll('.skc-front').length];
  assert.deepEqual(inside(), [true, 'false', 1]);
  await page.press('See inside');
  assert.deepEqual(inside(), [true, 'true', 0]);
  on.sheet.open(piece(OPEN), 'Build in 3D');
  await page.pause();
  assert.deepEqual(inside(), [false, 'false', 0]);
});

test('what is picked is let go when it is no longer there', async t => {
  const on = await openSheet(t, piece(OPEN)), panel = () => !on.find('.sk-pop').hidden;
  await on.draw([2, 100], [50, 100], [98, 100]);
  assert.equal(on.boards.length, 1);
  await on.tap(50, 100);
  assert.deepEqual([panel(), on.svg.querySelectorAll('.skc-panel.is-picked').length], [true, 1]);
  await page.press('Undo');
  assert.deepEqual([on.boards, panel(), on.svg.querySelectorAll('.is-picked').length], [[], false, 0]);
  await on.tap(50, 100);
  assert.deepEqual([panel(), on.svg.querySelectorAll('.skc-cell.is-picked').length], [true, 1], 'the space where it was');
});

test('Build hands over the piece and closes the sheet; refused, it stays open and says why', async t => {
  const on = await openSheet(t, piece(OPEN));
  await page.press('Build in 3D');
  assert.deepEqual([on.made, on.sheet.active], [[[100, 200, 60]], false]);
  const refused = await openSheet(t, piece(OPEN), 'It does not fit in the room.');
  await page.press('Build in 3D');
  assert.deepEqual([refused.sheet.active, refused.says], [true, ['It does not fit in the room.', 'wrong']]);
});

test('the keys undo and redo, each way a keyboard has', async t => {
  const on = await openSheet(t, piece(OPEN));
  await on.draw([2, 100], [50, 100], [98, 100]);
  const drawn = on.boards;
  assert.equal(drawn.length, 1);
  for (const [undo, redo] of [[CTRL, [['z', { ...CTRL, shiftKey: true }]]], [{ metaKey: true }, [['y', { metaKey: true }]]], [CTRL, [['Z', { ...CTRL, shiftKey: true }]]]] as const) {
    assert.equal(await on.key('z', undo), 'taken');
    assert.deepEqual([on.boards, on.can('undo'), on.can('redo')], [[], false, true]);
    for (const [key, held] of redo) assert.equal(await on.key(key, held), 'taken');
    assert.deepEqual([on.boards, on.can('undo'), on.can('redo')], [drawn, true, false]);
  }
});

test('the letters V, P and E take a tool; with Alt or Ctrl, and typed in a field, they are left alone', async t => {
  const on = await openSheet(t, piece(OPEN)), tool = () => on.find('[data-tool][aria-pressed="true"]').dataset.tool;
  for (const [key, taken] of [['v', 'move'], ['e', 'erase'], ['P', 'draw'], ['V', 'move']] as const) assert.deepEqual([await on.key(key), tool()], ['taken', taken]);
  for (const [key, held] of [['p', { altKey: true }], ['p', CTRL], ['e', { metaKey: true }], ['x', {}], ['Enter', {}]] as const) assert.deepEqual([await on.key(key, held), tool()], ['left', 'move'], key);
  assert.deepEqual([await on.key('p', {}, on.find('[data-frame="d"]')), tool()], ['left', 'move']);
});

test('a fitting picked is moved, copied, put elsewhere and removed with the keys', async t => {
  const on = await openSheet(t, piece({ axis: 'v', at: 40, a: drawers(0), b: OPEN })), hand = (key: string, held?: KeyboardEventInit) => on.key(key, held);
  for (const [key, held] of [['c', CTRL], ['v', CTRL]] as const) assert.equal(await hand(key, held), 'left', 'nothing is picked, nothing was copied');
  await on.tap(20, 20);
  assert.deepEqual([await hand('ArrowUp'), on.fittings], ['taken', ['drawer 1']]);
  assert.deepEqual([await hand('ArrowUp', { shiftKey: true }), on.fittings], ['taken', ['drawer 11']]);
  assert.deepEqual([await hand('ArrowDown'), on.fittings], ['taken', ['drawer 10']]);
  assert.deepEqual([await hand('ArrowLeft'), on.fittings], ['taken', ['drawer 10']], 'a fitting right across its space goes only up and down');
  await hand('ArrowDown', { shiftKey: true });
  assert.deepEqual([await hand('ArrowDown'), on.fittings, on.says], ['taken', ['drawer 0'], ['It goes no further here.', 'plain']]);
  assert.deepEqual([await hand('d', CTRL), on.fittings], ['taken', ['drawer 0', 'drawer 20']]);
  assert.equal(await hand('c', CTRL), 'taken');
  on.hold('pointerleave', 0, 0);
  assert.deepEqual([await hand('v', CTRL), on.says], ['taken', ['Point at the space to paste it into.', 'plain']]);
  on.hold('pointermove', 70, 20);
  assert.deepEqual([await hand('v', CTRL), on.fittings.length], ['taken', 3]);
  for (const [key, left] of [['Delete', 2], ['Backspace', 2]] as const) assert.deepEqual([await hand(key), on.fittings.length], ['taken', left], 'the one just put is picked; then nothing is');
});

test('a board picked goes with the arrows, a centimetre or ten; with nothing picked the arrows are left alone', async t => {
  const on = await openSheet(t, piece(OPEN));
  assert.equal(await on.key('ArrowRight'), 'left');
  await on.draw([50, 12], [50, 100], [50, 196]);
  assert.deepEqual(on.boards, ['v50']);
  await on.tap(50, 60);
  assert.deepEqual([await on.key('ArrowRight'), on.boards], ['taken', ['v51']]);
  assert.deepEqual([await on.key('ArrowLeft', { shiftKey: true }), on.boards], ['taken', ['v41']]);
  assert.deepEqual([await on.key('ArrowUp'), on.boards], ['taken', ['v41']], 'an upright goes only sideways');
  assert.deepEqual([await on.key('ArrowRight', CTRL), await on.key('ArrowRight', { altKey: true }), on.boards], ['left', 'left', ['v41']]);
});

test('Escape gives up one thing at a time: the field, the row that is open, what is held, what is in hand, what is picked', async t => {
  const on = await openSheet(t, piece(OPEN)), depth = page.the('field', 'Depth') as HTMLInputElement, focused = () => page.window.document.activeElement, row = () => on.root.dataset.bar;
  const escape = (at?: EventTarget) => on.key('Escape', {}, at), picked = () => on.svg.querySelectorAll('.is-picked').length;
  await on.tap(50, 100);
  assert.equal(picked(), 1);
  depth.focus();
  assert.equal(await escape(depth), 'half taken', 'the browser may do its own, nothing else of the page');
  assert.deepEqual([focused() === depth, picked()], [false, 0]);
  await page.press('Size');
  assert.equal(row(), 'size');
  assert.deepEqual([await escape(), row()], ['half taken', '']);
  await on.tap(50, 100);
  assert.equal(picked(), 1);
  await escape();
  assert.equal(picked(), 0);
  await page.press('Drawer');
  await escape();
  assert.deepEqual(on.says, [DRAW, 'hint'], 'the drawer in hand is put back');
  const before = on.sheet.drawing;
  on.hold('pointerdown', 2, 100);
  on.hold('pointermove', 50, 100);
  await escape();
  on.hold('pointerup', 98, 100);
  await page.pause();
  assert.equal(on.sheet.drawing, before, 'a line given up is not drawn');
});

test('a drawing that is not built is never lost unasked: Cancel and Escape ask first, and go at once where nothing was drawn', async t => {
  const start = piece(OPEN), on = await openSheet(t, start), asked = () => on.find<HTMLDialogElement>('.sk-ask').open;
  await on.key('Escape');
  assert.deepEqual([on.sheet.active, asked()], [false, false], 'nothing drawn, nothing to ask');
  on.sheet.open(start, 'Update piece');
  await page.pause();
  await on.draw([50, 12], [50, 100], [50, 196]);
  const drawn = on.sheet.drawing;
  assert.equal(await on.key('Escape'), 'taken', 'the browser does not close the question with the same key');
  assert.deepEqual([on.sheet.active, asked()], [true, true]);
  await page.press('Keep drawing');
  assert.deepEqual([on.sheet.active, asked(), on.sheet.drawing === drawn], [true, false, true]);
  await page.press('Cancel');
  assert.deepEqual([on.sheet.active, asked()], [true, true]);
  await page.press('Discard drawing');
  assert.deepEqual([on.sheet.active, asked(), on.sheet.drawing === start], [false, false, true]);
});

test('the keys are not the sheet\'s while its introduction is shown, nor once it is closed', async t => {
  const on = await openSheet(t, piece(OPEN)), card = page.window.document.createElement('div'), tool = () => on.find('[data-tool][aria-pressed="true"]').dataset.tool;
  card.className = 'intro-card';
  on.find('.sk-stage').append(card);
  assert.deepEqual([await on.key('v'), await on.key('Escape'), tool()], ['left', 'left', 'draw']);
  card.hidden = true;
  assert.deepEqual([await on.key('v'), tool()], ['taken', 'move']);
  await page.press('Cancel');
  assert.equal(await on.key('p'), 'left');
});

test('of all there is to say the status line says one thing: what was tried, then what is wrong, then what is in hand, then what to do', () => {
  const sketch = newSketch(100, 200, 60), wrong = [{ path: 'frame' as const, message: 'Too deep.' }], none: SketchMoment['reading'] = { seen: { sketch: null, problems: [] }, problems: [] };
  const whole: SketchMoment['reading'] = { seen: { sketch, problems: [] }, problems: [] }, bad = { ...whole, problems: wrong }, open = { seen: { sketch: null, problems: wrong }, problems: [] };
  const says = (reading: SketchMoment['reading'], more: Partial<SketchMoment> = {}) => {
    const { text, bad, hint, ready } = sketchStatus({ reading, begun: true, said: null, inHand: null, tool: 'erase', ...more });
    return [text, bad ? 'wrong' : hint ? 'hint' : 'plain', ready];
  };
  const said = { message: 'Taken out.', bad: false }, inHand = { name: 'Rail' };
  assert.deepEqual(says(bad, { said, inHand }), ['Taken out.', 'plain', false]);
  assert.deepEqual(says(whole, { said: { message: 'No room.', bad: true }, inHand }), ['No room.', 'wrong', true]);
  assert.deepEqual(says(bad, { said: { message: '', bad: false }, inHand }), ['Too deep.', 'wrong', false], 'nothing said is nothing to say');
  assert.deepEqual(says(whole, { inHand }), ['Rail: tap where it goes.', 'plain', true]);
  assert.deepEqual(says(whole), ['Tap what should go, or rub over it.', 'hint', true]);
  assert.deepEqual(says(open), ['Keep going: two sides and a top make the piece.', 'hint', false], 'before there is a piece nothing is wrong');
  assert.deepEqual(says(none, { begun: false }), ['Draw the outline of the piece, or its sides and top.', 'hint', false]);
});

test('a space, a board or a fitting picked stays picked only while it is there', () => {
  const drawing = piece({ axis: 'h', at: 60, a: drawers(0), b: OPEN }), { seen, id } = { seen: recognize(drawing), id: drawing.panels.at(-1)!.id }, item: Picked['item'] = { cell: 'a', ref: 'i0' };
  const kept = (picked: Picked, there = true) => stillThere(picked, drawing, seen, () => there) === picked;
  assert.deepEqual([kept({ cell: 'a' }), kept({ panel: id }), kept({ item }), kept({})], [true, true, true, true]);
  for (const [gone, there] of [[{ cell: 'aa' }, true], [{ cell: '' }, true], [{ panel: 'gone' }, true], [{ item }, false]] as const) assert.deepEqual(stillThere(gone, drawing, seen, () => there), {});
});
