const { test } = require('node:test');
const assert = require('node:assert/strict');
const { roomRenderFixture } = require('./helpers/room-render-fixture.cjs');
const { setLengthUnit } = require('../src/kit/presentation/length-unit-state.ts');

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
    selectionState.change({ focusOn: true });
    renderer.build();
    assert.equal(renderState.wardrobeGroups[0] === first, true);
    assert.equal(hover.visible, false);
});

test('a piece that could not be drawn does not stop the others', t => {
    const { model, renderer, renderState } = roomRenderFixture(t, { wardrobes: 2 }), [first, second] = model.scene.wardrobes, height = second.state.h + 1;
    let fails = true;
    renderState.renderCabinet = null;
    // Its height can be read by everyone but, once, by the drawing itself.
    Object.defineProperty(second.state, 'h', { enumerable: true, get() {
        if (fails && renderState.renderCabinet === second) { fails = false; throw new Error('cannot be drawn'); }
        return height;
    } });
    assert.throws(() => renderer.build(), /cannot be drawn/);
    first.x += 10;
    renderer.build();
    assert.equal(renderState.wardrobeGroups[0].position.x, first.x);
});

test('the clothes on a rail are drawn again when their owner hangs them closer together', t => {
    const { model, renderer, renderState } = roomRenderFixture(t, { wardrobes: 1 }), { state } = model.scene.wardrobes[0];
    state.n = 4; state.secs[0] = [{ k: 'short', h: 100 }];
    const hung = density => {
        state.profile = { ...state.profile, density };
        renderer.build();
        return renderState.garments.length;
    };
    const comfort = hung('comfort');
    assert.ok(hung('compact') > comfort);
    assert.ok(hung('spacious') < comfort);
});

test('a door by a wall is drawn stopped square, and opens all the way again once its piece is moved away', t => {
    const { model, renderer, renderState } = roomRenderFixture(t, { wardrobes: 2 });
    const [first] = model.scene.wardrobes, degrees = () => renderState.wardrobeGroups.map(g => renderState.pivots.filter(p => g.getObjectById(p.id) && p.userData.leaf)
        .map(p => Math.round(p.userData.frontMotion.motion.angle * 180 / Math.PI)));
    first.state.doors = 'hinged'; first.state.secs[0] = [];
    renderer.build();
    const [away, other] = degrees(), beside = renderState.wardrobeGroups[1];
    assert.ok(away.length && away.every(angle => angle === 110), String(away));
    // The room is 400 cm wide, its left wall at -200: the piece's left end 5 cm from it.
    first.x = -200 + 5 + first.state.w / 2;
    renderer.build();
    assert.equal(degrees()[0][0], 90, 'by the wall the left door stops square');
    assert.deepEqual(degrees()[0].slice(1), away.slice(1), 'the others open as they did');
    assert.deepEqual(degrees()[1], other);
    assert.equal(renderState.wardrobeGroups[1] === beside, true, 'a piece whose doors the room leaves alone is not drawn again');
    first.x += 40;
    renderer.build();
    assert.deepEqual(degrees()[0], away);
});

test('the reach line follows the reach the project sets, and is not drawn without one', t => {
    const { model, renderer, renderState, selectionState } = roomRenderFixture(t, { wardrobes: 1 });
    const line = () => renderState.labs.filter(l => l.reachFrom).map(l => l.el.innerHTML || l.el.textContent);
    selectionState.change({ focusOn: true });
    renderer.build();
    assert.deepEqual(line(), []);
    model.scene.maxReach = 190;
    renderer.build();
    assert.match(line().join(), /Max reach 190/);
    delete model.scene.maxReach;
    renderer.build();
    assert.deepEqual(line(), []);
});

test('the reach line stays at its height while the piece is hung higher', t => {
    const { model, renderer, renderState, selectionState } = roomRenderFixture(t, { wardrobes: 1 });
    const [piece] = model.scene.wardrobes, height = () => renderState.labs.filter(l => l.reachFrom).map(l => piece.y + l.reachFrom.y);
    selectionState.change({ focusOn: true }); model.scene.maxReach = 190;
    renderer.build();
    assert.deepEqual(height(), [190]);
    piece.y = 40;
    renderer.build();
    assert.deepEqual(height(), [190]);
});

test('the shadow of a piece lies on the floor, fainter the higher the piece hangs, whatever else is drawn again', t => {
    const { model, renderer, renderState } = roomRenderFixture(t, { wardrobes: 2 }), [piece, other] = model.scene.wardrobes;
    const shadow = () => {
        const group = renderState.wardrobeGroups[0], part = group.children.find(o => o.userData.floorShadow);
        return { floor: Math.round((group.position.y + part.position.y) * 100) / 100, opacity: part.material.opacity };
    };
    const standing = shadow();
    const hung = [40, 80].map((y, i) => {
        piece.y = y;
        // The second time its neighbour is drawn again too.
        if (i) other.state.h -= 10;
        renderer.build();
        return shadow();
    });
    assert.deepEqual([standing, ...hung].map(s => s.floor), [.12, .12, .12]);
    assert.ok(standing.opacity > hung[0].opacity && hung[0].opacity > hung[1].opacity);
    piece.y = 0;
    renderer.build();
    assert.deepEqual(shadow(), standing);
});

test('the sizes on a piece are written in the unit that is set now', t => {
    t.after(() => setLengthUnit('cm'));
    const { renderer, renderState, selectionState } = roomRenderFixture(t, { wardrobes: 1 });
    const width = () => renderState.labs.map(l => l.el.innerHTML || l.el.textContent).find(text => /^W /.test(text));
    selectionState.change({ focusOn: true });
    renderer.build();
    assert.match(width(), /^W 156.4 cm$/);
    setLengthUnit('mm');
    renderer.build();
    assert.match(width(), /^W 1564 mm$/);
});

test('a board that is moved shows it on the chosen piece, also after only its neighbour was drawn again', t => {
    const { model, renderer, renderState, selectionState, inspector } = roomRenderFixture(t, { wardrobes: 2 }), [piece, other] = model.scene.wardrobes;
    inspector.editableDividerClearance = () => {};
    piece.state.dividers = [{ i: 0, orientation: 'vertical', x: 80, y0: 0, y1: 100 }];
    selectionState.change({ inside: { bay: 0, divider: 0 } }); selectionState.change({ focusOn: true });
    renderer.build();
    const board = renderState.dividerVisuals[0];
    assert.ok(board);
    other.state.h -= 10;
    renderer.build();
    assert.equal(renderState.dividerVisuals[0] === board, true);
});

test('a rounded corner made wider is drawn so on an empty wardrobe', t => {
    const { model, renderer, renderState } = roomRenderFixture(t, { wardrobes: 1 });
    const { state } = model.scene.wardrobes[0];
    state.secs = state.secs.map(() => []);
    state.corners = { topLeft: true, r: 20 };
    renderer.build();
    const drawn = renderState.wardrobeGroups[0];
    state.corners = { topLeft: true, r: 30 };
    renderer.build();
    assert.notEqual(renderState.wardrobeGroups[0], drawn);
});
