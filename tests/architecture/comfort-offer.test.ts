import assert from 'node:assert/strict';
import test from 'node:test';
import { PLATFORM_STUDIO as studioCtx } from '../helpers/platform-catalog';
import { comfortOf, editing, tap } from '../helpers/comfort';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import type { FixAction } from '../../src/domain/engine/rules/engine-rules';
import { translateMessage } from '../../src/presentation/i18n/message';
import { createComfortOffer } from '../../src/presentation/editor/comfort-offer';
import { createToolbarSuggestion } from '../../src/presentation/editor/toolbar-suggestion';
import de from '../../src/presentation/i18n/locales/de.json' with { type: 'json' };
import es from '../../src/presentation/i18n/locales/es.json' with { type: 'json' };
import fr from '../../src/presentation/i18n/locales/fr.json' with { type: 'json' };
import pl from '../../src/presentation/i18n/locales/pl.json' with { type: 'json' };
import pt from '../../src/presentation/i18n/locales/pt.json' with { type: 'json' };
import tr from '../../src/presentation/i18n/locales/tr.json' with { type: 'json' };

/** What an edit left uncomfortable, offered over the toolbar where it happened (presentation/editor/comfort-offer.ts). The
 * editor's model, clock and drag are stood in for. */
function offering(scene: EditorScene) {
  const model = { scene }, waiting = new Map<number, () => void>(), fixed: FixAction[] = [];
  let next = 1, dragging = false, heights = false, drawn = 0;
  const offer = createComfortOffer({ model, studioCtx, dragging: () => dragging, heightOffered: () => heights, changed: () => { drawn++; },
    lifetime: { timeout: callback => { waiting.set(next, callback); return next++; }, cancelTimeout: id => { waiting.delete(id); } },
    fix: action => { fixed.push(action); const before = structuredClone(model.scene), done = tap(model.scene, action); model.scene = done.scene; offer.edited(before); return done.done; } });
  return { model, offer, fixed, drawn: () => drawn, drag: (on: boolean) => { dragging = on; }, heights: (on: boolean) => { heights = on; }, pending: () => waiting.size,
    /** Time goes by. */
    settle: () => { for (const [id, callback] of [...waiting]) { waiting.delete(id); callback(); } },
    edit: (change: (scene: EditorScene) => void) => { const before = structuredClone(model.scene); change(model.scene); offer.edited(before); } };
}
/** A wardrobe of one bay with a drawer at its foot. */
function withDrawer() {
  const { held: { scene }, scenes } = editing(), piece = scenes.addCabinet(false, 'regular', undefined, { w: 90, h: 250 })!;
  piece.state.n = 1;
  piece.state.secs[0] = [{ k: 'drawer', h: 22, y: 0, purpose: 'folded' }] as never;
  return { scene };
}
/** The chosen piece's drawer `y` cm over the inside floor. */
const drawerTo = (scene: EditorScene, y: number) => { scene.wardrobes.find(piece => piece.id === scene.activeWardrobe)!.state.secs[0]![0]!.y = y; };

test('a drawer left too high is offered its way down once the edit has settled, and one tap brings it', () => {
  const { scene } = withDrawer(), at = offering(scene);
  at.edit(now => drawerTo(now, 180));
  assert.deepEqual([at.offer.offers(), at.pending()], [[], 1], 'not in the edit itself');
  at.settle();
  const [first, ...more] = at.offer.offers();
  assert.deepEqual([more.length, first!.text, first!.action, at.drawn()], [0, 'The drawer is too high to see into.', 'Lower it', 1]);
  first!.run!();
  assert.equal(at.fixed[0]!.kind, 'lower-fitting');
  at.settle();
  assert.deepEqual([comfortOf(at.model.scene), at.offer.offers()], [[], []]);
});

test('nothing is offered while a drag is on, nor for a design that was opened, nor for what was there before the edit', () => {
  const { scene } = withDrawer(), at = offering(scene);
  at.drag(true);
  at.edit(now => drawerTo(now, 180)); at.edit(now => drawerTo(now, 185));
  at.settle(); at.settle();
  assert.deepEqual([at.offer.offers(), at.pending()], [[], 1], 'it waits for the drag to end');
  at.drag(false); at.settle();
  assert.equal(at.offer.offers().length, 1);
  // Opened with the drawer up there: no edit was made. Then its width changes: the drawer was there before.
  const later = offering(structuredClone(at.model.scene));
  assert.deepEqual([later.offer.offers(), later.pending()], [[], 0]);
  later.edit(now => { now.wardrobes[0]!.state.w += 5; });
  later.settle();
  assert.ok(comfortOf(later.model.scene).length > 0);
  assert.deepEqual(later.offer.offers(), []);
});

test('it is for the design as it stands and the piece that is chosen: changed, undone or left, it goes', () => {
  const { scene } = withDrawer(), at = offering(scene), before = structuredClone(scene);
  at.edit(now => drawerTo(now, 180)); at.settle();
  assert.equal(at.offer.offers().length, 1);
  const high = at.model.scene;
  at.model.scene = before;
  assert.deepEqual(at.offer.offers(), [], 'undone');
  at.model.scene = { ...high, activeWardrobe: 99 };
  assert.deepEqual(at.offer.offers(), [], 'another piece chosen');
});

test('closed once, it is not said again of that piece; what else is wrong there still is', () => {
  const doc = { createElement: () => fakeElement() } as unknown as Document, { scene } = withDrawer(), at = offering(scene), closed: string[] = [];
  const bar = createToolbarSuggestion(doc, { take: suggestion => suggestion.run?.(), closed: suggestion => closed.push(suggestion.step) });
  const show = () => { bar.render(at.offer.offers()); return !bar.element.hidden; };
  at.edit(now => drawerTo(now, 180)); at.settle();
  assert.equal(show(), true);
  (bar.element.querySelector('[data-suggestion-close]') as HTMLElement).click();
  at.edit(now => drawerTo(now, 0)); at.settle(); assert.equal(show(), false);
  at.edit(now => drawerTo(now, 190)); at.settle();
  assert.deepEqual([at.offer.offers().length, show(), closed], [1, false, ['comfort-drawer-high']], 'offered by the rule, kept shut by the bar');
});

test('a desk whose height is offered for its user already is not named a second time', () => {
  const { held: { scene }, scenes } = editing(), piece = scenes.addCabinet(false, 'regular', undefined, { preset: 'desk' })!, at = offering(scene);
  const low = (now: EditorScene) => { now.wardrobes.find(({ id }) => id === piece.id)!.state.usedBy = { key: 'child', height: 120 }; };
  at.heights(true); at.edit(low); at.settle();
  assert.deepEqual(at.offer.offers(), []);
  const alone = offering(editing(structuredClone({ ...scene, wardrobes: scene.wardrobes.map(one => ({ ...one, state: { ...one.state, usedBy: undefined } })) } as EditorScene)).held.scene);
  alone.edit(low); alone.settle();
  assert.deepEqual(alone.offer.offers().map(({ text, action }) => [text, action]), [['The desk is too high.', 'Set the desk to 53 cm']]);
});

test('what is offered is said in every language', () => {
  const heights = ['For a child 1.2 m tall:', 'Nearest for a child 90 cm tall:', 'For someone seated:', 'Nearest for someone seated:'].map(text => 'Now at 75 cm. ' + text);
  const said = ['worktop', 'desk', 'seat'].flatMap(what => [`The ${what} is too low.`, `The ${what} is too high.`, `Set the ${what} to 53 cm`]);
  const texts = [...heights, ...said, 'The drawer is too high to see into.', 'The drawers are too high to see into.', 'The rail is out of reach.', 'Even its lowest shelf is out of reach.',
    'There is no room for the knees.', 'The knee space is too narrow.', 'What is over the knees comes too low.', 'Lower it', 'Lower them', 'Hang it lower', 'Pull-down rail', 'Open a knee space', 'Make it 76 cm wide'];
  for (const [language, messages] of Object.entries({ de, es, fr, pl, pt, tr })) for (const text of texts) {
    assert.notEqual(translateMessage(text, messages as never), text, `${language}: ${text}`);
  }
});

/** As much of an element as the suggestion bar asks for. */
function fakeElement(): HTMLElement {
  const parts = new Map<string, HTMLElement>(), own = { hidden: false, dataset: {}, onclick: null, textContent: '', setAttribute() { /* not read */ }, click() { (this.onclick as (() => void) | null)?.(); },
    querySelector: (selector: string) => { if (!parts.has(selector)) parts.set(selector, fakeElement()); return parts.get(selector)!; } };
  return own as unknown as HTMLElement;
}
