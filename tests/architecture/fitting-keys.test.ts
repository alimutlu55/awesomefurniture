import assert from 'node:assert/strict';
import test from 'node:test';
import { bindEscapeKey } from '../../src/editor/presentation/bindings/keyboard.js';
import { MODS } from '../../src/furniture/domain/wardrobe/catalog.js';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';

/** The kinds the fitting letters add when `key` is pressed in a view. */
function pressed(viewMode: string, key: string): string[] {
  const added: string[] = [];
  let press: ((event: unknown) => void) | undefined;
  const state = { n: 1, secs: [[]] };
  bindEscapeKey({
    dom: { $: () => null, window: {}, selector: (text: string) => text },
    selectionState: { viewMode, studioView: '2d', focusOn: false, room: null, leaf: null, board: null },
    interactionState: {}, model: { activeCabinet: () => ({ state, chosen: nothingChosen() }), scene: { wardrobes: [], activeWardrobe: 1 } },
    commands: { addMod: (kind: string) => added.push(kind) },
    lifetime: { listen: (_target: unknown, _type: string, run: (event: unknown) => void) => { press = run; } },
  } as unknown as Parameters<typeof bindEscapeKey>[0]);
  press!({ key, target: { tagName: 'DIV' }, preventDefault() {} });
  return added;
}

test('a fitting letter adds to the furniture in view, and in Room only the plan answers', () => {
  const letters = Object.entries(MODS as Record<string, { k: string }>).filter(([, kind]) => kind.k?.length === 1);
  assert.ok(letters.some(([, kind]) => kind.k.toLowerCase() === 'w'), 'W is a fitting letter as well as the plan\'s wall tool');
  for (const [, { k }] of letters) {
    assert.equal(pressed('furniture', k).length, 1, `${k} adds in Furniture`);
    assert.deepEqual(pressed('studio', k), [], `${k} adds nothing in Room`);
  }
});
