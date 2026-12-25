// The left bar in the editor: its buttons are what can be done with what is chosen; a panel opens where it is pressed, and
// Add by itself with nothing chosen.
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { openAgain, page } from '../helpers/mounted-editor';

const timeout = 120_000;
type Open = Awaited<ReturnType<typeof openAgain>>;
const root = (open: Open) => open.root.shadowRoot!;
const buttons = (open: Open, state = '') => [...root(open).querySelectorAll<HTMLElement>('[data-section]' + state)].map(button => button.dataset.section);
/** How the bar stands, and the section that is open. */
const bar = (open: Open) => `${open.control('app').hasAttribute('data-left-bar') ? 'open' : 'none'} ${buttons(open, '[aria-expanded="true"]').join()}`.trim();
/** What the switch at the top says: the open layer, and what is chosen in it. */
const path = (open: Open) => [...root(open).querySelectorAll<HTMLElement>('[data-view-mode][aria-pressed="true"],[data-chosen]')].map(step => step.textContent!.trim());
const PIECE = ['fittings', 'fronts', 'finish', 'size', 'legs', 'make'], NOTHING = ['add', 'fronts', 'finish', 'drawings'];

/** Two wardrobes side by side, the first with a drawer in it. */
const wardrobes = (t: TestContext, count = 2) => openAgain(t, { kind: 'wardrobe', width: 100, shape: 'regular' }, kept => {
  kept.does(({ piece }) => piece.addMod('drawer'));
  for (let i = 1; i < count; i++) kept.does(({ scene }) => scene.addCabinet(true));
});
async function tapPiece(open: Open, index: number, y = 150) {
  const { x, z } = open.design().wardrobes[index]!;
  await open.tap(open.editor!, x, y, z + 30);
}

/** The tools on the toolbar, and what the settings panel is about. */
const tools = (open: Open) => [...root(open).querySelectorAll<HTMLElement>('.contextual-actions [data-action]')].filter(tool => !tool.hidden).map(tool => tool.dataset.action);
const panel = (open: Open) => open.control('left-title').textContent;
/** Presses a card of the room's own in the Add sheet: the stylesheets show it by its category. */
async function addToRoom(open: Open, card: string) {
  root(open).querySelector<HTMLElement>(card)!.click();
  await page.pause();
}
/** Opens Room and gives it walls. */
async function roomOf(open: Open) {
  await page.press('Room');
  root(open).querySelector<HTMLElement>('.product-page [data-studio="bedroom"]')!.click();
  await page.pause();
  assert.equal(bar(open), 'open add', 'what goes in it comes next');
  await page.press('Add');
}
/** Taps the wall behind the furniture, over it. */
const tapWall = (open: Open) => open.tap(open.editor!, 0, 240, Math.min(...open.design().studio!.corners.map(corner => corner.z)) + 5);

test('with nothing chosen it has what goes for the whole design; a chosen piece has its own', { timeout }, async t => {
  const open = await wardrobes(t);
  assert.deepEqual([buttons(open), bar(open), path(open)], [NOTHING, 'open add', ['Furniture']]);
  await tapPiece(open, 0);
  assert.deepEqual([buttons(open), bar(open), path(open)], [PIECE, 'open fittings', ['Furniture', 'Wardrobe 1']]);
  await page.press('Finish');
  assert.equal(bar(open), 'open finish');
  await tapPiece(open, 1);
  assert.deepEqual([path(open).at(-1), bar(open)], ['Wardrobe 2', 'open finish'], 'the open panel is about the next piece');
  await page.press('Finish');
  assert.equal(bar(open), 'open', 'pressed again, it closes');
  await tapPiece(open, 0);
  assert.equal(bar(open), 'open', 'and stays closed, for the next piece too');
  await page.key('Escape');
  assert.equal(bar(open), 'open', 'nor with nothing chosen');
  await tapPiece(open, 0);
  await page.press('Finish');
  await page.key('Escape');
  assert.deepEqual([path(open), bar(open), buttons(open)], [['Furniture'], 'open add', NOTHING], 'a panel for one piece does not turn into one for every piece');
  assert.deepEqual(open.errors, []);
});

test('with nothing chosen Add is open, in Furniture and in Room; who closes it has it closed', { timeout }, async t => {
  const open = await wardrobes(t), name = () => root(open).querySelector('[data-section="add"]')!.getAttribute('aria-label');
  assert.deepEqual([bar(open), name()], ['open add', 'Add furniture']);
  await tapPiece(open, 0);
  await page.press('Size');
  assert.equal(bar(open), 'open size');
  await page.key('Escape');
  assert.equal(bar(open), 'open add', 'the piece let go of, it is back');
  await page.press('Fronts');
  assert.equal(bar(open), 'open fronts');
  await page.press('Fronts');
  assert.equal(bar(open), 'open', 'a panel that is closed leaves none');
  await page.press('Add furniture');
  await page.press('Room');
  assert.deepEqual([bar(open), name()], ['open add', 'Add'], 'Room has its own');
  await page.press('Size');
  await page.press('Furniture');
  assert.deepEqual([bar(open), name()], ['open add', 'Add furniture'], 'its sizes stay in Room');
  await page.press('Room');
  assert.equal(bar(open), 'open add');
  await page.press('Hide panel');
  await page.press('Furniture');
  assert.equal(bar(open), 'open', 'closed in one, it is closed in the other');
  await page.press('Room');
  assert.equal(bar(open), 'open');
  await page.press('Furniture');
  await page.press('Show panel');
  assert.equal(bar(open), 'open add');
  await page.press('Add furniture');
  await tapPiece(open, 0);
  await page.key('Escape');
  assert.equal(bar(open), 'open', 'closed, it stays closed');
  await page.press('Add furniture');
  await tapPiece(open, 0);
  await page.press('Size');
  await page.key('Escape');
  assert.equal(bar(open), 'open add', 'opened again, it is back');
  assert.deepEqual(open.errors, []);
});

test('an empty room has Add furniture open too', { timeout }, async t => {
  const open = await openAgain(t, { kind: 'wardrobe', width: 100, shape: 'regular' }, kept => { kept.does(({ scene }) => scene.removeCabinet()); });
  assert.deepEqual(open.design().wardrobes, []);
  assert.deepEqual([bar(open), buttons(open)], ['open add', ['add', 'drawings']]);
  assert.deepEqual(open.errors, []);
});

test('the button at the foot closes the panel, whatever is chosen next, and opens the last one again', { timeout }, async t => {
  const open = await wardrobes(t), foot = () => open.control('left-panel-turn').title;
  await tapPiece(open, 0);
  await page.press('Size');
  assert.deepEqual([bar(open), foot()], ['open size', 'Hide panel']);
  await page.press('Hide panel');
  assert.deepEqual([bar(open), buttons(open), foot()], ['open', PIECE, 'Show panel'], 'the bar keeps its buttons');
  await tapPiece(open, 1);
  assert.equal(bar(open), 'open', 'another piece does not open it');
  await page.press('Show panel');
  assert.equal(bar(open), 'open size');
  await page.press('Hide panel');
  await page.key('Escape');
  assert.equal(bar(open), 'open');
  await page.press('Show panel');
  assert.equal(bar(open), 'open add', 'the first one, where the last is not there');
  await page.press('Hide panel');
  await page.press('Fronts');
  assert.equal(bar(open), 'open fronts', 'a section opens it too');
  await tapPiece(open, 0);
  await page.press('Size');
  await page.resize(800, t);
  await page.resize(1280, t);
  assert.equal(bar(open), 'open size', 'a window made narrow and wide again has the section that was open');
  assert.deepEqual(open.errors, []);
});

test('the switch at the top goes back to the piece from a drawer in it, and from the piece to the furniture', { timeout }, async t => {
  const open = await wardrobes(t);
  await tapPiece(open, 0);
  await tapPiece(open, 0, 20);
  assert.deepEqual(path(open), ['Furniture', 'Wardrobe 1', 'Drawer']);
  assert.deepEqual(buttons(open), ['fronts', 'finish', 'size']);
  await page.press('Wardrobe 1');
  assert.deepEqual([path(open), buttons(open), bar(open)], [['Furniture', 'Wardrobe 1'], PIECE, 'open fittings'], 'the first section of the drawer is not carried over to the piece');
  await tapPiece(open, 0, 20);
  await page.press('Finish');
  await page.press('Wardrobe 1');
  assert.equal(bar(open), 'open finish', 'one that was pressed is');
  await page.press('Furniture');
  assert.deepEqual([path(open), buttons(open)], [['Furniture'], NOTHING]);
  assert.deepEqual(open.errors, []);
});

test('Make takes the piece apart while it is open; any other section puts it together again', { timeout }, async t => {
  const open = await wardrobes(t, 1), apart = () => open.control('app').classList.contains('make-on');
  await tapPiece(open, 0);
  await page.press('Make');
  assert.deepEqual([bar(open), apart(), path(open), tools(open)], ['open make', true, ['Furniture', 'Wardrobe 1'], ['make-done']]);
  assert.equal(root(open).querySelector('.make-tools [data-tool="view-iso"]')!.getAttribute('aria-pressed'), 'true', 'its page says how the piece is shown, the first time too');
  await page.press('Finish');
  assert.deepEqual([bar(open), apart()], ['open finish', false]);
  await page.press('Make');
  await page.press('Done');
  assert.deepEqual([bar(open), apart(), path(open)], ['open fittings', false, ['Furniture', 'Wardrobe 1']]);
  assert.deepEqual(open.errors, []);
});

test('the layer changes only at the top, and only the open one can be touched', { timeout }, async t => {
  const open = await wardrobes(t);
  await roomOf(open);
  assert.deepEqual([path(open), buttons(open)], [['Room'], ['add', 'size', 'paint']]);
  await tapPiece(open, 0);
  assert.deepEqual(path(open), ['Room', 'Wall'], 'the furniture is locked: a tap goes through it');
  assert.deepEqual([path(open), buttons(open), tools(open)], [['Room', 'Wall'], ['add', 'size', 'paint'], ['split', 'remove']]);
  await page.press('Furniture');
  await tapWall(open);
  assert.deepEqual(path(open), ['Furniture'], 'the walls are');
  assert.deepEqual(open.errors, []);
});

test('2D and 3D show the open layer: what is chosen, its buttons and its panel stay', { timeout }, async t => {
  const open = await wardrobes(t, 1), view = () => open.control('app').dataset.studioView;
  await page.press('Room');
  await page.press('Furniture');
  await tapPiece(open, 0);
  await page.press('Size');
  await page.press('2D');
  assert.deepEqual([view(), path(open), buttons(open), bar(open)], ['2d', ['Furniture', 'Wardrobe 1'], PIECE, 'open size']);
  await page.press('Room');
  assert.deepEqual([view(), path(open)], ['2d', ['Room']]);
  await page.press('Furniture');
  await page.press('Measure');
  assert.equal(view(), '3d', 'what is measured is the model');
  assert.deepEqual(open.errors, []);
});

test('a toilet and a door of the room have every tool: their own sections, and beside them what no section opens with', { timeout }, async t => {
  const open = await wardrobes(t);
  await roomOf(open);
  await page.press('Add');
  await addToRoom(open, '[data-add-fixture="toilet"]');
  assert.match(path(open)[1]!, /^Toilet/);
  assert.deepEqual([buttons(open), tools(open)], [['type', 'finish', 'size'], ['duplicate', 'remove']]);
  assert.deepEqual([bar(open), panel(open)], ['open type', 'Type']);
  await page.press('Size');
  assert.deepEqual([bar(open), panel(open)], ['open size', 'Size']);
  await tapWall(open);
  await page.press('Add');
  await addToRoom(open, '[data-add-room="door"]');
  assert.match(path(open)[1]!, /^Door/);
  assert.deepEqual(tools(open), ['door-opens', 'duplicate', 'remove']);
  await page.press('Opens');
  assert.deepEqual([bar(open), panel(open)], ['open size', 'Opens']);
  assert.deepEqual(open.errors, []);
});

test('a door or a socket added with no wall chosen waits for the wall that is tapped, in 3D and in the plan', { timeout }, async t => {
  const open = await wardrobes(t), openings = () => open.design().studio!.openings.map(({ kind, wall }) => [kind, wall]);
  await roomOf(open);
  const before = openings(), said = () => root(open).querySelector('.edit-notice')?.textContent;
  await page.press('Add');
  await addToRoom(open, '[data-add-room="door"]');
  assert.deepEqual([openings(), said()], [before, 'Select a wall for the door.']);
  await tapWall(open);
  assert.deepEqual([openings().length, openings().at(-1)![0]], [before.length + 1, 'door']);
  assert.match(path(open)[1]!, /^Door/);
  await page.press('Room');
  await page.press('2D');
  await page.press('Add');
  await addToRoom(open, '[data-add-room="socket"]');
  assert.equal(openings().length, before.length + 1);
  root(open).querySelector<SVGSVGElement>('.sp2d-svg')!.setPointerCapture ??= () => {};
  for (const type of ['pointerdown', 'pointerup']) root(open).querySelector('.sp2d-wall-poly[data-wall-id="w1"]')!
    .dispatchEvent(new page.window.PointerEvent(type, { bubbles: true, composed: true, button: 0, pointerId: 1, clientX: 10, clientY: 10 }));
  await page.pause();
  assert.deepEqual(openings().at(-1), ['socket', 'w1']);
  assert.deepEqual(open.errors, []);
});

test('a section that is opened ends Measure, and Fronts does not start again under it', { timeout }, async t => {
  const open = await wardrobes(t, 1), measuring = () => open.control('view').classList.contains('measuring');
  await tapPiece(open, 0);
  await page.press('Fronts');
  assert.ok(root(open).querySelector('.door-marks:not([hidden])'), 'a tap chooses a column');
  await page.press('Measure');
  assert.ok(measuring());
  assert.ok(open.control('app').classList.contains('picking'), 'the toolbar gives its place to the bar of Measure');
  assert.equal(root(open).querySelector('.door-marks:not([hidden])'), null);
  await page.press('Make');
  assert.ok(!measuring());
  assert.ok(!open.control('app').classList.contains('picking'));
  assert.equal(bar(open), 'open make');
  await page.press('Done');
  await page.press('Finish');
  await page.press('Measure');
  assert.equal(bar(open), 'open', 'while Measure has the room no other section comes');
  await page.press('Done');
  assert.equal(bar(open), 'open finish', 'then the one that was open is back');
  assert.deepEqual(open.errors, []);
});

test('no section opens by itself while a divider is placed, or in place of a sliding door', { timeout }, async t => {
  const open = await openAgain(t, { kind: 'wardrobe', width: 250, shape: 'regular' }, () => {});
  await tapPiece(open, 0);
  await page.press('Fronts');
  await page.press('Add divider');
  assert.equal(bar(open), 'open', 'the board is placed first');
  await page.press('Cancel');
  await page.press('Sliding doors');
  await page.key('Escape');
  await page.key('Escape');
  await tapPiece(open, 0);
  assert.equal(bar(open), 'open fittings');
  await open.tap(open.editor!, open.design().wardrobes[0]!.x - 60, 100, open.design().wardrobes[0]!.z + 32);
  assert.deepEqual([path(open).length, bar(open), buttons(open)], [3, 'open', ['fronts', 'finish', 'size']], 'the door stays chosen');
  assert.deepEqual(open.errors, []);
});

test('the design check is a page of Drawings, whatever opened it: it stays until one goes back, and that is to Drawings', { timeout }, async t => {
  const open = await wardrobes(t, 1), check = () => root(open).querySelector('.insight.show');
  await tapPiece(open, 0);
  await page.press('Size');
  await page.type(/^Width/, '300');
  await page.press('Make');
  await page.press(/^Assembly/);
  await page.press('Design check');
  assert.ok(check(), 'it opens');
  root(open).querySelector<HTMLElement>('.insight [data-fix]')!.click();
  await page.pause();
  assert.ok(check(), 'and stays for what else is to be fixed');
  assert.equal(root(open).querySelector('.insight .page-back')!.textContent, 'Drawings');
  await page.key('Escape');
  await page.pause();
  assert.deepEqual([check(), bar(open), path(open).length], [null, 'open drawings', 2], 'the piece stays chosen');
  assert.deepEqual(open.errors, []);
});

test('Select: the sections come with the first piece, and change those that are picked', { timeout }, async t => {
  const open = await wardrobes(t, 3), style = () => open.design().wardrobes.map(({ state }) => state.doors);
  await page.press('Select');
  assert.deepEqual([buttons(open), tools(open)], [[], ['line-up', 'several-duplicate', 'several-done']]);
  await tapPiece(open, 0);
  await tapPiece(open, 2);
  assert.deepEqual([buttons(open), bar(open)], [['fronts', 'finish'], 'open fronts']);
  await page.press('hinged doors');
  assert.deepEqual(style(), ['hinged', 'none', 'hinged']);
  await page.press('Done');
  assert.deepEqual(path(open), ['Furniture']);
  assert.deepEqual(open.errors, []);
});
