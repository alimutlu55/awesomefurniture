// What the sections of the left bar do beside the room, in the editor as it runs: each choice on their pages changes the
// design, and nothing else has to be pressed.
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { openAgain, page } from '../helpers/mounted-editor';
import { LEFT_BAR_SECTIONS } from '../../src/layout/domain/pieces/left-bar-sections';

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
/** Taps a piece at its middle; the doors of a wardrobe say which it is. */
async function choose(open: Open, index: number) {
  await page.key('Escape');
  const { x, z } = open.design().wardrobes[index]!;
  await open.tap(open.editor!, x, 150, z + 30);
}
/** Gives the room walls, and goes back to the furniture. */
async function withRoom(open: Open) {
  await page.press('Room');
  await pressIn('.product-page', /^Rectangle/);
  assert.equal(open.design().studio!.walls.length, 4);
}

test('Fittings: a card puts its fitting in, a word finds it, and one group can be looked at alone', { timeout }, async t => {
  const open = await wardrobes(t), inside = () => states(open)[0]!.secs.flat().map(({ k }) => k);
  await choose(open, 0);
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
  await page.press('All');
  assert.deepEqual(headings(open, '.product-page'), groups);
  assert.deepEqual(open.errors, []);
});

test('Room: its size is typed, its walls take a paint, and a door goes in', { timeout }, async t => {
  const open = await wardrobes(t);
  await page.press('Room');
  assert.equal(headings(open, '.product-page')[0], 'Add room', 'the first thing there is to do');
  await withRoom(open);
  assert.equal(headings(open, '.product-page').at(-1), 'Add room', 'then one more thing to add, after the rest');
  await page.press('Size');
  assert.deepEqual(headings(open, '[data-studio-resize]'), [], 'nothing to add among its sizes');
  const paint = () => open.design().studio!.walls.map(({ paint, color }) => paint ?? color), was = paint();
  await page.type('Ceiling height', '280');
  assert.ok(open.design().studio!.corners.length && open.design().studio!.walls.every(({ height }) => height === undefined || height === 280));
  await page.press('Paint');
  await pressIn('.mp-body', /Alpine White|White/);
  assert.notDeepEqual(paint(), was);
  assert.equal(new Set(paint()).size, 1, 'every wall has it');
  await page.press('Add');
  const { openings } = open.design().studio!;
  await page.press(/^Door\d/);
  assert.equal(open.design().studio!.openings.length, openings.length, 'it waits for its wall');
  await open.tap(open.editor!, 0, 240, Math.min(...open.design().studio!.corners.map(corner => corner.z)) + 5);
  assert.equal(open.design().studio!.openings.length, openings.length + 1);
  assert.deepEqual(open.errors, []);
});

test('Size: between the walls, up to the ceiling, and another shape', { timeout }, async t => {
  const open = await wardrobes(t);
  await withRoom(open);
  await page.press('Furniture');
  await choose(open, 0);
  await page.press('Size');
  const { w, h } = states(open)[0]!;
  await pressIn('.fit-cards', /^Fit/);
  assert.ok(states(open)[0]!.w > w, 'as wide as the free wall');
  await pressIn('.fit-cards', /^Up to the ceiling/);
  assert.ok(states(open)[0]!.h > h, 'as high as the room');
  await pressIn('.bar-cards', /^Sloped/);
  assert.equal(focused(open), 'Sloped');
  assert.ok(states(open)[0]!.shape, 'a wardrobe under a roof');
  assert.deepEqual(chosen(open, '[data-editor-id="size-shapes"]'), ['Sloped']);
  assert.deepEqual(open.errors, []);
});

test('Fronts: all of it first, and a tab shows its own alone', { timeout }, async t => {
  const open = await wardrobes(t, 2), panel = '[data-editor-id="left"] .hp';
  const pages = () => [...root(open).querySelectorAll<HTMLElement>(`${panel} [role="tabpanel"]:not([hidden])`)].map(({ className }) => className);
  const tab = () => root(open).querySelector(`${panel} [role="tab"][aria-selected="true"]`)!.textContent, all = ['hp-doors', 'hp-drawers', 'hp-style', 'hp-handles'];
  /** Goes from one piece to the other, with the panel open. */
  const over = async (index: number) => { const { x, z } = open.design().wardrobes[index]!; await open.tap(open.editor!, x, 150, z + 30); };
  await choose(open, 1);
  await page.press('Fronts');
  assert.deepEqual([tab(), pages()], ['All', all]);
  await page.press('Sliding doors');
  await over(0);
  await pressIn(`${panel} .hp-tabs`, 'Style');
  assert.deepEqual([tab(), pages()], ['Style', ['hp-style']]);
  root(open).querySelector<HTMLElement>(`${panel} [data-front-reveal]:not([aria-pressed="true"])`)!.click();
  await page.pause();
  assert.deepEqual([tab(), pages()], ['Style', ['hp-style']], 'a choice leaves it open');
  await over(1);
  assert.deepEqual([tab(), pages()], ['All', all], 'sliding doors have no style');
  assert.deepEqual(open.errors, []);
});

test('Finish: a colour goes on the whole piece unless one part is chosen, and a palette brings its metal too', { timeout }, async t => {
  const open = await wardrobes(t), its = () => { const { carcassDecorId, frontDecorId, handleFinish } = states(open)[0]!.materials!; return { carcassDecorId, frontDecorId, handleFinish }; };
  await choose(open, 0);
  await page.press('Finish');
  assert.deepEqual(chosen(open, '.mp .bar-tabs'), ['All']);
  const metal = its().handleFinish;
  await page.press(/Alpine White(Super-matte|Matte)?$/);
  const white = its();
  assert.equal(white.carcassDecorId, white.frontDecorId);
  assert.equal(white.handleFinish, metal);
  await page.press('Cabinet body');
  await page.press(/Vicenza Oak$/);
  assert.equal(its().frontDecorId, white.frontDecorId, 'the fronts keep their colour');
  assert.notEqual(its().carcassDecorId, white.carcassDecorId);
  await page.press('All');
  await page.press(/^Angora & Walnut/);
  assert.equal(its().handleFinish, 'brushed_brass');
  assert.deepEqual(chosen(open, '.palette-rail'), ['Angora & Walnut']);
  assert.deepEqual(open.errors, []);
});

test('with nothing chosen Finish goes to every piece, and marks only what they all have', { timeout }, async t => {
  const open = await wardrobes(t, 2), samples = () => root(open).querySelectorAll('.mp-body [aria-pressed="true"]').length;
  await page.press('Finish');
  await page.press(/Alpine White(Super-matte|Matte)?$/);
  assert.deepEqual([samples(), new Set(states(open).map(({ materials }) => materials!.frontDecorId)).size], [1, 1]);
  await choose(open, 0);
  await page.press('Finish');
  await page.press(/^Angora & Walnut/);
  assert.deepEqual(chosen(open, '.palette-rail'), ['Angora & Walnut']);
  await page.key('Escape');
  await page.press('Finish');
  assert.deepEqual([chosen(open, '.palette-rail'), samples()], [[], 0]);
  await page.press(/^Angora & Walnut/);
  assert.deepEqual(chosen(open, '.palette-rail'), ['Angora & Walnut']);
  assert.deepEqual(open.errors, []);
});

test('Copy finish gives the whole look of the chosen piece to the pieces that are tapped', { timeout }, async t => {
  const open = await wardrobes(t, 3), look = (at: number) => { const { carcassDecorId, frontDecorId, handleFinish } = states(open)[at]!.materials!; return [carcassDecorId, frontDecorId, handleFinish]; };
  const offered = (part: string) => !!root(open).querySelector(`[data-editor-id="${part}"] :is([data-action="copy-finish"],[data-tool="copy-finish"])`);
  await page.press('Finish');
  assert.ok(!offered('toolbar'), 'with nothing chosen a finish goes to every piece already');
  await choose(open, 0);
  await page.press('Finish');
  await page.press(/^Angora & Walnut/);
  const own = look(1);
  assert.notDeepEqual(look(0), own);
  assert.ok(!offered('left-panel'), 'it is on the toolbar alone');
  await pressIn('[data-editor-id="toolbar"]', 'Copy finish');
  await open.tap(open.editor!, open.design().wardrobes[2]!.x, 150, open.design().wardrobes[2]!.z + 30);
  await page.press(/^Give 1/);
  assert.deepEqual([look(1), look(2)], [own, look(0)]);
  assert.deepEqual(open.errors, []);
});

test('what a section holds has a button there', { timeout }, async t => {
  const open = await wardrobes(t, 2), missing: string[] = [];
  // Auto design starts from a card of its own, and Make shows its views themselves instead of a menu of them.
  const standsAs: Readonly<Record<string, string>> = { auto: '[data-plan-inside]', 'make-view': '[data-tool="view-iso"]' };
  const look = async (chosen: boolean) => {
    for (const { id, holds } of LEFT_BAR_SECTIONS) {
      const button = holds && root(open).querySelector<HTMLElement>(`[data-section="${id}"]`);
      if (!button || (id === 'drawings') === chosen) continue;
      if (button.getAttribute('aria-expanded') !== 'true') { button.click(); await page.pause(); }
      for (const tool of holds) {
        const line = root(open).querySelector(`[data-editor-id="left-panel"] ${standsAs[tool] ?? `[data-tool="${tool}"]`}`);
        if (!line || line.closest('[hidden]')) missing.push(`${id}: ${tool}`);
      }
    }
  };
  await look(false);
  await choose(open, 0);
  await look(true);
  assert.deepEqual(missing, []);
  assert.deepEqual(open.errors, []);
});

test('Fronts changes every piece, or the one that is chosen, and doors that were taken off can go on again', { timeout }, async t => {
  const open = await wardrobes(t, 2), doors = () => states(open).map(({ doors }) => doors);
  await page.press('Fronts');
  await page.press('glass doors');
  assert.deepEqual(doors(), ['glass', 'glass']);
  await page.press('No doors');
  assert.deepEqual(doors(), ['none', 'none']);
  await page.press('hinged doors');
  assert.deepEqual(doors(), ['hinged', 'hinged']);
  await choose(open, 1);
  await page.press('Fronts');
  await page.press('No doors');
  assert.deepEqual(doors(), ['hinged', 'none']);
  await page.press('glass doors');
  assert.deepEqual(doors(), ['hinged', 'glass']);
  assert.deepEqual(open.errors, []);
});

test('Legs & top: what the piece stands on is one card', { timeout }, async t => {
  const open = await wardrobes(t);
  await choose(open, 0);
  await page.press('Legs & top');
  await pressIn('[data-stand-cards]', /^Legs/);
  assert.deepEqual(chosen(open, '[data-stand-cards]'), ['Legs']);
  assert.deepEqual(open.errors, []);
});

test('every page inside a panel has the way back at its top, and no cross: a step at a time, by its button or by Escape', { timeout }, async t => {
  const open = await wardrobes(t), its = () => states(open)[0]!.materials!;
  /** What one came from and what the page is, for the page that lies on top. */
  const top = () => { const back = [...root(open).querySelectorAll('.page-back')].filter(button => !button.closest('[hidden],.pop:not(.show)')).at(-1); return back ? [back.textContent, back.nextElementSibling!.textContent] : null; };
  const seeAll = async (heading: string) => { [...root(open).querySelectorAll<HTMLElement>(`${heading} .bar-link`)].find(link => link.textContent!.endsWith('See all') && !link.hidden)!.click(); await page.pause(); };
  await choose(open, 0);
  await page.press('Finish');
  assert.equal(top(), null);
  await seeAll('[data-row="oak"]');
  assert.deepEqual(top(), ['Finish', 'Light wood']);
  const oak = root(open).querySelectorAll<HTMLElement>('.list-page .mp-card')[7]!;
  oak.click();
  await page.pause();
  assert.equal(its().frontDecorId, oak.dataset.decorId);
  assert.deepEqual([oak.getAttribute('aria-pressed'), top()], ['true', ['Finish', 'Light wood']], 'a choice does not leave the page');
  await page.key('Escape');
  assert.deepEqual([top(), chosen(open, '.mp .bar-tabs')], [null, ['All']]);
  await seeAll('.palette-rail');
  assert.deepEqual(top(), ['Finish', 'Palettes']);
  await page.press('Fronts');
  assert.equal(top(), null, 'another section is another panel');
  await seeAll('.hp-handle-heading');
  assert.deepEqual(top(), ['Fronts', 'Handle']);
  await page.press(/^Fronts$/);
  await page.press('Make');
  await page.press(/^Parts and cutting list/);
  assert.deepEqual(top(), ['Make', 'Parts and cutting list']);
  root(open).querySelector<HTMLElement>('.make-panel [data-n="2"]')!.click();
  assert.equal(top()![0], 'Parts and cutting list');
  await page.key('Escape');
  assert.deepEqual(top(), ['Make', 'Parts and cutting list']);
  await page.key('Escape');
  assert.equal(top(), null);
  assert.ok(root(open).querySelector('.make-on,.make-tools'), 'Make is open still');
  assert.deepEqual(open.errors, []);
});

test('Make: the parts, the hardware and the cutting list of the chosen piece open from one line', { timeout }, async t => {
  const open = await wardrobes(t, 2);
  await choose(open, 1);
  await page.press('Make');
  await page.press(/^Parts and cutting list/);
  assert.deepEqual([...root(open).querySelectorAll('.make-panel.show [data-tab]')].map(tab => tab.textContent), ['Parts', 'Hardware', 'Cutting']);
  assert.deepEqual(open.errors, []);
});

test('Drawings: each line opens what it names', { timeout }, async t => {
  const open = await wardrobes(t);
  await page.press('Drawings');
  await page.press(/^Technical drawings/);
  await page.press('Close technical drawings');
  assert.deepEqual(open.errors, []);
});

test('a set of drawings that cannot be made says each fault once, leads to the check, and goes to the sheet asked for', { timeout }, async t => {
  const open = await wardrobes(t);
  await choose(open, 0);
  await page.press('Size');
  await page.type(/^Width/, '300');
  await page.key('Escape');
  await page.press('Drawings');
  await page.press(/^Technical drawings/);
  const banner = root(open).querySelector('.drawings-release span')!.textContent!, faults = banner.split('. ').slice(1).join('. ').replace(/\.$/, '').split('; ');
  assert.ok(faults.length && new Set(faults).size === faults.length, banner);
  const jump = root(open).querySelector<HTMLSelectElement>('.drawings-jump')!, sheets = root(open).querySelectorAll('.drawings-sheet img');
  assert.deepEqual([...jump.options].map(({ textContent }) => textContent), [...sheets].map(sheet => sheet.getAttribute('alt')));
  await page.press('Fix in Design check');
  assert.equal(page.all('dialog', 'Technical drawings').length, 0);
  assert.ok(root(open).querySelector('.insight.show'), 'the check is open');
  assert.deepEqual(open.errors, []);
});

test('Drawings says how much is to be fixed, on its button and on its page, as the design is now', { timeout }, async t => {
  const open = await wardrobes(t), said = () => root(open).querySelector('[data-section="drawings"] small')?.textContent;
  assert.equal(said(), undefined);
  await choose(open, 0);
  await page.press('Size');
  await page.type(/^Width/, '300');
  await page.key('Escape');
  assert.match(said()!, /^\d+$/);
  await page.press('Drawings');
  const toFix = () => root(open).querySelector('.drawings-page .insight-count.bad')?.textContent;
  assert.equal(said(), toFix());
  await page.press('Undo');
  assert.deepEqual([said(), toFix()], [undefined, undefined]);
  assert.deepEqual(open.errors, []);
});

test('a piece too small for any fitting is not called full', { timeout }, async t => {
  const open = await openAgain(t, { kind: 'wardrobe', width: 20, shape: 'regular' }, () => {}), word = () => root(open).querySelector('.product-page .bar-cards')!.previousElementSibling?.textContent;
  await choose(open, 0);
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
