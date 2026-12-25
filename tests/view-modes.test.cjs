const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createViewModes } = require('../src/editor/presentation/view-modes.ts');
const { createChanges } = require('../src/editing/application/changes.ts');
const { selectionOf } = require('./helpers/selection.ts');
const { page } = require('./helpers/browser-page.ts');

/** The switch as the page has it before the editor starts. */
function switchOf() {
    const switcher = page.window.document.createElement('div');
    switcher.innerHTML = '<button data-view-mode="studio">Room</button><button data-view-mode="furniture">Furniture</button>';
    return { switcher, pressed: name => [...switcher.querySelectorAll(`[data-${name}]`)].map(button => button.getAttribute('aria-pressed')) };
}

test('a fresh editor starts in Wardrobe mode without an object selection', () => {
    const state = selectionOf();
    assert.equal(state.viewMode, 'furniture');
    assert.equal(state.focusOn, false);
    assert.equal(state.room, null);
});

test('switching spatial modes clears editing selection without moving the view or opening settings', () => {
    const changes = createChanges(), selectionState = selectionOf(undefined, { viewMode: 'studio' }, changes), calls = [], classes = new Set(['props-open']);
    const app = { dataset: {}, classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) } };
    const wizard = { hidden: true }, { switcher, pressed } = switchOf();
    const modes = createViewModes({
        dom: { document: page.window.document, $: id => ({ '#app': app, '#view-modes': switcher, '#wizard': wizard })[id] }, selectionState, changes,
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
    assert.deepEqual(pressed('view-mode'), ['false', 'true']);
    assert.equal(classes.has('props-open'), false);
    assert.equal(classes.has('props-hidden'), true);
    assert.deepEqual(calls, ['close menus', 'end tools', 'clear', 'told'], 'the view stays where the user left it; a tool (Measure) ends, so the toolbar is back');
    modes.change('furniture');
    assert.equal(calls.length, 4, 'reselecting the current mode does nothing');
    wizard.hidden = false;
    modes.change('studio');
    assert.deepEqual(calls.slice(4), ['close menus', 'end tools', 'close wizard', 'clear', 'told']);
    assert.deepEqual(pressed('view-mode'), ['true', 'false']);
});

/** The switch in an editor where `names` are chosen. */
function modesOf(state, names = []) {
    const changes = createChanges(), selectionState = selectionOf(undefined, state, changes), formats = [], shown = [], back = [], classes = new Set(), { switcher, pressed } = switchOf();
    const app = { dataset: {}, classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) } };
    let press;
    const modes = createViewModes({
        dom: { document: page.window.document, $: id => ({ '#app': app, '#view-modes': switcher, '#wizard': { hidden: true } })[id] },
        selectionState, changes, inspector: { clearFocus() { names.length = 0; } }, shell: { closeDD() {} }, planner: { closeWizard() {} },
        lifetime: { listen(_target, _type, heard) { press = heard; } }, path: () => names, backTo: count => { back.push(count); names.length = count; },
        onStudioFormatChange: format => { formats.push(format); shown.push(app.dataset.studioView); },
    });
    const steps = () => [...switcher.children].filter(step => step.dataset.viewMode || step.dataset.chosen).map(step => step.textContent);
    return { modes, app, selectionState, formats, shown, back, pressed, steps, press: selector => { press({ target: switcher.querySelector(selector) }); modes.sync(); } };
}

test('2D and 3D say only how the open layer is seen: neither changes it, nor what is chosen', () => {
    const { modes, app, selectionState, formats, shown, pressed, press } = modesOf({ focusOn: true }, ['Base cabinet 3']);
    press('[data-studio-format="2d"]');
    assert.deepEqual([selectionState.viewMode, selectionState.focusOn, app.dataset.studioView], ['furniture', true, '2d']);
    assert.deepEqual(pressed('studio-format'), ['true', 'false']);
    assert.equal(shown.at(-1), '2d', 'the page shows the plan before it opens, as it fits itself to the room it has there');
    modes.change('studio');
    assert.deepEqual([selectionState.viewMode, selectionState.studioView], ['studio', '2d'], 'the plan stays for the other layer');
    press('[data-studio-format="2d"]');
    assert.deepEqual(formats, ['2d'], 'the same view again is nothing new');
    press('[data-studio-format="3d"]');
    assert.deepEqual([selectionState.viewMode, formats], ['studio', ['2d', '3d']]);
});

test('what is chosen stands after its layer, and each step before the last goes back to it', () => {
    const names = ['Base cabinet 3', 'Door'], { modes, back, steps, press } = modesOf({ focusOn: true }, names);
    assert.deepEqual(steps(), ['Room', 'Furniture', 'Base cabinet 3', 'Door']);
    press('[data-chosen="2"]');
    assert.deepEqual(back, [], 'the last step is where a person is');
    press('[data-chosen="1"]');
    assert.deepEqual([back, steps()], [[1], ['Room', 'Furniture', 'Base cabinet 3']]);
    press('[data-view-mode="furniture"]');
    assert.deepEqual([back, steps()], [[1, 0], ['Room', 'Furniture']], 'the open layer lets go of it');
    names.push('Wall');
    modes.change('studio');
    assert.deepEqual(steps(), ['Room', 'Furniture'], 'another layer starts with nothing chosen');
});
