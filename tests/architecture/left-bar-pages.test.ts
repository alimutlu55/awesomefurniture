// What the sections of the left bar do beside the room, in the editor as it runs: each choice on their pages changes the
// design, and nothing else has to be pressed.
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { openAgain, page } from '../helpers/mounted-editor';

const timeout = 120_000;
type Open = Awaited<ReturnType<typeof openAgain>>;
const root = (open: Open) => open.root.shadowRoot!;
const states = (open: Open) => open.design().wardrobes.map(({ state }) => state);
const headings = (open: Open, under: string) => [...root(open).querySelectorAll(`${under} .bar-head>b`)].map(heading => heading.textContent);
const chosen = (open: Open, group: string) => [...root(open).querySelectorAll<HTMLElement>(`${group} [aria-pressed="true"]`)].map(card => (card.querySelector('b') ?? card.querySelector('span')!).textContent);

/** Wardrobes of a metre with doors, side by side. */
const wardrobes = (t: TestContext, count = 1) => openAgain(t, { kind: 'wardrobe', width: 100, shape: 'regular' }, kept => {
  kept.does(({ piece }) => piece.setDoors('hinged'));
  for (let i = 1; i < count; i++) kept.does(({ scene }) => scene.addCabinet(true));
});
/** Presses a card or a line of a section's own page: a phone's controls of the same name stand hidden beside it. */
async function pressIn(part: string, name: string | RegExp) {
  const button = page.all('button', name).find(found => found.closest(part));
  assert.ok(button, `${part} has no button ${name}`);
  button.focus();
  await page.tap(button, { x: .5, y: .5 });
}
/** Where the keyboard is. */
const focused = (open: Open) => root(open).activeElement?.querySelector('b')?.textContent;
async function withRoom(open: Open) {
  await page.press('Room');
  await page.press('Rectangle room');
  assert.equal(open.design().studio!.walls.length, 4);
}

test('Fittings: a card puts its fitting in, a word finds it, and one group can be looked at alone', { timeout }, async t => {
  const open = await wardrobes(t), inside = () => states(open)[0]!.secs.flat().map(({ k }) => k);
  await page.press('Fittings');
  const groups = headings(open, '.product-page');
  assert.ok(groups.length > 2, groups.join());
  await page.type('Search fittings…', 'drawer');
  assert.ok(headings(open, '.product-page').includes('Drawers'));
  const before = inside();
  await pressIn('.product-page', /^Drawer(?!s)/);
  assert.deepEqual(inside(), [...before, 'drawer']);
  assert.match(focused(open)!, /^Drawer/, 'the keyboard stays on the card');
  await page.type('Search fittings…', 'zzz');
  assert.match(root(open).querySelector('.product-page .bar-nothing')!.textContent!, /^Nothing was found/);
  await page.type('Search fittings…', '');
  await page.press('Shelves');
  assert.deepEqual(headings(open, '.product-page'), ['Shelves']);
  await page.press('Everything');
  assert.deepEqual(headings(open, '.product-page'), groups);
  assert.deepEqual(open.errors, []);
});

test('Room: its size is typed, its walls take a paint, and a door goes in', { timeout }, async t => {
  const open = await wardrobes(t);
  await withRoom(open);
  const paint = () => open.design().studio!.walls.map(({ paint, color }) => paint ?? color), was = paint();
  await page.type('Ceiling height', '280');
  assert.ok(open.design().studio!.corners.length && open.design().studio!.walls.every(({ height }) => height === undefined || height === 280));
  await pressIn('.product-page', /Paint$/);
  assert.notDeepEqual(paint(), was);
  assert.ok(focused(open), 'the keyboard stays on the paint');
  assert.equal(new Set(paint()).size, 1, 'every wall has it');
  const { openings } = open.design().studio!;
  await page.press(/^Door\d/);
  assert.equal(open.design().studio!.openings.length, openings.length + 1);
  assert.deepEqual(open.errors, []);
});

test('Size: between the walls, up to the ceiling, and another shape', { timeout }, async t => {
  const open = await wardrobes(t);
  await withRoom(open);
  await page.press('Add');
  await page.press('Size');
  const { w, h } = states(open)[0]!;
  await pressIn('.fit-cards', 'Fit');
  assert.ok(states(open)[0]!.w > w, 'as wide as the free wall');
  await pressIn('.fit-cards', /^Up to the ceiling/);
  assert.ok(states(open)[0]!.h > h, 'as high as the room');
  await pressIn('.rail-cards', /^Sloped/);
  assert.equal(focused(open), 'Sloped');
  assert.ok(states(open)[0]!.shape, 'a wardrobe under a roof');
  assert.deepEqual(chosen(open, '.rail-cards'), ['Sloped']);
  assert.deepEqual(open.errors, []);
});

test('Finish: a colour goes on the whole piece unless one part is chosen, and a palette brings its metal too', { timeout }, async t => {
  const open = await wardrobes(t), its = () => { const { carcassDecorId, frontDecorId, handleFinish } = states(open)[0]!.materials!; return { carcassDecorId, frontDecorId, handleFinish }; };
  await page.press('Finish');
  assert.deepEqual(chosen(open, '.mp .bar-chips'), ['Whole piece']);
  const metal = its().handleFinish;
  await page.press(/Alpine White$/);
  const white = its();
  assert.equal(white.carcassDecorId, white.frontDecorId);
  assert.equal(white.handleFinish, metal);
  await page.press('Cabinet body');
  await page.press(/Vicenza Oak$/);
  assert.equal(its().frontDecorId, white.frontDecorId, 'the fronts keep their colour');
  assert.notEqual(its().carcassDecorId, white.carcassDecorId);
  await page.press('Whole piece');
  await page.press(/^Classic Parisian/);
  assert.equal(its().handleFinish, 'brushed_brass');
  assert.deepEqual(chosen(open, '.palette-rail'), ['Classic Parisian']);
  assert.deepEqual(open.errors, []);
});

test('Finish for every piece marks only what they all have', { timeout }, async t => {
  const open = await wardrobes(t, 2), samples = () => root(open).querySelectorAll('.mp-body [aria-pressed="true"]').length;
  await page.press('Finish');
  await page.press(/Alpine White$/);
  assert.equal(samples(), 1);
  await page.type('What to change', String(open.design().wardrobes[0]!.id));
  await page.press(/^Classic Parisian/);
  assert.deepEqual(chosen(open, '.palette-rail'), ['Classic Parisian']);
  await page.type('What to change', 'all');
  assert.deepEqual([chosen(open, '.palette-rail'), samples()], [[], 0]);
  await page.press(/^Classic Parisian/);
  assert.deepEqual(chosen(open, '.palette-rail'), ['Classic Parisian']);
  assert.deepEqual(open.errors, []);
});

test('Finish and Fronts change every piece, or the one that is chosen in their head', { timeout }, async t => {
  const open = await wardrobes(t, 2);
  await page.press('Fronts');
  await page.press('glass doors');
  assert.deepEqual(states(open).map(({ doors }) => doors), ['glass', 'glass']);
  const { id } = open.design().wardrobes[1]!;
  await page.type('What to change', String(id));
  await page.press('No doors');
  assert.deepEqual(states(open).map(({ doors }) => doors), ['glass', 'none']);
  assert.deepEqual(open.errors, []);
});

test('Fronts has a tab only for what the pieces have: of open pieces no doors, and the doors of the one that is chosen', { timeout }, async t => {
  const open = await wardrobes(t, 2), tabs = () => [...root(open).querySelectorAll<HTMLElement>('.hp-tabs button')].filter(tab => !tab.hidden).map(tab => tab.textContent);
  await page.press('Finish');
  await page.type('What to change', String(open.design().wardrobes[0]!.id));
  await page.press('Fronts');
  await page.press('No doors');
  await page.type('What to change', String(open.design().wardrobes[1]!.id));
  await page.press('No doors');
  await page.type('What to change', 'all');
  assert.deepEqual(tabs(), ['Handles']);
  await page.type('What to change', String(open.design().wardrobes[0]!.id));
  assert.deepEqual(tabs(), ['Doors', 'Style', 'Handles']);
  assert.deepEqual(open.errors, []);
});

test('Legs & top: what the piece stands on is one card', { timeout }, async t => {
  const open = await wardrobes(t);
  await page.press('Legs & top');
  await page.press(/^LegsThe floor/);
  assert.deepEqual(chosen(open, '[data-stand-cards]'), ['Legs']);
  assert.deepEqual(open.errors, []);
});

test('Make: each line opens what it names, and the arrow back leads to the page', { timeout }, async t => {
  const open = await wardrobes(t), shows = (selector: string) => !!root(open).querySelector(selector);
  await page.press('Make');
  await page.press(/^Parts and cutting list/);
  assert.ok(shows('.make-panel.show'), 'the list of its parts');
  await page.press('Back');
  assert.ok(shows('.make-page.show'));
  await page.press(/^Technical drawings/);
  await page.press('Close technical drawings');
  await page.press(/^Design check/);
  assert.equal(page.all('button', 'Close').length > 0, true);
  assert.deepEqual(open.errors, []);
});

test('Make follows the design while it is open', { timeout }, async t => {
  const open = await wardrobes(t), count = () => { const shown = root(open).querySelector<HTMLElement>('.make-page .insight-count')!; return shown.hidden ? 0 : Number(shown.textContent); };
  await page.press('Make');
  const before = count();
  await page.press('Size');
  await page.type(/^Width/, '300');
  await page.press('Make');
  assert.notEqual(count(), before, 'a wide wardrobe has more to put right');
  await page.press('Undo');
  assert.ok(root(open).querySelector('.make-page.show'));
  assert.equal(count(), before);
  assert.deepEqual(open.errors, []);
});

test('a piece too small for any fitting is not called full', { timeout }, async t => {
  const open = await openAgain(t, { kind: 'wardrobe', width: 20, shape: 'regular' }, () => {}), word = () => root(open).querySelector('.product-page .bar-cards')!.previousElementSibling?.textContent;
  await page.press('Fittings');
  assert.deepEqual(states(open)[0]!.secs.flat(), []);
  assert.equal(word(), 'It is too small for a fitting. Make the piece larger under Size.');
  assert.deepEqual(open.errors, []);
});

test('a window made wider while a sheet is open shows the section in its place', { timeout }, async t => {
  await page.resize(800, t);
  const open = await wardrobes(t), sheet = () => root(open).querySelector<HTMLElement>('[data-editor-id="pop2"]')!;
  await open.tap(open.editor!, 50, 115, 30);
  await page.press('Fittings');
  assert.ok(sheet().classList.contains('show') && !sheet().hasAttribute('data-page'));
  await page.resize(1280, t);
  assert.ok(sheet().classList.contains('show') && sheet().hasAttribute('data-page'));
  assert.ok(headings(open, '.product-page').length > 2);
  assert.deepEqual(open.errors, []);
});
