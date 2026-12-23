const { createChanges } = require('../src/editing/application/changes.ts');
const { selectionOf } = require('./helpers/selection.ts');
const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createEditorState } = require('../src/furniture/application/projects/editor-state.ts');
const { createStudio } = require('../src/design/domain/studio/studio-templates.ts');
const { createWardrobeGeometry } = require('../src/furniture/domain/geometry/wardrobe-geometry.js');
const { createCabinetGeometry } = require('../src/layout/domain/geometry/cabinet-geometry.js');
const { createCameraState } = require('../src/view-3d/presentation/camera-state.ts');
const { createInteractionState } = require('../src/editing/presentation/interaction-state.js');
const { createSceneSelection } = require('../src/editor/presentation/scene-selection.js');
const { createCameraController } = require('../src/view-3d/presentation/camera-controller.js');
const { bindCanvasPointerdown, bindCanvasPointerup } = require('../src/editor/presentation/bindings/canvas.js');
const { nothingChosen } = require('../src/editing/application/projects/editor-scene.ts');

const { studioContext } = require('../src/catalogue/domain/studio-context.ts');
const { platformCatalog } = require('../src/setup/domain/platform-catalog.ts');
const platform = studioContext(platformCatalog());
function fixture(t, width, studio = true) {
    const previous = global.getComputedStyle;
    global.getComputedStyle = () => ({ getPropertyValue: () => '0' });
    t.after(() => { global.getComputedStyle = previous; });
    const state = createEditorState(platform);
    state.secs[0] = [{ k: 'shelf', h: 30, x: 0, y: 100, w: 196.4 }];
    const wardrobes = [
        { id: 1, x: -80, y: 0, z: 30, angle: 0, state, chosen: nothingChosen() },
        { id: 2, x: 110, y: 0, z: 30, angle: 0, state: { ...createEditorState(platform), w: 100, h: 190 }, chosen: nothingChosen() }
    ];
    const model = { scene: { wardrobes, activeWardrobe: 1, studio: studio ? createStudio('bedroom') : null }, activeCabinet: () => wardrobes[0] };
    const changes = createChanges(), selectionState = selectionOf(model, { focusOn: true, deep: true }, changes);
    const interactionState = createInteractionState(), cameraState = createCameraState();
    const renderState = { allHits: [], allItemHits: [], ihits: [], outs: [], wardrobeGroups: [] };
    let height = 600, hit = null, roomHit = null, overviewCalls = 0;
    const element = { dataset: {}, getBoundingClientRect: () => ({ width, height }), classList: { contains: () => true }, matches: () => false, querySelector: () => null };
    const dom = { width, height: 812, $: () => element, document: { documentElement: {}, querySelector: () => null } };
    const handlers = {}, cv = { ...element, style: {}, focus() {}, setPointerCapture() {}, hasPointerCapture: () => false };
    const resources = { cv }, picking = { hitAt: () => -1, pieceAt: () => undefined, leafAt: () => undefined,
        cast: (_e, objects) => objects === renderState.allHits ? hit : objects === roomObjects ? roomHit : null };
    const inspector = {
        inside: () => selectionState.deep, hidePop() {}, selectCabinet() { selectionState.change({ focusOn: true }); }, showPop() {},
        clearFocus() { selectionState.change({ focusOn: false, deep: false, inside: nothingChosen() }); height = 812; }
    };
    const camera = createCameraController({ studioCtx: PLATFORM_STUDIO, dom, inspector, picking, cameraState, interactionState, renderState,
        geometry: createWardrobeGeometry(PLATFORM_STUDIO, () => state), cabinetGeometry: createCabinetGeometry(PLATFORM_STUDIO, () => wardrobes), resources, model,
        viewport: { resize() {} }, clock: { now: () => 0 } });
    const frameScene = camera.frameScene;
    camera.frameScene = options => { overviewCalls++; frameScene(options); };
    const roomObjects = [], room = { pickables: () => roomObjects, pick: () => { selectionState.change({ room: { kind: 'wall', id: 'w1' } }); return true; } };
    const interactions = { ...createSceneSelection({ studioCtx: PLATFORM_STUDIO, dom, inspector, picking, camera, selectionState, changes, renderState, model, resources, room }), cancelMovement() {} };
    const ports = { studioCtx: PLATFORM_STUDIO, dom, inspector, picking, camera, selectionState, changes, renderState, model, resources, interactions, interactionState, touch: { pinch() {}, release() {}, followEdge() {}, stopFollowing() {} },
        lifetime: { listen: (_target, event, fn) => { handlers[event] = fn; } } };
    bindCanvasPointerdown(ports); bindCanvasPointerup(ports);
    // The user is looking at the wardrobe from close by.
    camera.frameWardrobe({ instant: true }); camera.camRelease(); cameraState.dist *= .8; camera.resize();
    // Taps are a second apart unless `gap` (ms) says otherwise: two finger taps close together are a double tap.
    let clock = 0;
    const tap = (pointerType, gap = 1000) => {
        clock += gap;
        const e = { button: 0, pointerId: 1, pointerType, clientX: 10, clientY: 20, timeStamp: clock };
        handlers.pointerdown(e); handlers.pointerup(e);
    };
    /** Asks for the whole scene from empty space: a double tap with a finger or double click with a mouse. */
    const overview = pointerType => { tap(pointerType); tap(pointerType, 200); };
    return { camera, cameraState, interactionState, selectionState, model, tap, overview,
        get overviewCalls() { return overviewCalls; }, setHeight: n => { height = n; },
        /** The editor itself changes size (a phone turned), not a sheet over it. */
        turn: n => { height = dom.height = n; },
        hit: () => { hit = { object: { userData: { wardrobe: 1, i: 0 } }, distance: 10 }; },
        wall: () => { roomHit = { object: { userData: { studioWall: 'w1' } }, distance: 5 }; } };
}

for (const [width, pointerType] of [[375, 'touch'], [1280, 'mouse']]) {
    test(`${pointerType}: Wardrobe mode starts at the same wider overview as an empty-canvas tap`, t => {
        const f = fixture(t, width);
        f.selectionState.change({ viewMode: 'furniture' });
        f.setHeight(812);
        f.camera.frameScene({ instant: true });
        const initial = f.camera.camNow();
        assert.equal(f.cameraState.camGoal, null);
        assert.equal(f.cameraState.fitDist, initial.dist);
        f.tap(pointerType); f.camera.cameraTick(2000, 1 / 60);
        for (const [key, value] of Object.entries(initial)) {
            assert.ok(Math.abs(f.camera.camNow()[key] - value) < 1e-8, key);
        }
    });
    test(`${pointerType}: wardrobe framing survives resize and yields to manual camera control`, t => {
        const f = fixture(t, width);
        f.camera.frameWardrobe(); f.camera.cameraTick(2000, 1 / 60);
        f.turn(650); f.camera.resize(); f.camera.cameraTick(2000, 1 / 60);
        assert.equal(f.cameraState.tgt.x, -80);
        assert.equal(f.cameraState.tgt.z, 30);
        assert.equal(f.cameraState.tgt.y, 115);
        f.camera.camRelease();
        f.cameraState.dist = 900;
        f.turn(812); f.camera.resize(); f.camera.cameraTick(2000, 1 / 60);
        assert.ok(Math.abs(f.cameraState.dist - 900 * 812 / 650) < 1e-9, 'resize keeps the manual zoom: the furniture keeps its size on screen');
    });
    for (const studio of [false, true]) {
        test(`${pointerType}: initial ${studio ? 'room' : 'wardrobe'} overview matches an empty-canvas click immediately`, t => {
            const f = fixture(t, width, studio);
            f.setHeight(812);
            f.camera.frameScene({ instant: true });
            const initial = f.camera.camNow();
            assert.equal(f.cameraState.camGoal, null, 'startup does not animate from the closer view');
            assert.equal(f.cameraState.fitDist, initial.dist);
            f.tap(pointerType);
            f.camera.cameraTick(2000, 1 / 60);
            assert.deepEqual(f.camera.camNow(), initial);
            f.turn(650);
            f.camera.resize(); f.camera.cameraTick(2000, 1 / 60);
            assert.equal(f.cameraState.tgt.y, initial.y, 'startup retains overview framing on resize');
            assert.equal(f.cameraState.tgt.z, initial.z);
        });
    }
    test(`${pointerType}: double tap/click on empty space after adding a fitting frames the studio and both wardrobes`, t => {
        const f = fixture(t, width), snapshot = JSON.stringify(f.model.scene);
        const before = f.cameraState.dist;
        f.overview(pointerType);
        assert.equal(f.selectionState.focusOn, false);
        assert.equal(f.overviewCalls, 1);
        f.camera.cameraTick(2000, 1 / 60);
        assert.ok(f.cameraState.dist > before, 'the view backs away rather than zooming into the wardrobe');
        assert.equal(f.cameraState.tgt.x, 0); assert.equal(f.cameraState.tgt.z, 175);
        assert.equal(f.cameraState.tgt.y, 130);
        assert.equal(JSON.stringify(f.model.scene), snapshot, 'a background tap does not alter the design');
        const distance = f.cameraState.dist;
        f.overview(pointerType); f.camera.cameraTick(2000, 1 / 60);
        assert.equal(f.cameraState.dist, distance, 'repeated taps do not keep zooming out');
        f.turn(650); f.camera.resize(); f.camera.cameraTick(2000, 1 / 60);
        assert.equal(f.cameraState.tgt.z, 175, 'viewport changes retain studio framing');
        assert.equal(f.cameraState.tgt.y, 130);
    });
}

for (const [width, pointerType] of [[375, 'touch'], [1280, 'mouse']]) {
    test(`${pointerType}: a single tap on empty space lets go of the selection and leaves the view where it was`, t => {
        const f = fixture(t, width), before = f.camera.camNow();
        f.tap(pointerType); f.camera.cameraTick(2000, 1 / 60);
        assert.equal(f.selectionState.focusOn, false);
        assert.equal(f.overviewCalls, 0);
        assert.deepEqual(f.camera.camNow(), before);
        // Taps further apart in time are not a double tap.
        f.tap(pointerType); f.camera.cameraTick(4000, 1 / 60);
        assert.equal(f.overviewCalls, 0);
    });
}

test('background overview works without room walls and contains every wardrobe', t => {
    const f = fixture(t, 375, false);
    f.overview('touch'); f.camera.cameraTick(2000, 1 / 60);
    assert.equal(f.cameraState.tgt.x, -10); assert.equal(f.cameraState.tgt.z, 30);
    assert.equal(f.cameraState.tgt.y, 115);
});

test('Studio mode selects room parts and ignores wardrobes', t => {
    const f = fixture(t, 375);
    f.selectionState.change({ viewMode: 'studio' });
    f.hit(); f.overview('touch');
    assert.equal(f.selectionState.focusOn, false);
    assert.equal(f.overviewCalls, 1);
    f.wall(); f.tap('touch');
    assert.deepEqual(f.selectionState.room, { kind: 'wall', id: 'w1' });
});

test('Wardrobe mode ignores room selection but background taps restore the whole-scene overview', t => {
    const f = fixture(t, 375);
    f.selectionState.change({ viewMode: 'furniture' });
    f.wall(); f.overview('touch'); f.camera.cameraTick(2000, 1 / 60);
    assert.equal(f.selectionState.room, null);
    assert.equal(f.overviewCalls, 1);
    assert.equal(f.cameraState.tgt.x, 0);
    assert.equal(f.cameraState.tgt.z, 175);
    assert.equal(f.cameraState.el, .5);
    assert.equal(f.selectionState.viewMode, 'furniture');
    const distance = f.cameraState.dist;
    f.overview('touch'); f.camera.cameraTick(2000, 1 / 60);
    assert.equal(f.cameraState.dist, distance);
    f.hit(); f.tap('touch');
    assert.equal(f.selectionState.focusOn, true);
});

test('wardrobe and wall selections retain their actions instead of returning to the overview', t => {
    const f = fixture(t, 375);
    f.hit(); f.tap('touch');
    assert.equal(f.overviewCalls, 0); assert.equal(f.selectionState.focusOn, true);
    f.selectionState.change({ viewMode: 'studio', focusOn: false }); f.wall(); f.tap('touch');
    assert.equal(f.overviewCalls, 0); assert.deepEqual(f.selectionState.room, { kind: 'wall', id: 'w1' });
});

test('orbit drags and pinch releases on empty space do not trigger the overview', t => {
    const f = fixture(t, 375);
    // Pointerup only dispatches selection for a tap, never after an orbit or pinch.
    f.interactionState.moved = 20;
    f.interactionState.ptrs.set(1, {});
    const ports = { touch: { pinch() {}, release() {}, followEdge() {}, stopFollowing() {} }, interactions: { pick: () => assert.fail('drag must not select'), hover() {} },
        interactionState: f.interactionState, resources: { cv: { hasPointerCapture: () => false } }, lifetime: { listen: (_target, _event, fn) => fn({ pointerId: 1 }) } };
    bindCanvasPointerup(ports);
    f.interactionState.moved = 99; f.interactionState.ptrs.set(1, {}); f.interactionState.ptrs.set(2, {});
    bindCanvasPointerup(ports);
    assert.equal(f.overviewCalls, 0);
});
