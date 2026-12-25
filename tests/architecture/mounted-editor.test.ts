// The editor opened whole and used as a person uses it. What every other test takes for granted is asked here: that the
// buttons, fields and keys of the page reach the commands, and that what they make is what is saved.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openEditor, openWorkspace, page } from '../helpers/mounted-editor';
import { chooseInside } from '../../src/editing/application/projects/editor-scene';

/** Far more than a case takes on a busy machine: one that hangs fails (ms). */
const timeout = 120_000;
/** A deed after which nobody waits: the editor, which saves every 2.5 s, has not yet saved it by itself. */
const AT_ONCE = 0;

/** Nothing of a closed editor goes on: no timer or frame to come, no graphics context held, no element left; and it closed without a complaint. */
function assertNothingLeft({ root, errors }: { root: HTMLElement; errors: string[] }) {
  assert.deepEqual({ errors, elements: root.shadowRoot!.childElementCount, ...page.goesOn }, { errors: [], elements: 0, timers: 0, contexts: 0 });
}
const shows = (kind: 'button' | 'dialog', name: string | RegExp) => page.all(kind, name).length > 0;

test('a wardrobe: selected, sized, fitted, undone and redone, looked at in Make, Drawings and Sketch, and closed', { timeout }, async t => {
  const open = await openEditor(t, { kind: 'wardrobe', width: 240, shape: 'regular' }), { expected, saved } = open;
  const tapWardrobe = (height: number) => open.tap(open.editor!, 0, height, 30);

  assert.ok(shows('button', 'Remove wardrobe 1'), 'a start link opens on what it built');
  await page.key('Escape');
  assert.ok(!shows('button', 'Remove wardrobe 1'), 'Escape lets go of it');
  await tapWardrobe(100);
  assert.ok(shows('button', 'Remove wardrobe 1'), 'a tap on the wardrobe selects it');

  await page.press('Size');
  await page.type('Width', '200');
  expected.does(({ scene }) => scene.setCabinetSize('w', 200));
  saved('its width typed');

  await page.press('Fittings');
  await page.press('Drawer');
  expected.does(({ piece }) => piece.addMod('drawer'));
  saved('a drawer added');

  await page.press('Undo');
  expected.does(({ undo }) => undo());
  saved('undone');
  await page.press('Redo');
  expected.does(({ redo }) => redo());
  saved('redone');

  await page.press('Make');
  assert.ok(shows('button', /^Assembly/), 'Make is open');
  await page.press('Done');
  assert.ok(!shows('button', /^Assembly/), 'Make is closed');
  saved('Make opened and closed');

  await page.press('Menu');
  await page.press('Technical drawings');
  assert.ok(page.the('dialog', 'Technical drawings').querySelectorAll('.drawings-sheet img').length > 1, 'the sheets are drawn');
  await page.press('Close technical drawings');
  assert.ok(!shows('dialog', 'Technical drawings'));
  saved('Drawings opened and closed');

  await page.press('Size');
  await page.press(/^Sketch/);
  await page.press('Close');
  assert.ok(shows('button', 'Update piece'), 'the sketch is there once its introduction is closed');
  await page.press('Cancel');
  assert.ok(!shows('dialog', 'Sketch'));
  saved('Sketch opened and closed');

  await tapWardrobe(20);
  assert.ok(shows('button', 'Remove drawer'), 'a tap on the drawer selects it');
  await page.key('Escape');
  assert.ok(shows('button', 'Remove wardrobe 1'), 'Escape goes back to the wardrobe');
  saved('Escape');

  await tapWardrobe(20);
  await page.key('Delete');
  expected.does(({ piece, cabinet }) => { chooseInside(cabinet, { bay: 0, item: 0 }); piece.removeTop(); });
  saved('the drawer deleted');

  await page.press('Undo', AT_ONCE);
  expected.does(({ undo }) => undo());
  await page.leave();
  saved('undone, and the page left at once');
  assert.equal(open.editor, null);
  assertNothingLeft(open);
});

test('a kitchen: its cabinet sized, a second one put beside it, undone and redone by keyboard, its drawings, and closed', { timeout }, async t => {
  const open = await openEditor(t, { kind: 'kitchen' }), { expected, saved } = open, { x, z } = expected.commands.cabinet;
  await open.tap(open.editor!, x, 40, z);
  await page.press('Size');
  await page.type(/ width$/, '80');
  expected.does(({ scene }) => scene.setCabinetSize('w', 80));
  saved('its width typed');

  await page.press('Duplicate');
  expected.does(({ scene }) => scene.addCabinet(true));
  saved('duplicated');

  await page.key('z', { ctrlKey: true });
  expected.does(({ undo }) => undo());
  saved('undone');
  await page.key('y', { ctrlKey: true });
  expected.does(({ redo }) => redo());
  saved('redone');

  await page.press('Drawings');
  await page.press(/^Technical drawings/);
  await page.press('Close technical drawings');
  assert.ok(!shows('dialog', 'Technical drawings'));
  saved('Drawings opened and closed');

  await page.key('z', { ctrlKey: true }, AT_ONCE);
  expected.does(({ undo }) => undo());
  await page.leave();
  saved('undone, and the page left at once');
  assertNothingLeft(open);
});

test('the workspace: a design changed, left and renamed, another made and deleted, and the first opened and changed again', { timeout }, async t => {
  const open = await openWorkspace(t, { kind: 'wardrobe', width: 240, shape: 'regular' }), { expected, kept, check } = open;
  const name = expected.document().name, names = async () => (await kept()).map(design => design.name);
  const typeWidth = async (width: number) => {
    await open.tap(open.editor!, 0, 100, 30);
    await page.press('Size');
    await page.type('Width', String(width), AT_ONCE);
    expected.does(({ scene }) => scene.setCabinetSize('w', width));
  };

  const backAtOnce = async () => { await page.press('Back to your designs', AT_ONCE); assert.equal(open.editor, null, 'the editor is closed once its design is left'); };

  await typeWidth(200);
  await backAtOnce();
  assert.deepEqual(await names(), [name]);
  check('left at once', (await kept())[0], expected.document());
  assert.ok(open.drafts.preview(expected.document().id), 'its picture is kept for the list');
  await page.pause();

  await page.press('New design');
  await page.type('Design name', 'Hall');
  await page.press('Create design');
  assert.ok(open.editor, 'the new design is open');
  await page.press('Back to your designs');
  assert.deepEqual(await names(), ['Hall', name].sort());

  await page.press('Select');
  await page.press('Select ' + name);
  await page.press('Rename');
  await page.type('Design name', 'Bedroom');
  await page.press('Save name');
  assert.deepEqual(await names(), ['Bedroom', 'Hall']);

  await page.press('Select Hall');
  await page.press('Delete');
  await page.press('Delete');
  assert.deepEqual(await names(), ['Bedroom']);

  await page.press('Open Bedroom');
  await typeWidth(180);
  await backAtOnce();
  assert.deepEqual(await names(), ['Bedroom']);
  check('opened again', (await kept())[0], { ...expected.document(), name: 'Bedroom' });

  await open.close();
  assertNothingLeft(open);
});
