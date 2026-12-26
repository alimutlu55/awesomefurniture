const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { roomRenderFixture } = require('./helpers/room-render-fixture.cjs');
const { ceilingClearance } = require('../src/layout/domain/studio/studio-clearance.ts');
const { resolveShape, regularShape } = require('../src/furniture/domain/wardrobe/shape/wardrobe-shape.ts');
const { surfaceProfile, withSurfaceProfile } = require('../src/room/domain/surface-profile.ts');
const { wallLine } = require('../src/design/domain/studio/studio.ts');
const { createCabinetGeometry } = require('../src/layout/domain/geometry/cabinet-geometry.js');
const { studioObstacles } = require('../src/layout/domain/pieces/room-things.ts');

function fits(f) {
    const collision = createCabinetGeometry(PLATFORM_STUDIO, () => f.model.scene.wardrobes, () => studioObstacles(PLATFORM_STUDIO, f.model.scene.studio));
    for (const c of f.model.scene.wardrobes) {
        assert.equal(collision.cabinetCollides(c), false, 'wardrobes remain outside every wall and each other');
        assert.equal(ceilingClearance(f.model.scene.studio, { ...c, w: c.state.w, d: c.state.d })(resolveShape(PLATFORM_STUDIO, c.state)), false,
            'the full physical top remains below the ceiling');
    }
}
const state = f => f.model.activeCabinet().state;
const roomHandles = f => f.nodes.labels.children.filter(el => el.classList.contains('room-handle'));
const wardrobeHandles = f => f.nodes.labels.children.filter(el => el.classList.contains('shape-handle') && !el.classList.contains('room-handle'));

for (const [width, pointerType] of [[1280, 'mouse'], [375, 'touch']]) {
    test(`${pointerType}: shaping a ceiling corner reshapes the wardrobe live and commits once`, t => {
        const f = roomRenderFixture(t, { width }), drag = f.shaping();
        assert.equal(drag.move(1, { y: 185 }), true);
        assert.equal(f.checkpoints.length, 0, 'a held gesture is still a preview');
        assert.equal(drag.move(1, { x: 201, y: 145 }), true);
        const point = f.model.scene.studio.ceilings[0].profile[1];
        assert.equal(point.t, 201); assert.equal(point.y, 145, 'the second movement reaches the requested ceiling height');
        assert.equal(f.model.activeCabinet().state.shape.template, 'room');
        drag.end();
        assert.equal(f.checkpoints.length, 1);
        fits(f);
    });

    test(`${pointerType}: a ceiling can lower into the old wardrobe height, reverse, and undo/redo both together`, t => {
        const f = roomRenderFixture(t, { width }), before = f.model.snapshot(), drag = f.shaping();
        const original = structuredClone(state(f).shape);
        for (const y of [20, 40, 70]) {
            assert.equal(drag.move(1, { y: 205 - y }), true);
            assert.equal(f.model.scene.studio.ceilings[0].profile[1].y, 205 - y); fits(f);
        }
        assert.notDeepEqual(state(f).shape, original, 'ceiling reshapes the wardrobe rather than being blocked by its old shape');
        assert.equal(drag.move(1, { y: 235 }), true);
        assert.equal(f.model.scene.studio.ceilings[0].profile[1].y, 235); fits(f);
        drag.end();
        const after = f.model.snapshot();
        assert.deepEqual(f.checkpoints, [before]);
        assert.equal(f.history.undo(), true); f.renderer.build(); assert.equal(f.model.snapshot(), before);
        assert.equal(f.history.redo(), true); f.renderer.build(); assert.equal(f.model.snapshot(), after); fits(f);
    });

    test(`${pointerType}: cancellation restores room, wardrobes and fittings without a history entry`, t => {
        const f = roomRenderFixture(t, { width, wardrobes: 2 });
        state(f).secs[0] = [{ k: 'drawer', h: 22 }, { k: 'folded', h: 28 }, { k: 'short', h: 106 }];
        const before = f.model.snapshot(), items = structuredClone(state(f).secs), drag = f.shaping();
        assert.equal(drag.move(1, { y: 115 }), true);
        assert.notEqual(f.model.snapshot(), before);
        assert.deepEqual(state(f).secs, items, 'live previews never destroy fittings');
        drag.cancel();
        assert.equal(f.model.snapshot(), before); assert.equal(f.history.undoCount, 0);
        assert.equal(drag.session.active(), false); fits(f);
    });

    test(`${pointerType}: lifting the ceiling surface reshapes multiple wardrobes throughout the gesture`, t => {
        const f = roomRenderFixture(t, { width, wardrobes: 2 }), before = f.model.snapshot();
        const tops = f.model.scene.wardrobes.map(c => structuredClone(c.state.shape));
        assert.equal(f.editor.grab(f.event(pointerType), { point: { x: 0, y: 150, z: 100 },
            object: { userData: { studioCeiling: 'k1' } } }, f.nodes.c), true);
        for (const y of [10, 30, 50]) {
            f.editor.move(f.event(pointerType, 0, y));
            assert.equal(f.editor.dragging(), true); assert.equal(f.nodes.c.hasPointerCapture(1), true);
            f.model.scene.wardrobes.forEach((c, i) => {
                assert.equal(c.state.shape.template, 'room');
                assert.ok(c.state.h < Math.max(...tops[i].top.map(p => p.y)), 'each wardrobe follows the lower ceiling');
            });
            fits(f);
        }
        f.editor.end(); assert.deepEqual(f.checkpoints, [before]);
    });

    test(`${pointerType}: the ceiling depth grip can uncover and cover a wardrobe without losing capture`, t => {
        const f = roomRenderFixture(t, { width });
        f.model.activeCabinet().z = 110; f.commands.followCeilings(); f.renderer.build();
        const button = roomHandles(f).find(el => el.getAttribute('aria-label').startsWith('How far'));
        button.onpointerdown(f.event(pointerType));
        button.onpointermove(f.event(pointerType, -40, -30));
        assert.equal(f.model.scene.studio.ceilings[0].depth, 60);
        assert.equal(state(f).shape, undefined, 'outside the ceiling, the wardrobe becomes regular');
        assert.equal(button.hasPointerCapture(1), true);
        button.onpointermove(f.event(pointerType, 0, 0));
        assert.equal(f.model.scene.studio.ceilings[0].depth, 160);
        assert.equal(state(f).shape.template, 'room'); fits(f);
        button.onpointerup(); assert.equal(f.history.undoCount, 0, 'returning to the original room adds no undo step');
    });

    test(`${pointerType}: a moving wall carries its fitted wardrobes across repeated renderer rebuilds`, t => {
        const f = roomRenderFixture(t, { width, wardrobes: 2 }), before = f.model.snapshot();
        f.editor.select({ kind: 'wall', id: 'w1' }); f.renderer.build();
        const buttons = roomHandles(f), z = f.model.scene.wardrobes.map(c => c.z);
        assert.equal(f.commands.standingAgainst('w1').list.length, 2);
        assert.equal(f.editor.grab(f.event(pointerType), { point: { x: 0, y: 150, z: 0 },
            object: { userData: { studioWall: 'w1' } } }, f.nodes.c), true);
        for (const delta of [10, 20, -10]) {
            f.editor.move(f.event(pointerType, delta * .4, delta * .3));
            f.model.scene.wardrobes.forEach((c, i) => assert.equal(c.z, z[i] + delta));
            assert.ok(buttons.every(el => el.isConnected)); assert.equal(f.editor.dragging(), true); fits(f);
        }
        f.editor.end(); assert.deepEqual(f.checkpoints, [before]);
        f.history.undo(); f.renderer.build(); assert.equal(f.model.snapshot(), before);
    });

    test(`${pointerType}: a wall corner remains captured when moving it changes the ceiling over a wardrobe`, async t => {
        const f = roomRenderFixture(t, { width }); f.editor.select({ kind: 'wall', id: 'w1' }); f.renderer.build();
        const button = roomHandles(f)[0], before = structuredClone(state(f).shape);
        button.onpointerdown(f.event(pointerType));
        button.onpointermove(f.event(pointerType, -20, -20));
        assert.equal(button.hasPointerCapture(1), true); await Promise.resolve();
        assert.equal(f.editor.dragging(), true);
        button.onpointermove(f.event(pointerType, -40, -40));
        assert.notDeepEqual(state(f).shape, before, 'moving the supporting wall changes the fitted profile');
        assert.equal(f.model.scene.studio.corners[0].x, -246);
        assert.equal(f.model.scene.studio.corners[0].z, -46);
        button.onpointerup(); assert.equal(f.history.undoCount, 1); fits(f);
    });
}

test('a sloped roof refits the wardrobe at every step of a drag', t => {
    const f = roomRenderFixture(t, { run: 'across' }), drag = f.shaping();
    for (const y of [10, 20, 30]) {
        assert.equal(drag.move(0, { y: 100 - y }), true);
        assert.equal(f.model.scene.studio.ceilings[0].profile[0].y, 100 - y);
        assert.ok(Math.abs(state(f).h - (100 - y)) <= .11, 'auto fitting rounds to a tenth of a centimetre');
        fits(f);
    }
    drag.end(); assert.equal(f.history.undoCount, 1);
});

test('typed shape sizes reshape wardrobes, one undo step each', t => {
    const f = roomRenderFixture(t), ref = { kind: 'ceiling', id: 'k1' };
    const at = (y, x) => r => { const p = surfaceProfile(r, ref); return withSurfaceProfile(r, ref, p.points.map((q, k) => k === 1 ? { x: x ?? q.x, y } : q)); };
    assert.equal(f.commands.editStudio(at(195)), true); f.commands.followCeilings(true); f.renderer.build();
    assert.equal(f.model.scene.studio.ceilings[0].profile[1].y, 195);
    assert.equal(f.commands.editStudio(at(165, 200)), true); f.commands.followCeilings(true); f.renderer.build();
    assert.equal(f.model.scene.studio.ceilings[0].profile[1].y, 165);
    assert.equal(f.history.undoCount, 2); fits(f);
});

test('room handle ownership preserves last-wardrobe cleanup and works in an empty room', t => {
    const f = roomRenderFixture(t); f.selectionState.change({ shapeEditing: true }); f.renderer.build();
    const depth = () => roomHandles(f).find(el => el.getAttribute('aria-label').startsWith('How far'));
    const old = wardrobeHandles(f), ceilingButton = depth();
    assert.ok(old.length > 0);
    f.commands.removeCabinet(); f.changes.tell();
    assert.equal(f.selectionState.shapeEditing, false);
    assert.ok(old.every(el => !el.isConnected), 'orphaned wardrobe points and split markers disappear');
    assert.equal(depth(), ceilingButton); assert.ok(ceilingButton.isConnected);
    ceilingButton.onpointerdown(f.event()); ceilingButton.onpointermove(f.event('mouse', 0, -50)); ceilingButton.onpointerup();
    assert.equal(f.model.scene.studio.ceilings[0].depth, 100);
    f.editor.act('remove'); assert.equal(roomHandles(f).length, 0, 'removing the ceiling prunes its own handles');
});

test('leaving wardrobe shape mode removes only its handles; deselecting the room removes room handles', t => {
    const f = roomRenderFixture(t); f.selectionState.change({ shapeEditing: true }); f.renderer.build();
    const depth = () => roomHandles(f).find(el => el.getAttribute('aria-label').startsWith('How far'));
    const old = wardrobeHandles(f), ceilingButton = depth();
    f.selectionState.change({ shapeEditing: false }); f.renderer.build();
    assert.ok(old.length > 0 && old.every(el => !el.isConnected)); assert.equal(depth(), ceilingButton);
    f.editor.select(null); f.renderer.build(); assert.equal(roomHandles(f).length, 0);
});

test('free front reshaping still works after roof editing while rear contact and collision limits remain enforced', t => {
    const f = roomRenderFixture(t, { run: 'across' }), roof = f.shaping();
    roof.move(0, { y: 90 }); roof.end();
    f.editor.select(null); f.selectionState.change({ shapeEditing: true }); f.renderer.build();
    const button = wardrobeHandles(f).find(el => el.getAttribute('aria-label').startsWith('Break point 1,'));
    const rear = state(f).shape.top.map(p => p.y), start = rear[0];
    f.point({ x: -80, y: start }); button.onpointerdown(f.event());
    f.point({ x: -80, y: start + 40 }); button.onpointermove(f.event());
    assert.equal(state(f).shape.top[0].y, start + 40); assert.deepEqual(state(f).shape.back, rear);
    assert.equal(button.hasPointerCapture(1), true);
    f.point({ x: -80, y: 200 }); button.onpointermove(f.event());
    assert.ok(state(f).shape.top[0].y < 155, 'front still stops at its own ceiling');
    f.point({ x: -80, y: 125 }); button.onpointermove(f.event()); button.onpointerup(); fits(f);
    const edited = structuredClone(state(f).shape);
    f.editor.select({ kind: 'ceiling', id: 'k1' }); f.selectionState.change({ shapeEditing: false }); f.renderer.build();
    const raise = f.shaping(); raise.move(0, { y: 100 }); raise.end();
    assert.deepEqual(state(f).shape, edited, 'a valid manual front shape survives raising the roof');
    const lower = f.shaping(); lower.move(0, { y: 60 }); lower.end();
    assert.equal(state(f).shape.template, 'room', 'lowering into the manual shape refits it'); fits(f);
    const snapshot = f.model.snapshot();
    assert.equal(f.commands.setShape(regularShape(160, 240)), false); assert.equal(f.model.snapshot(), snapshot);
});

test('room editing still stops walls that would cut through an unrelated wardrobe', t => {
    const f = roomRenderFixture(t); f.model.activeCabinet().z = 80; f.commands.followCeilings();
    f.editor.select({ kind: 'wall', id: 'w1' }); f.renderer.build();
    assert.equal(f.commands.standingAgainst('w1').list.length, 0);
    f.editor.grab(f.event(), { point: { x: 0, y: 150, z: 0 }, object: { userData: { studioWall: 'w1' } } }, f.nodes.c);
    f.editor.move(f.event('mouse', 40, 30));
    const wall = wallLine(f.model.scene.studio, f.model.scene.studio.walls[0]);
    assert.ok(wall.a.z < 45, 'wall stops before crossing the wardrobe rear at z=50');
    assert.equal(f.model.activeCabinet().z, 80); fits(f); f.editor.end();
});
