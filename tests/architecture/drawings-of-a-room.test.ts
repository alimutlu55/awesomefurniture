import { test } from 'node:test';
import assert from 'node:assert/strict';
import { page } from '../helpers/browser-page';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { bindDrawingsViewer } from '../../src/documents/presentation/drawings-viewer';
import { startingScene, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { editing } from '../helpers/comfort';

const document = page.window.document as unknown as Document;

/** The viewer on a bare page, its credits refusing: what was asked of them, and what the person was told. */
function viewer(scene: EditorScene) {
  const host = document.createElement('div'), charged: string[] = [], told: string[] = [];
  host.innerHTML = '<div id="app"></div><div id="menu"></div>';
  document.body.append(host);
  const { open } = bindDrawingsViewer({ studioCtx: PLATFORM_STUDIO, dom: { $: selector => host.querySelector<HTMLElement>(selector)!, document, host },
    lifetime: { listen: (target, event, handler) => { target.addEventListener(event, handler); }, cleanup() {} }, scene: () => scene, closeMenu() {},
    credits: { badge() {}, charge: async feature => { charged.push(feature); return false; } }, producer: 'Test', toast: message => { told.push(message); } });
  return { open, charged, told };
}

test('drawings of a room without furniture are not paid for, nor is the free set used up on them', () => {
  const bare = { ...startingScene(), wardrobes: [] }, empty = viewer(bare);
  empty.open();
  assert.deepEqual([empty.charged, empty.told], [[], ['There is no furniture in the room yet. Add a piece first.']]);
  const { held, scenes } = editing();
  if (!held.scene.wardrobes.length) scenes.addCabinet(false);
  const furnished = viewer(held.scene);
  furnished.open();
  assert.deepEqual([furnished.charged, furnished.told], [['technical-drawings'], []]);
});
