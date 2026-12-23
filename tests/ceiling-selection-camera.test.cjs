const { createChanges } = require('../src/editing/application/changes.ts');
const { selectionOf } = require('./helpers/selection.ts');
const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');
const { createEditorModel } = require('../src/ideas/application/projects/session-start.ts');
const { createEditorState } = require('../src/furniture/application/projects/editor-state.ts');
const { createSceneCommands } = require('../src/layout/application/commands/scene-commands.ts');
const { rectangleStudio } = require('../src/design/domain/studio/studio-templates.ts');
const { addCeiling } = require('../src/room/domain/studio-ceiling.ts');
const { createWardrobeGeometry } = require('../src/furniture/domain/geometry/wardrobe-geometry.js');
const { createCabinetGeometry } = require('../src/layout/domain/geometry/cabinet-geometry.js');
const { createCameraController } = require('../src/view-3d/presentation/camera-controller.js');
const { createCameraState } = require('../src/view-3d/presentation/camera-state.ts');
const { createInteractionState } = require('../src/editing/presentation/interaction-state.js');
const { createRoomWiring } = require('../src/editor/presentation/room-wiring.ts');
const { createSceneSelection } = require('../src/editor/presentation/scene-selection.js');
const { bindCanvasPointerdown, bindCanvasPointerup } = require('../src/editor/presentation/bindings/canvas.js');
const { studioContext } = require('../src/catalogue/domain/studio-context.ts');
const { platformCatalog } = require('../src/setup/domain/platform-catalog.ts');
const { nothingChosen } = require('../src/editing/application/projects/editor-scene.ts');
const platform = studioContext(platformCatalog());
const platformPort = studioContext(platformCatalog());

function samePose(actual, expected) {
    for (const key of ['az', 'el', 'dist', 'x', 'y', 'z']) assert.ok(Math.abs(actual[key] - expected[key]) < 1e-8, key);
}

/** Production pointer bindings, room selection wiring and camera, without a WebGL renderer. */
function fixture(t, width, shape = 'landing', wall = 'w1') {
    const previous = global.getComputedStyle;
    global.getComputedStyle = () => ({ getPropertyValue: () => '0' });
    t.after(() => { global.getComputedStyle = previous; });
    const model = createEditorModel(platform, { studio: addCeiling(rectangleStudio(400, 160), wall, shape),
        wardrobes: [{ id: 1, name: 'Wardrobe', x: 0, y: 0, z: 30, angle: 0, state: { ...createEditorState(platform), w: 160 }, chosen: nothingChosen() }],
        activeWardrobe: 1, nextWardrobeId: 2 });
    const commands = createSceneCommands(() => model.scene, { studioCtx: platformPort }); commands.followCeilings();
    const changes = createChanges(), selectionState = selectionOf(model, { viewMode: 'studio', focusOn: true }, changes);
    const interactionState = createInteractionState(), cameraState = createCameraState();
    const element = () => ({ dataset: {}, classList: { contains: () => true, add() {}, remove() {} }, append() {}, click() {}, setAttribute() {}, getRootNode: () => ({ querySelectorAll: () => [] }),
        querySelector(selector) {
            // Combined Size mounts the original numeric controls beside the drawing.
            const field = selector.match(/^\[data-room-field="([^"]+)"\]$/)?.[1];
            if (!field) return null;
            this.fields ??= {};
            return this.fields[field] ??= { ...element(), dataset: { roomField: field }, closest: () => ({ querySelector: () => element() }) };
        },
        querySelectorAll: () => [], matches: () => false, getBoundingClientRect: () => ({ width, height: 812 }) });
    const nodes = {}, document = { createElement: element, documentElement: { hasAttribute: () => false }, querySelector: () => null };
    const dom = { width, document, window: {}, $: id => nodes[id] ??= element() };
    const cv = { ...element(), style: {}, focus() {}, setPointerCapture() {}, hasPointerCapture: () => false }, resources = { cv };
    const renderState = { allHits: [], allItemHits: [], ihits: [], outs: [], wardrobeGroups: [] }, roomObjects = [];
    let roomHit = { object: { userData: { studioCeiling: 'k1' } }, point: { x: 0, y: 150, z: 100 }, distance: 5 };
    const picking = { cast: (_e, objects) => objects === roomObjects ? roomHit : undefined, hitAt: () => -1, pieceAt: () => undefined,
        groundPoint: e => ({ x: e.clientX, z: e.clientY }), screenPoint: p => ({ x: p.x + p.z * .4, y: -p.y + p.z * .3 }) };
    const inspector = { inside: () => false, hidePop() {},
        clearFocus() { selectionState.change({ focusOn: false, deep: false }); } };
    const camera = createCameraController({ studioCtx: PLATFORM_STUDIO, dom, inspector, picking, cameraState, interactionState, renderState, resources, model,
        geometry: createWardrobeGeometry(PLATFORM_STUDIO, () => model.activeCabinet().state), cabinetGeometry: createCabinetGeometry(PLATFORM_STUDIO, () => model.scene.wardrobes),
        viewport: { resize() {} }, clock: { now: () => 0 } });
    let frames = 0;
    const frameScene = camera.frameScene;
    camera.frameScene = (options) => { frames++; return frameScene(options); };
    const roomKeys = [];
    const wiring = createRoomWiring({ studioCtx: PLATFORM_STUDIO, dom, model, sceneCommands: commands, history: { checkpoint() {} }, picking, selectionState, changes,
        listen: (_target, event, handler) => { if (event === 'keydown') roomKeys.push(handler); },
        late: { rendering: () => ({ studioPickables: () => roomObjects, redrawStudio() {}, build() {} }), inspector: () => inspector,
            report() {}, camera: () => camera, viewed: () => ({ placementWall: 'w3', placementAlong: 100 }) } });
    const interactions = { ...createSceneSelection({ studioCtx: PLATFORM_STUDIO, dom, inspector, picking, camera, selectionState, changes, renderState, model, resources, room: wiring.room }),
        cancelMovement() {} };
    const handlers = {}, ports = { studioCtx: PLATFORM_STUDIO, dom, inspector, picking, camera, selectionState, changes, renderState, model, resources, interactions, interactionState, touch: { pinch() {}, release() {}, followEdge() {}, stopFollowing() {} },
        room: wiring.surface, lifetime: { listen: (_target, event, fn) => { handlers[event] = fn; } } };
    bindCanvasPointerdown(ports); bindCanvasPointerup(ports);
    const event = (pointerType = width === 375 ? 'touch' : 'mouse', x = 0, y = 0) => ({ button: 0, pointerId: 1, pointerType,
        clientX: x, clientY: y, target: cv, shiftKey: true, preventDefault() {}, stopPropagation() {} });
    const tap = () => { const e = event(); handlers.pointerdown(e); handlers.pointerup(e); };
    return { model, camera, cameraState, wiring, selectionState, interactionState, cv, event, tap,
        pointer: (type, e) => handlers[type](e),
        escape: () => roomKeys.forEach(handler => handler({ key: 'Escape', preventDefault() {}, stopImmediatePropagation() {} })),
        get frames() { return frames; },
        background: () => { roomHit = undefined; }, wall: (id = 'w1') => {
            roomHit = { object: { userData: { studioWall: id } }, point: { x: 0, y: 150, z: 0 }, distance: 5 };
        } };
}

for (const width of [375, 1280]) {
    test(`${width}px: a second finger hands a selected room surface to the camera and releases both pointers`, t => {
        const f = fixture(t, width); f.tap();
        const before = f.model.snapshot(), a = f.event('touch'), b = { ...f.event('touch', 100, 0), pointerId: 2 };
        f.pointer('pointerdown', a); assert.equal(f.wiring.surface.dragging(), true);
        assert.equal(f.interactionState.ptrs.size, 1);
        f.pointer('pointerdown', b);
        assert.equal(f.wiring.surface.dragging(), false); assert.equal(f.interactionState.ptrs.size, 2);
        f.pointer('pointerup', b); f.pointer('pointerup', a);
        assert.equal(f.interactionState.ptrs.size, 0); assert.equal(f.model.snapshot(), before);
        f.background(); f.tap();
        assert.equal(f.selectionState.room, null, 'a later empty-canvas tap clears the room selection');
    });
    test(`${width}px: Escape cancels a pending opening before its wall is selected`, t => {
        const f = fixture(t, width);
        f.selectionState.change({ viewMode: 'studio', focusOn: false });
        const snapshot = f.model.snapshot();
        f.wiring.actOnWall('door');
        f.escape();
        assert.equal(f.selectionState.pendingStudioAction, null);
        f.wall('w3'); f.tap();
        assert.equal(f.selectionState.room.kind, 'wall');
        assert.equal(f.model.snapshot(), snapshot);
    });
    test(`${width}px: a room-level shape goes straight onto the wall in view, where the view looks`, t => {
        const f = fixture(t, width);
        f.selectionState.change({ viewMode: 'studio', focusOn: false });
        const before = f.model.scene.studio.ceilings.length;
        f.wiring.actOnWall('ceiling:pillar');
        assert.equal(f.selectionState.pendingStudioAction ?? null, null, 'nothing waits for a wall');
        assert.equal(f.model.scene.studio.ceilings.length, before + 1, 'added beside the shape already there');
        const added = f.model.scene.studio.ceilings.at(-1);
        assert.equal(added.wall, 'w3');
        assert.deepEqual(f.selectionState.room, { kind: 'ceiling', id: added.id });
        const xs = added.outline.map(p => p.t);
        assert.ok(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2 - 100) < 1e-6, 'centred where the view looks');
    });
    for (const action of ['door', 'window', 'archway']) {
        test(`${width}px: room-level ${action} waits for a chosen wall before changing the design`, t => {
            const f = fixture(t, width);
            f.selectionState.change({ viewMode: 'studio', focusOn: false });
            const snapshot = f.model.snapshot();
            f.wiring.actOnWall(action);
            assert.equal(f.model.snapshot(), snapshot);
            assert.equal(f.selectionState.pendingStudioAction, action);
            f.wall('w3'); f.tap();
            assert.equal(f.selectionState.pendingStudioAction, null);
            if (action.startsWith('ceiling:')) {
                assert.equal(f.selectionState.room.kind, 'ceiling');
                assert.ok(f.model.scene.studio.ceilings.some(c => c.wall === 'w3'));
            } else {
                assert.equal(f.selectionState.room.kind, 'opening');
                assert.ok(f.model.scene.studio.openings.some(o => o.wall === 'w3' && o.kind === action));
            }
        });
    }
    for (const shape of ['landing', 'stairs', 'slope', 'box']) {
        test(`${width}px: tapping a ${shape} ceiling preserves the camera`, t => {
            const f = fixture(t, width, shape), snapshot = f.model.snapshot();
            f.cameraState.dist = 180; f.cameraState.el = .02; f.cameraState.tgt.set(0, 90, 20);
            const pose = f.camera.camNow(); f.tap();
            assert.deepEqual(f.selectionState.room, { kind: 'ceiling', id: 'k1' }); assert.equal(f.selectionState.focusOn, false);
            assert.equal(f.frames, 0); assert.equal(f.cameraState.camGoal, null);
            f.camera.cameraTick(2000, 1 / 60);
            samePose(f.camera.camNow(), pose);
            assert.equal(f.model.snapshot(), snapshot, 'selection does not change the design');
        });
    }

    test(`${width}px: repeated ceiling taps preserve manual orbit and zoom`, t => {
        const f = fixture(t, width); f.tap(); f.camera.cameraTick(2000, 1 / 60);
        f.camera.camRelease(); f.cameraState.az = 2; f.cameraState.dist = 180; f.cameraState.tgt.set(100, 80, 20);
        const pose = f.camera.camNow();
        f.tap(); assert.equal(f.frames, 0); f.camera.cameraTick(2000, 1 / 60);
        samePose(f.camera.camNow(), pose);
        f.tap(); f.camera.cameraTick(2000, 1 / 60); samePose(f.camera.camNow(), pose);
    });

    test(`${width}px: ceiling dragging reshapes the wardrobe without triggering camera reframing`, t => {
        const f = fixture(t, width); f.tap(); f.camera.cameraTick(2000, 1 / 60);
        const pose = f.camera.camNow(), shape = structuredClone(f.model.activeCabinet().state.shape);
        f.wiring.editor.begin(f.event(), f.wiring.editor.handles()[1], f.cv);
        for (const y of [20, 40, 60]) f.wiring.editor.move(f.event(undefined, 0, y));
        assert.notDeepEqual(f.model.activeCabinet().state.shape, shape);
        assert.equal(f.frames, 0); assert.deepEqual(f.camera.camNow(), pose); f.wiring.editor.end();
        assert.equal(f.frames, 0); assert.deepEqual(f.camera.camNow(), pose);
    });

    test(`${width}px: empty-space taps retain camera behavior across screen sizes`, t => {
        const f = fixture(t, width); f.tap(); f.camera.cameraTick(2000, 1 / 60);
        const pose = f.camera.camNow(); f.background(); f.tap(); f.camera.cameraTick(2000, 1 / 60);
        assert.equal(f.selectionState.room, null);
        assert.equal(f.frames, 0); samePose(f.camera.camNow(), pose);
    });

    for (const wall of ['w1', 'w2', 'w3', 'w4']) test(`${width}px: selecting ${wall} preserves the camera on first and repeated taps`, t => {
        const f = fixture(t, width); f.wall(wall); f.cameraState.dist = 180; f.cameraState.el = .02;
        const pose = f.camera.camNow(); f.tap(); assert.deepEqual(f.selectionState.room, { kind: 'wall', id: wall });
        assert.equal(f.frames, 0); assert.equal(f.cameraState.camGoal, null);
        f.camera.cameraTick(2000, 1 / 60);
        samePose(f.camera.camNow(), pose);
        f.camera.camRelease(); f.cameraState.dist = 180; f.cameraState.az = 2;
        const moved = f.camera.camNow();
        f.tap(); f.camera.cameraTick(2000, 1 / 60); samePose(f.camera.camNow(), moved);
    });

    test(`${width}px: dragging a wall keeps the camera steady while carrying its wardrobes`, t => {
        const f = fixture(t, width); f.wall(); f.tap(); f.camera.cameraTick(2000, 1 / 60);
        const pose = f.camera.camNow(), before = f.model.activeCabinet().z;
        assert.equal(f.wiring.surface.grab(f.event(), undefined), true);
        f.wiring.surface.move(f.event(undefined, 8, 6));
        assert.equal(f.model.activeCabinet().z, before + 20);
        assert.equal(f.frames, 0); samePose(f.camera.camNow(), pose);
        f.wiring.surface.end(); assert.equal(f.frames, 0); samePose(f.camera.camNow(), pose);
    });

    test(`${width}px: showing everything (a double tap) includes tall wardrobes and other wardrobes outside the selected wall`, t => {
        const f = fixture(t, width), scene = f.model.scene;
        scene.wardrobes.push({ id: 2, name: 'Second', x: 450, y: 0, z: 250, angle: 0,
            state: { ...createEditorState(platform), w: 100, h: 280 }, chosen: nothingChosen() });
        const zoom = f.cameraState.dist;
        f.camera.frameScene(); assert.equal(f.cameraState.camGoal.dist, zoom, 'a framing nobody asked to fit keeps the user\'s zoom');
        f.camera.frameScene({ zoom: true }); const goal = f.cameraState.camGoal;
        assert.equal(goal.y, 140, 'the top of the tall wardrobe is included');
        assert.equal(goal.x, 144); assert.equal(goal.z, 134);
        const camera = new THREE.PerspectiveCamera(35, width / 812, 1, 15000), area = f.camera.availableRoom();
        camera.position.set(goal.x + goal.dist * Math.cos(goal.el) * Math.sin(goal.az),
            goal.y + goal.dist * Math.sin(goal.el), goal.z + goal.dist * Math.cos(goal.el) * Math.cos(goal.az));
        camera.lookAt(goal.x, goal.y, goal.z); camera.updateMatrixWorld();
        for (const x of [-212, 500]) for (const y of [0, 280]) for (const z of [-12, 280]) {
            const p = new THREE.Vector3(x, y, z).project(camera);
            assert.ok(Math.abs(p.x) <= area.w / width && Math.abs(p.y) <= area.h / 812, 'every scene corner fits in the available viewport');
        }
    });
}

test('a ceiling on the side wall preserves the current camera', t => {
    const f = fixture(t, 375, 'slope', 'w2'), pose = f.camera.camNow(); f.tap();
    assert.equal(f.frames, 0); samePose(f.camera.camNow(), pose);
});

test('wall and ceiling selection cancel pending camera flights before panels resize', t => {
    for (const wall of [false, true]) {
        const f = fixture(t, 375); f.model.activeCabinet().angle = 90;
        f.camera.frameScene(); const pose = f.camera.camNow();
        if (wall) f.wall('w1'); f.tap();
        assert.equal(f.cameraState.camGoal, null);
        f.camera.cameraTick(2000, 1 / 60); samePose(f.camera.camNow(), pose);
    }
});
