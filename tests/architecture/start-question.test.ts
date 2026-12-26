import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Window } from 'happy-dom';
import { PLATFORM_OFFER } from './platform-offer';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { readyMadeOffer } from '../../src/ideas/domain/ready-made-offer';
import { createEditorLifetime } from '../../src/kit/presentation/viewport/editor-lifetime.js';
import { firstVisit } from '../../src/website/presentation/experience/first-visit';

/** An editor with a view in it, asking how a person would like to start. */
function asked() {
  const document = new Window().document as unknown as Document, app = document.createElement('main'), lifetime = createEditorLifetime(), put: unknown[] = [];
  document.body.append(app);
  const visit = firstVisit({ app, lifetime, designId: undefined, brand: 'Studio', auto: true, signIn: undefined, sketch: () => {}, spec: PLATFORM_OFFER,
    offer: readyMadeOffer(PLATFORM_STUDIO) as unknown as Parameters<typeof firstVisit>[0]['offer'], snapshot: () => '', toast: assert.fail,
    buildInBackground: async () => ({ ok: true, project: 'the room' }) as never, replace: project => { put.push(project); } })!;
  visit.open(() => {});
  const press = async (words: string) => {
    const button = [...app.querySelectorAll('button')].find(b => b.textContent!.includes(words));
    assert.ok(button, words);
    button.click();
    await new Promise(done => { setTimeout(done); });
  };
  return { app, lifetime, put, visit, press, hidden: () => app.classList.contains('asking-start') };
}

test('the view is hidden while the start question stands over it, and only then', async () => {
  const { hidden, press, put, app } = asked();
  assert.ok(hidden(), 'asked');
  await press('Browse layouts');
  assert.ok(!hidden(), 'the gallery covers the view by itself');
  await press('Back to start');
  assert.ok(hidden(), 'asked again');
  await press('Browse layouts');
  await press('One-wall kitchen');
  assert.deepEqual([put, hidden(), app.childElementCount], [['the room'], false, 0], 'the room that was picked is seen');
});

test('the view comes back however the start question goes', async () => {
  for (const words of ['Skip', 'Sketch your own', 'Plan my wardrobe']) {
    const { hidden, press } = asked();
    await press(words);
    assert.ok(!hidden(), words);
  }
  const shared = asked();
  shared.visit.close();
  assert.ok(!shared.hidden(), 'another design is opened over it');
  const outside = asked();
  outside.app.dispatchEvent(new (outside.app.ownerDocument.defaultView as unknown as typeof globalThis).Event('pointerdown', { bubbles: true }));
  assert.ok(!outside.hidden(), 'a press beside it');
});

/** Safari 26 looks for a `:has()` again when it likes: the kitchen that was picked stayed hidden for 25 seconds. */
test('the editor hides its view by what stands on its own root, never by looking for what is in it', () => {
  const css = readFileSync('src/website/presentation/experience/first-visit.css', 'utf8');
  assert.match(css, /#app\.asking-start :is\(#c,[^)]*\)\{visibility:hidden\}/);
  assert.doesNotMatch(css, /:has\(/);
});
