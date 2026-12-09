import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isLeafOpen, isPulloutOpen, leafAction, leafToolState, openAction, type OpenRenderState } from '../../src/presentation/editor/front-actions';
import { createFrontCommands } from '../../src/application/commands/front-commands';
import { createEditorState } from '../../src/application/projects/editor-state';

// Open doors (P1-12): shows the chosen piece open, doors and drawers, and closes it again. Not saved beyond the doors'
// own open state, not an undo step.
test('Open doors shows the piece open, drawers included, and closes it again', () => {
  const state = { ...createEditorState(), doors: 'hinged' as const, open: false };
  const model = { scene: { wardrobes: [{ id: 1, state }], activeWardrobe: 1 }, activeCabinet: () => ({ state }) } as never;
  const renderState: { showOpen: object | null } = { showOpen: null };
  assert.equal(openAction('fronts', { model, renderState }), false, 'only its own key');
  assert.ok(openAction('open-doors', { model, renderState }));
  assert.equal(state.open, true); assert.equal(renderState.showOpen, state, 'drawers out with the doors');
  assert.ok(openAction('open-doors', { model, renderState }));
  assert.equal(state.open, false); assert.equal(renderState.showOpen, null);
  // Doors opened from the Doors panel (to work inside) are shown fully open by Open doors, not closed by it.
  state.open = true;
  openAction('open-doors', { model, renderState });
  assert.equal(state.open, true); assert.equal(renderState.showOpen, state);
});

test('a selected drawer opens and closes individually via More, and interacts cleanly with Open all', () => {
  const d0 = { k: 'drawer', h: 22 }, d1 = { k: 'drawer', h: 22 }, shelf = { k: 'shelf', h: 30 };
  const state = { ...createEditorState(), doors: 'none' as const, open: false, sel: 0, item: 0, secs: [[d0, d1, shelf], [], [], [], [], []] as never };
  const model = { scene: { wardrobes: [{ id: 1, state }], activeWardrobe: 1 }, activeCabinet: () => ({ state }) } as never;
  const renderState: OpenRenderState = { showOpen: null, openItems: new WeakSet(), closedItems: new WeakSet() };
  const tool = leafToolState({ selectionState: { leaf: null } as never, model, widths: () => [80], renderState });

  // Drawer selected: offered directly in the toolbar, labelled 'Open'.
  assert.equal(tool.offered('open-drawer'), true);
  assert.equal(tool.label('open-drawer'), 'Open');
  assert.equal(tool.label('open-doors'), 'Open drawers');
  assert.equal(isPulloutOpen(state, d0, renderState), false);
  assert.equal(isPulloutOpen(state, d1, renderState), false);

  // Open just d0.
  assert.ok(openAction('open-drawer', { model, renderState }));
  assert.equal(isPulloutOpen(state, d0, renderState), true);
  assert.equal(isPulloutOpen(state, d1, renderState), false);
  assert.equal(tool.label('open-drawer'), 'Close');

  // Close d0 again.
  assert.ok(openAction('open-drawer', { model, renderState }));
  assert.equal(isPulloutOpen(state, d0, renderState), false);
  assert.equal(tool.label('open-drawer'), 'Open');

  // Open all drawers via piece More.
  assert.ok(openAction('open-doors', { model, renderState }));
  assert.equal(isPulloutOpen(state, d0, renderState), true);
  assert.equal(isPulloutOpen(state, d1, renderState), true);
  assert.equal(tool.label('open-doors'), 'Close drawers');
  assert.equal(tool.label('open-drawer'), 'Close');

  // Close just d0 while all others stay open.
  assert.ok(openAction('open-drawer', { model, renderState }));
  assert.equal(isPulloutOpen(state, d0, renderState), false);
  assert.equal(isPulloutOpen(state, d1, renderState), true);
  assert.equal(tool.label('open-drawer'), 'Open');
  assert.equal(tool.offered('drawer-material'), true);

  // Close all clears per-item overrides too.
  assert.ok(openAction('open-doors', { model, renderState }));
  assert.equal(isPulloutOpen(state, d0, renderState), false);
  assert.equal(isPulloutOpen(state, d1, renderState), false);

  // Non-pullout selected (shelf): open-drawer and drawer-material are hidden and do nothing.
  state.item = 2;
  assert.equal(tool.offered('open-drawer'), false);
  assert.equal(tool.offered('drawer-material'), false);
  assert.equal(openAction('open-drawer', { model, renderState }), false);
});

test('opening a drawer behind hinged doors opens the doors and never sticks through closed doors', () => {
  const d0 = { k: 'drawer', h: 22 };
  const state = { ...createEditorState(), doors: 'hinged' as const, open: false, sel: 0, item: 0, secs: [[d0], [], [], [], [], []] as never };
  const model = { scene: { wardrobes: [{ id: 1, state }], activeWardrobe: 1 }, activeCabinet: () => ({ state }) } as never;
  const renderState: OpenRenderState = { showOpen: null, openItems: new WeakSet(), closedItems: new WeakSet() };
  const tool = leafToolState({ selectionState: { leaf: null } as never, model, widths: () => [80], renderState });

  assert.equal(tool.label('open-doors'), 'Open all');
  assert.ok(openAction('open-drawer', { model, renderState }));
  assert.equal(state.open, true, 'doors open so the drawer does not slide through them');
  assert.equal(isPulloutOpen(state, d0, renderState), true);
  // If the doors are closed again, the drawer stays tucked behind them.
  state.open = false;
  renderState.openItems?.delete(d0);
  assert.equal(isPulloutOpen(state, d0, renderState), false);
});

test('per-leaf contextual actions: Open/Close, Style, Handle and Material act only on the selected door leaf', () => {
  const d0 = { k: 'drawer', h: 22 };
  const state = { ...createEditorState(), w: 120, h: 240, d: 60, n: 1, doors: 'hinged' as const, open: false, secs: [[d0], [], [], [], [], []] as never };
  const commands = createFrontCommands({ getDesign: () => state, widths: () => [116.4], run: fn => fn() });
  const selectionState = { focusOn: true, deep: true, leaf: { wardrobe: 1, bay: 0, key: '0.0.0' } } as never;
  const model = { scene: { wardrobes: [{ id: 1, state }], activeWardrobe: 1 }, activeCabinet: () => ({ state }) } as never;
  const renderState: OpenRenderState = { showOpen: null, openItems: new WeakSet(), closedItems: new WeakSet(), openLeaves: new WeakMap() };
  const tool = leafToolState({ selectionState, model, widths: () => [116.4], renderState });

  assert.equal(tool.label('leaf-open'), 'Open');
  assert.ok(leafAction('leaf-open', { selectionState, model, commands, openControls: () => {}, $: () => null, renderState }));
  assert.equal(isLeafOpen(state, '0.0.0', renderState), true, 'selected leaf opens');
  assert.equal(isLeafOpen(state, '0.0.1', renderState), false, 'neighbouring leaf stays closed');
  assert.equal(tool.label('leaf-open'), 'Close');

  // Closing the leaf also retracts any open drawer behind it.
  renderState.openItems!.add(d0);
  assert.ok(leafAction('leaf-open', { selectionState, model, commands, openControls: () => {}, $: () => null, renderState }));
  assert.equal(isLeafOpen(state, '0.0.0', renderState), false);
  assert.equal(isPulloutOpen(state, d0, renderState), false, 'closing the leaf retracts the drawer behind it');

  // Per-leaf style, handle, and material write only to that leaf key.
  assert.ok(commands.setLeafStyle('0.0.0', 'shaker'));
  assert.ok(commands.setLeafHandle('0.0.0', { kind: 'knob', finish: 'matte_black' }));
  assert.ok(commands.setLeafDecor('0.0.0', 'glass_clear'));
  assert.equal(state.fronts?.leaves?.['0.0.0']?.style, 'shaker');
  assert.equal(state.fronts?.leaves?.['0.0.0']?.handle?.kind, 'knob');
  assert.equal(state.fronts?.leaves?.['0.0.0']?.decor, 'glass_clear');
  assert.equal(state.fronts?.leaves?.['0.0.1'], undefined, 'other leaf is untouched');
});
