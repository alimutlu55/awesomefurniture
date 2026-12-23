const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createViewModes } = require('../src/editor/presentation/view-modes.ts');
const { createChanges } = require('../src/editing/application/changes.ts');
const { selectionOf } = require('./helpers/selection.ts');

test('a fresh editor starts in Wardrobe mode without an object selection', () => {
    const state = selectionOf();
    assert.equal(state.viewMode, 'furniture');
    assert.equal(state.focusOn, false);
    assert.equal(state.room, null);
});

test('switching spatial modes clears editing selection without moving the view or opening settings', () => {
    const changes = createChanges(), selectionState = selectionOf(undefined, { viewMode: 'studio' }, changes), calls = [], classes = new Set(['props-open']);
    const buttons = ['studio', 'furniture'].map(mode => ({ dataset: { viewMode: mode }, setAttribute(k, v) { this[k] = v; } }));
    const app = { dataset: {}, classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) } };
    const wizard = { hidden: true }, switcher = { querySelectorAll: () => buttons };
    const modes = createViewModes({
        dom: { $: id => ({ '#app': app, '#view-modes': switcher, '#wizard': wizard })[id] }, selectionState, changes,
        camera: { frameScene: () => calls.push('camera'), frameWardrobe: () => calls.push('camera') },
        inspector: { clearFocus() { classes.delete('props-open'); classes.add('props-hidden'); selectionState.change({ focusOn: false }); calls.push('clear'); } },
        shell: { closeDD: () => calls.push('close menus') }, planner: { closeWizard: () => calls.push('close wizard') },
        lifetime: { listen() {} }, endTools: () => calls.push('end tools'),
    });
    modes.sync();
    assert.equal(classes.has('props-hidden'), false, 'Studio refresh must not hide an open room drawer');
    selectionState.change({ room: { kind: 'wall', id: 'w1' }, pendingStudioAction: 'door', focusOn: true });
    changes.listen(() => calls.push('told'));
    modes.change('furniture');
    assert.equal(selectionState.room, null);
    assert.equal(selectionState.pendingStudioAction, null);
    assert.equal(selectionState.focusOn, false);
    assert.equal(app.dataset.viewMode, 'furniture');
    assert.deepEqual(buttons.map(b => b['aria-pressed']), ['false', 'true']);
    assert.equal(classes.has('props-open'), false);
    assert.equal(classes.has('props-hidden'), true);
    assert.deepEqual(calls, ['close menus', 'end tools', 'clear', 'told'], 'the view stays where the user left it; a tool (Measure) ends, so the toolbar is back');
    modes.change('furniture');
    assert.equal(calls.length, 4, 'reselecting the current mode does nothing');
    wizard.hidden = false;
    modes.change('studio');
    assert.deepEqual(calls.slice(4), ['close menus', 'end tools', 'close wizard', 'clear', 'told']);
    assert.deepEqual(buttons.map(b => b['aria-pressed']), ['true', 'false']);
});

test('2D belongs only to Studio and closes when switching to Furniture', () => {
    const changes = createChanges(), selectionState = selectionOf(undefined, {}, changes), formats = [], shown = [], classes = new Set();
    const app = { dataset: {}, classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) } };
    const modes = createViewModes({
        dom: { $: id => ({ '#app': app, '#view-modes': { querySelectorAll: () => [] }, '#wizard': { hidden: true } })[id] },
        selectionState, changes, camera: { frameScene() {} }, inspector: { clearFocus() {} },
        shell: { closeDD() {} }, planner: { closeWizard() {} }, lifetime: { listen() {} },
        onStudioFormatChange: format => { formats.push(format); shown.push(app.dataset.studioView); },
    });
    modes.change('studio');
    modes.setStudioFormat('2d');
    assert.equal(app.dataset.studioView, '2d');
    assert.equal(shown.at(-1), '2d', 'the page shows the plan before it opens, as it fits itself to the room it has there');
    modes.change('furniture');
    assert.equal(selectionState.studioView, '3d');
    assert.equal(app.dataset.studioView, '3d');
    assert.equal(formats.at(-1), '3d', 'tells the planner to close instead of merely reframing the camera');
    const count = formats.length;
    modes.setStudioFormat('2d');
    assert.equal(formats.length, count, 'cannot activate hidden Studio tools from Furniture mode');
    assert.equal(selectionState.studioView, '3d');
    modes.change('studio');
    assert.equal(selectionState.studioView, '3d', 'Studio returns in 3D until 2D is selected');
    modes.setStudioFormat('2d');
    selectionState.change({ viewMode: 'furniture' });
    modes.sync();
    assert.equal(app.dataset.studioView, '3d', 'other furniture-selection flows also clear the 2D format');
});
