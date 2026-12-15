require('./helpers/install-platform.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { roomRenderFixture } = require('./helpers/room-render-fixture.cjs');

test('each hanging garment is animated once and disappears with its own rail', t => {
    const { model, renderer, renderState } = roomRenderFixture(t, { wardrobes: 2 });
    const [first, second] = model.scene.wardrobes;
    for (const w of [first, second]) w.state.secs[0] = [{ k: 'short', h: 85 }];
    renderer.build();
    const pivots = () => renderState.garments.map(g => g.pivot);
    const kept = pivots().filter(p => renderState.wardrobeGroups[1].getObjectById(p.id));
    assert.ok(kept.length && kept.length < pivots().length);
    assert.equal(pivots().length, new Set(pivots()).size);
    first.state.secs[0] = [];
    renderer.build();
    assert.deepEqual(pivots().map(p => p.id), kept.map(p => p.id));
    second.state.secs[0] = [];
    renderer.build();
    assert.equal(renderState.garments.length, 0);
});

test('switching from an unfocused piece reuses it without leaving a hover highlight', t => {
    const { model, renderer, renderState, selectionState } = roomRenderFixture(t, { wardrobes: 2 });
    const first = renderState.wardrobeGroups[0], hover = renderState.outs[0];
    hover.visible = true;
    model.select(2);
    selectionState.focusOn = true;
    renderer.build();
    assert.equal(renderState.wardrobeGroups[0] === first, true);
    assert.equal(hover.visible, false);
});
