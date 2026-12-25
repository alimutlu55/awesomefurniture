// Plan my wardrobe, from the question a new design opens with: its steps have the whole view, and the left bar makes way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openFound, page } from '../helpers/mounted-editor';

test('the steps have the whole view; the left bar makes way for them and is back when they are closed', { timeout: 120_000 }, async t => {
  const open = await openFound(t, '/editor/?welcome=1', () => {});
  const root = open.root.shadowRoot!, app = open.control('app'), panels = open.control('left-panel');
  const steps = () => root.querySelector<HTMLElement>('.wp-planner'), title = () => steps()?.querySelector('h1')?.textContent;
  const welcome = root.querySelector('.xp-welcome')!;

  /** Whether the bar stands, and whether a panel is open in it. */
  const bar = () => ['data-left-bar', 'data-left-panel'].map(name => app.hasAttribute(name));

  assert.deepEqual(bar(), [true, true]);
  await page.press(/^Plan my wardrobe/);
  assert.equal(title(), 'Where will it go?');
  assert.ok(steps()!.parentElement === app, 'as wide as the editor: a panel of the left bar would cut them off');
  assert.deepEqual(bar(), [false, false], 'and nothing of the bar stands behind them');
  await page.press('Next');
  assert.equal(title(), 'What goes inside?');
  await page.press('Back');
  assert.equal(title(), 'Where will it go?');
  await page.press('Close');
  assert.ok(!steps() && welcome.parentElement === panels, 'closed, it is one of the panels again');
  assert.deepEqual(bar(), [true, true], 'and the bar is back, Add furniture open');
  assert.deepEqual(open.errors, []);
});
