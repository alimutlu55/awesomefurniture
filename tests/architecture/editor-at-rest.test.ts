// The view in the editor itself: it rests, and every cause is wired to it (view-3d/presentation/draw-pace.ts).
import { page, openEditor } from '../helpers/mounted-editor';
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';

const timeout = 120_000;

/** An editor with one wardrobe, whose drawings are counted. */
async function watched(t: TestContext) {
  // happy-dom loads no image, and says nothing of it: here they arrive when the test lets them.
  const asked: { onload?(): void }[] = [], Image = page.window.Image;
  page.window.Image = class { constructor() { asked.push(this); } } as unknown as typeof Image;
  t.after(() => { page.window.Image = Image; });
  const open = await openEditor(t, { kind: 'wardrobe', width: 240, shape: 'regular' });
  assert.equal(open.editor!.scene().wardrobes.length, 1);
  let drawn = 0;
  t.mock.method(THREE.Scene.prototype, 'updateMatrixWorld', function (this: THREE.Scene, force?: boolean) { drawn++; THREE.Object3D.prototype.updateMatrixWorld.call(this, force); });
  /** Lets a frame's time pass; answers whether the view was drawn in it. */
  const frame = async (ms = 16) => { const before = drawn; await page.pause(ms); return drawn > before; };
  return { ...open, frame,
    selectPiece: () => { const { x, z } = open.editor!.scene().wardrobes[0]!; return open.tap(open.editor!, x, 100, z + 30); },
    /** Lets the images arrive, and waits until a quarter of a second passes without a drawing. */
    async rest() {
      for (let still = 0, frames = 0; still < 5; frames++) {
        for (const image of asked.splice(0)) image.onload!();
        assert.ok(frames < 400, 'it never comes to rest');
        still = await frame(50) ? 0 : still + 1;
      }
    },
    /** The view is drawn at every frame of so many seconds. */
    async drawnFor(seconds: number, what: string) { for (let n = 0; n < seconds * 20; n++) assert.ok(await frame(50), `${what}, after ${n / 20} s`); },
  };
}

test('an editor nobody touches comes to rest, and draws what happens to it in the very next frame', { timeout }, async t => {
  const { editor, control, errors, frame, rest, drawnFor, selectPiece } = await watched(t);
  const causes: Record<string, () => unknown> = {
    'a press': () => page.press('Fronts', 0),
    'a key': () => page.key('Escape', {}, 0),
    // Told by who redraws alone: the event is one that does not leave the editor.
    'a step of an edit still in hand': () => {
      const angle = page.window.document.createElement('input');
      Object.assign(angle.dataset, { k: 'angle', s: '0' });
      control('shape-panels').append(angle);
      angle.dispatchEvent(new page.window.Event('focusin', { bubbles: true }));
    },
    'a design built by an assistant': () => (page.window as unknown as { furnidraw: { build(spec: object): unknown } }).furnidraw.build({ specVersion: 1, wardrobes: [{ width: 150, height: 220, depth: 60 }] }),
    'an edit': () => page.press('Undo', 0),
    'a picture for the list of designs, drawn on the same canvas': () => editor!.preview(),
  };
  await drawnFor(3, 'it is drawn while images are on their way');
  await selectPiece();
  for (const [cause, happens] of Object.entries(causes)) {
    await rest();
    // The deed itself draws nothing in a page whose frames stand still, unless it is the picture.
    await happens();
    assert.ok(await frame(), cause);
  }
  assert.deepEqual(errors, []);
});

test('a key that Make keeps to itself is drawn in the very next frame too', { timeout }, async t => {
  const { errors, frame, rest, selectPiece } = await watched(t);
  await selectPiece();
  await page.press(/^Make/);
  await rest();
  page.window.document.body.dispatchEvent(new page.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true }));
  assert.ok(await frame());
  assert.equal(page.all('button', 'Done').length, 0, 'Make has closed');
  assert.deepEqual(errors, []);
});

test('what goes on by itself is drawn at every frame to its end', { timeout }, async t => {
  const { editor, errors, rest, drawnFor, selectPiece } = await watched(t);
  await rest();
  // With the press that would start it.
  page.window.dispatchEvent(new page.window.Event('click'));
  editor!.playAssembly();
  // Longer than a press alone keeps it drawing.
  await drawnFor(3, 'the parts fly to their places');
  await rest();
  await selectPiece();
  await page.press('Make');
  await page.press('Open');
  await page.press('Assembly');
  await drawnFor(6, 'the film of the assembly plays');
  assert.deepEqual(errors, []);
});

test('no image reaches the view past the one place that keeps it drawing until it is there', () => {
  const at = 'src/view-3d/presentation/', files = readdirSync(at).filter(file => /\.[jt]s$/.test(file));
  assert.deepEqual(files.filter(file => /\bnew [\w.!]*(Image|ImageLoader|TextureLoader)\(|createImageBitmap/.test(readFileSync(at + file, 'utf8'))), ['arriving-images.ts']);
});
