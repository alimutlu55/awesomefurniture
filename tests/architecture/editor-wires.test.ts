// The wires of the editor, touched once each: what editor-runtime.ts and mount-editor-bindings.js bind is used as a person
// uses it, and asked is what that person then sees or what is saved. A cut wire fails its own step or one soon after. The long
// story of a design, and what is saved as it is left, is mounted-editor.test.ts.
//
// Some controls are in the page while the stylesheets show them to nobody, at any width: zoom in and out, the list of
// wardrobes and the button that adds one, the bar of a fitting, the fold of a panel, the menu at a plus, the shapes and
// the copying of a divider. Their wires are there all the same, so they are pressed as elements (`pressUnseen`).
//
// Five wires cannot be noticed by anybody:
//   - bindPanelHeaderDrag: a press on the head of a panel returns at once, so no panel is ever dragged, and its double
//     click puts back in its place a panel that never left it;
//   - bindItemPanelClose and bindDividerClose: bindResponsiveInspectors gives the same two buttons the same deed after them;
//   - bindColorSchemeChange: its answer reads the clear colour from the page itself, where no stylesheet of the editor sets it;
//   - populateStoragePurposes: the list is filled anew for each fitting before it is shown.
//
// Breaking off a gesture by Escape or by leaving the window is asked in broken-off-gestures.test.ts. Not asked, though a
// person would notice: Auto design (its layouts take 4 s to work out), Swap, what closes a menu besides its own buttons,
// fitting a piece to the room, the measures of a kitchen, the knee space, the address for support, the sheets of a phone,
// the welcome, accounts and credits. The page of the tests has no layout and no touch, so what follows a size or two
// fingers cannot be asked there at all.
import test from 'node:test';
import assert from 'node:assert/strict';
import { withOpenFloors } from '../../src/furniture/domain/wardrobe/open-floor';
import { createEditorSession } from '../../src/editing/application/editor-session';
import { openAgain, openEditor, page } from '../helpers/mounted-editor';

/** Far more than a case takes on a busy machine: one that hangs fails (ms). */
const timeout = 120_000;
const shows = (kind: 'button' | 'dialog' | 'field', name: string) => page.all(kind, name).length > 0;
/** The number written in a field. What the app itself reads there (`value`) is always in centimetres. */
const written = (name: string | RegExp) => Reflect.get(page.window.HTMLInputElement.prototype, 'value', page.the('field', name)) as string;

test('a wardrobe: its sections, doors, dividers and fittings, its menus, and how it is looked at', { timeout }, async t => {
  const open = await openEditor(t, { kind: 'wardrobe', width: 240, shape: 'regular' }), editor = open.editor!, picture = page.the('picture', /^Wardrobe editor/);
  const saved = () => { assert.deepEqual(open.errors, []); return open.design().wardrobes; };
  const piece = () => saved()[0]!.state, drawer = () => piece().secs[1]![0]!, divider = () => piece().dividers[0]!;
  /** Presses a control that is in the page and shown to nobody: `id`, or what is `within` it. */
  const pressUnseen = async (id: string, within = '') => { (within ? open.control(id).querySelector<HTMLElement>(within)! : open.control(id)).click(); await page.pause(); };

  await t.test('sections', async () => {
    await open.tap(editor, 0, 100, 30);
    await page.press('Size');
    await page.press('Split selected section');
    await page.press('Split selected section');
    assert.equal(piece().n, 3);
    await page.press('Merge selected section');
    assert.equal(piece().n, 2);
  });

  await t.test('dragged along the wall', async () => {
    const at = (x: number) => editor.projectPoint(x, 100, 30);
    await page.drag(picture, at(-90), [at(-80), at(-40)], true);
    assert.equal(saved()[0]!.x, 0, 'the pointer was taken away');
    await page.drag(picture, at(-90), [at(-80), at(-40)]);
    assert.equal(saved()[0]!.x, 37);
    await page.press('Undo');
    assert.equal(saved()[0]!.x, 0);
  });

  await t.test('doors', async () => {
    await page.press('Fronts');
    await page.press('glass doors');
    assert.equal(piece().doors, 'glass');
    await page.press('No doors');
    assert.equal(piece().doors, 'none');
  });

  await t.test('a divider', async () => {
    await page.press('Fittings');
    await page.press('Divider');
    await page.type('Gap left', '40');
    assert.equal(divider().x, 40.9);
    await page.type('Adjust gap left', '50');
    assert.equal(divider().x, 50.9);
    await page.type('Divider height', '150');
    assert.equal(divider().y1, 150);
    await pressUnseen('divider-dup');
    assert.equal(piece().dividers.length, 2);
    await page.press('Remove divider');
    assert.equal(piece().dividers.length, 1);
    await page.press('Fittings');
    assert.ok(!shows('field', 'Divider height'));
  });

  await t.test('a fitting', async () => {
    await page.key('Escape');
    await open.tap(editor, 60, 100, 30);
    await page.press('Fittings');
    await pressUnseen('pop2', '.pmin');
    assert.ok(!shows('button', 'Drawer'), 'the fittings are folded away');
    await pressUnseen('pop2', '.pmin');
    assert.ok(shows('button', 'Drawer'));
    const openedSection = () => page.the('button', 'Fittings').getAttribute('aria-expanded');
    await page.press('Hide panel');
    assert.equal(openedSection(), 'false', 'the panel closes');
    await page.press('Show panel');
    assert.equal(openedSection(), 'true', 'and opens again with the fittings');
    await pressUnseen('pill-menu', '[data-m="drawer"]');
    assert.equal(drawer().k, 'drawer');
    await open.tap(editor, 60, 20, 30);
    await page.press('What it stores');
    await page.type('Stores', 'small');
    assert.equal(drawer().purpose, 'small');
    await page.press('Size');
    await page.type('Item width', '60');
    assert.equal(drawer().w, 60);
    await page.type('Adjust item height', '26');
    assert.equal(drawer().h, 26);
    await page.press('Finish');
    assert.ok(!shows('field', 'Item height'));
  });

  await t.test('its edges', async () => {
    const top = page.the('button', 'Resize item height from the top'), at = (height: number) => editor.projectPoint(30, height, 30);
    await page.drag(top, at(26), [at(24), at(23)]);
    assert.equal(drawer().h, 23);
    top.focus();
    await page.key('ArrowDown');
    assert.equal(drawer().h, 22);
  });

  await t.test('the menus of a fitting', async () => {
    await page.rightClick(picture, editor.projectPoint(30, 12, 30));
    await page.press('Align right');
    assert.equal(drawer().ax, 'r');
    await pressUnseen('item-bar', '[data-ib="typ"]');
    assert.ok(!open.control('item-type-menu').hidden);
  });

  await t.test('the shape of the piece', async () => {
    await pressUnseen('left', '[data-template="sloped"]');
    assert.equal(piece().shape?.template, 'sloped');
  });

  await t.test('how it is looked at', async () => {
    const width = () => editor.projectPoint(100, 100, 30).x - editor.projectPoint(-100, 100, 30).x, widths = [width()];
    await page.wheel(picture, { x: .5, y: .5 }, -300);
    widths.push(width());
    await pressUnseen('zoom-out');
    widths.push(width());
    await pressUnseen('zoom-in');
    widths.push(width());
    assert.ok(widths[0]! < widths[1]! && widths[1]! > widths[2]! && widths[2]! < widths[3]!, 'nearer, away and nearer again: ' + widths.join());
  });

  await t.test('several wardrobes', async () => {
    await pressUnseen('wardrobe-add');
    assert.equal(saved().length, 2);
    assert.ok(shows('button', 'Remove wardrobe 2'));
    Object.assign(open.control('wardrobe-select'), { value: '1' }).dispatchEvent(new page.window.Event('change'));
    await page.pause();
    assert.ok(shows('button', 'Remove wardrobe 1'));
  });

  await t.test('emptied and removed', async () => {
      await page.press('Reset');
    assert.deepEqual(piece().secs.flat(), []);
    await page.press('Remove wardrobe 1');
    assert.equal(saved().length, 1);
  });
});

test('a design come back to: what the page says of it, its menus and dialogs, the room round it, and another design put in its place', { timeout }, async t => {
  // A drawer stands in the first of two sections, which has no floor board to stand on: the design is as it was saved, and cannot be built.
  const open = await openAgain(t, { kind: 'wardrobe', width: 240, shape: 'regular' }, ({ does }) => {
    does(({ piece }) => piece.changeSections(1));
    does(({ piece }) => piece.addMod('drawer'));
    does(({ cabinet }) => Object.assign(cabinet.state, withOpenFloors(cabinet.state, [0])));
  }), editor = open.editor!;
  const saved = () => { assert.deepEqual(open.errors, []); return open.design(); };
  const inEditor = (selector: string) => open.root.shadowRoot!.querySelector<HTMLElement>(selector);
  const NOT_BUILT = /does not work as it is built/, first = open.expected.document();

  await t.test('greeted, and told what does not work', async () => {
    assert.match(open.notice(), NOT_BUILT);
    await page.pause();
    assert.match(inEditor('.rc-card')?.textContent ?? '', /Welcome back/);
  });

  await t.test('the menu: millimetres, the reach, and a link to share', async () => {
    await page.press('Menu');
    assert.ok(shows('button', 'Privacy and terms'));
    await page.press('Millimetres');
    await page.press('Use a max reach for this project');
    assert.equal(saved().maxReach, 185);
    await page.press('Share');
    await page.until(() => /^Link copied/.test(open.notice()));
    assert.match(open.notice(), /^Link copied/);
    assert.match(await page.window.navigator.clipboard.readText(), /\/editor\/#design=./);
  });

  await t.test('dialogs', async () => {
    await page.press('Menu');
    await page.press('Shortcuts and help');
    assert.match(page.the('dialog', 'Shortcuts and help').textContent, /Add to the selected section/);
    await page.key('Escape');
    await page.press('Menu');
    await page.press(/^Design check/);
    assert.ok(shows('dialog', 'Design check'));
    await page.key('Escape');
    assert.ok(!shows('dialog', 'Design check'));
    await page.press('Add furniture');
    const asked = t.mock.method(page.window, 'fetch', async () => Response.json({ images: [] }));
    await page.press('AI image');
    await page.press('Close dialog');
    assert.deepEqual(asked.mock.calls.map(call => call.arguments[0]), ['/api/design-images'], 'the window asks what images there are');
    asked.mock.restore();
  });

  await t.test('another piece, and its size in millimetres', async () => {
    await page.press('Drawer unit');
    assert.deepEqual(saved().wardrobes.map(({ state }) => state.w), [240, 60]);
    await page.press('Size');
    assert.equal(written(/ width$/), '600');
  });

  await t.test('a room, and its plan', async () => {
    await page.press('Room');
    await page.press(/^Rectangle/);
    assert.equal(saved().studio!.walls.length, 4);
    await page.press('2D');
    assert.ok(!inEditor('.studio-2d-planner')!.hidden);
    await page.press('3D');
    assert.ok(inEditor('.studio-2d-planner')!.hidden);
  });

  await t.test('another design in its place', async () => {
    await page.follow(await page.window.navigator.clipboard.readText());
    await page.until(() => /^This is the shared design/.test(open.notice()));
    assert.match(open.notice(), /^This is the shared design/);
    assert.equal(saved().wardrobes.length, 1);
    await page.press('Undo');
    assert.equal(saved().wardrobes.length, 2);
    editor.viewport.render(first, createEditorSession());
    await page.pause();
    assert.match(open.notice(), NOT_BUILT);
    assert.equal((page.the('button', 'Undo') as HTMLButtonElement).disabled, true);
    open.saved('shown from outside');
    await page.press('Menu');
    await page.press('Reset');
    assert.deepEqual(saved().wardrobes, []);
  });
});

test('a fitting taken out from its panel leaves the doors open, so the place it left is seen', { timeout }, async t => {
  const open = await openAgain(t, { kind: 'wardrobe', width: 100, shape: 'regular' }, ({ does }) => { does(({ piece }) => { piece.setDoors('hinged'); piece.addMod('folded'); }); });
  const tapDoor = () => open.tap(open.editor!, -20, 120, 30);
  await open.tap(open.editor!, 0, 100, 30);
  await tapDoor();
  assert.ok(page.all('button', 'Open or close this door').length, 'shut to begin with');
  await page.key('Escape');
  await page.key('ArrowUp');
  await page.press('Remove folded shelf');
  assert.ok(!page.all('button', 'Close item settings').length, 'its panel closes');
  await tapDoor();
  assert.ok(page.all('button', 'Close').length, 'the door stands open');
});
