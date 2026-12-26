import { openPage, page } from '../helpers/mounted-editor';
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import type { SessionPlatform } from '../../src/app/session-bootstrap';
import { startupFailureProperties } from '../../src/app/startup-failure';
import { LINK_EXAMPLE_PATH } from '../../src/assistants/app/agent-design';
import { WebGLContextError } from '../../src/view-3d/presentation/webgl-context';

const { showStartupFailure } = await import('../../src/app/startup-failure-page');
const NO_3D = new WebGLContextError('disabled', 2);

/** The page at `address`, on which the editor failed with `error`: what stands there then. */
function failed(t: TestContext, address: string, error: unknown, platform: Partial<SessionPlatform> | null = null) {
  const { catalog, root, errors } = openPage(t, address), { hash, search } = page.window.location;
  const { reason } = startupFailureProperties(error, { userAgent: '', webdriver: false });
  let reloads = 0;
  showStartupFailure(root, { error, reason, page: catalog, platform: platform as SessionPlatform | null }, { hash, search, reload: () => { reloads++; } });
  const texts = (selector: string) => [...root.shadowRoot!.querySelectorAll(selector)].map(el => el.textContent);
  return { errors, title: texts('h1'), lines: texts('p'), ways: texts('nav>*'), alert: texts('[role=alert]'), root: root.shadowRoot!, reloads: () => reloads };
}

test('a browser without 3D says what to do, and a design link in it is still checked', t => {
  const plain = failed(t, '/editor/', NO_3D);
  assert.deepEqual([plain.title, plain.alert, plain.ways, plain.lines.length], [['This browser cannot show the 3D editor'], plain.title, ['Try again'], 3]);
  assert.match(failed(t, '/editor/' + LINK_EXAMPLE_PATH.slice(1), NO_3D).lines[3]!, /^This design link builds: \d+ wardrobe/);
  assert.match(plain.lines[0]!, /Enable graphics acceleration/);
  assert.equal(failed(t, '/editor/#spec=' + encodeURIComponent('{"specVersion":1,"wardrobes":"two"}'), NO_3D).lines[3]!.startsWith('This design link cannot be built: wardrobes: '), true, 'its problem is named');
  assert.equal(failed(t, '/editor/#spec=nothing', NO_3D).lines[3], 'This design link cannot be built: it is not a design spec.');
});

test('what else went wrong is said in its own words, and one design that cannot be opened leaves the way to the others', t => {
  const other = failed(t, '/editor/', new Error('This page has no studio entry.'));
  assert.deepEqual([other.title, other.lines, other.alert, other.ways], [['The editor could not start'], ['This page has no studio entry.'], other.lines, ['Try again']]);
  assert.equal(other.errors.length, 1, 'and it is reported');
  other.root.querySelector('button')!.click();
  assert.equal(other.reloads(), 1);
  const design = failed(t, '/editor/?session=abc', new Error(''));
  assert.deepEqual([design.title, design.lines, design.ways], [['This design could not be opened'], ['Could not start the editor.'], ['Open your designs', 'Try again']]);
  assert.deepEqual(failed(t, '/editor/?session=abc', NO_3D).ways, ['Try again'], 'no other design would open without 3D');
});

test('a first visit without 3D still chooses among the ready-made rooms; not with a design in the address', t => {
  const rooms = (address: string) => failed(t, address, NO_3D, { deferCreation: true }).root.querySelector('.fv-gallery') !== null;
  assert.deepEqual(['/editor/', '/editor/?starter=room', '/editor/?starter=oak', '/editor/?project=1', '/editor/#spec=1'].map(rooms), [true, true, false, false, false]);
});
