import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trapDialogFocus } from '../../src/pictures/presentation/generate-image-dialog';

/** A dialog inside a shadow root, as the editor mounts it: the page's `document.activeElement` is the shadow host,
 * and only the root knows which button has focus. */
function shadowDialog() {
  const focused: string[] = [];
  const button = (name: string) => ({ name, offsetParent: {}, focus() { root.activeElement = this; focused.push(name); } });
  const first = button('close'), middle = button('style'), last = button('generate');
  const root: { activeElement: unknown } = { activeElement: null };
  const dialog = {
    querySelectorAll: () => [first, middle, last],
    getRootNode: () => root,
    contains: (node: unknown) => node === dialog || [first, middle, last].includes(node as typeof first),
  };
  const host = { name: 'host' };
  (globalThis as { document?: unknown }).document = { activeElement: host };
  return { dialog: dialog as unknown as HTMLElement, root, first, middle, last, focused };
}

const key = (shiftKey = false) => {
  const event = { key: 'Tab', shiftKey, prevented: false, preventDefault() { event.prevented = true; } };
  return event;
};

test('Tab on the last control of a dialog in a shadow root goes back to the first', () => {
  const { dialog, root, last, focused } = shadowDialog();
  root.activeElement = last;
  const event = key();
  trapDialogFocus(dialog, event as unknown as KeyboardEvent);
  assert.deepEqual(focused, ['close']);
  assert.equal(event.prevented, true);
});

test('Shift+Tab on the first control of a dialog in a shadow root goes to the last', () => {
  const { dialog, root, first, focused } = shadowDialog();
  root.activeElement = first;
  const event = key(true);
  trapDialogFocus(dialog, event as unknown as KeyboardEvent);
  assert.deepEqual(focused, ['generate']);
  assert.equal(event.prevented, true);
});

test('Tab on a control in the middle is left to the browser', () => {
  const { dialog, root, middle, focused } = shadowDialog();
  root.activeElement = middle;
  const event = key();
  trapDialogFocus(dialog, event as unknown as KeyboardEvent);
  assert.deepEqual(focused, []);
  assert.equal(event.prevented, false);
});

test('Shift+Tab from the dialog box itself, where it puts focus on opening, goes to its last control', () => {
  const { dialog, root, focused } = shadowDialog();
  root.activeElement = dialog;
  const event = key(true);
  trapDialogFocus(dialog, event as unknown as KeyboardEvent);
  assert.deepEqual(focused, ['generate']);
  assert.equal(event.prevented, true);
});

test('Focus outside the dialog is brought back to its first control', () => {
  const { dialog, root, focused } = shadowDialog();
  root.activeElement = { name: 'toolbar button behind the dialog' };
  const event = key();
  trapDialogFocus(dialog, event as unknown as KeyboardEvent);
  assert.deepEqual(focused, ['close']);
  assert.equal(event.prevented, true);
});
