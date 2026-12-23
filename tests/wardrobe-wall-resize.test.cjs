const { createChanges } = require('../src/editing/application/changes.ts');
const { selectionOf } = require('./helpers/selection.ts');
const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createEditorState } = require('../src/furniture/application/projects/editor-state.ts');
const { createEditorModel } = require('../src/ideas/application/projects/session-start.ts');
const { createSceneCommands } = require('../src/layout/application/commands/scene-commands.ts');
const { createSceneHistory } = require('../src/editing/application/history/scene-history.ts');
const { createCabinetGeometry } = require('../src/layout/domain/geometry/cabinet-geometry.js');
const { rectangleStudio } = require('../src/design/domain/studio/studio-templates.ts');
const { studioObstacles } = require('../src/room/domain/studio-obstacles.ts');
const { ceilingClearance, CEILING_CLEARANCE_TOLERANCE } = require('../src/layout/domain/studio/studio-clearance.ts');
const { resolveShape } = require('../src/furniture/domain/wardrobe/shape/wardrobe-shape.ts');
const { resizeHeightMinimum } = require('../src/furniture/domain/wardrobe/cabinet-size-limits.ts');
const { bindCabinetDimensions } = require('../src/editor/presentation/bindings/cabinet.js');
const { createResizeFields } = require('../src/layout/presentation/resize-fields.js');
const { syncCabinetSizeLimits } = createResizeFields({ studioCtx: PLATFORM_STUDIO });
const { createTactileEdits } = require('../src/layout/application/commands/tactile-edits.ts');
const { createCabinetSizeRange } = require('../src/layout/application/commands/cabinet-size-range.ts');
const { createKitchenDesign, KITCHEN_PRESETS } = require('../src/furniture/domain/kitchen/kitchen-design.ts');
const { fitting } = require('../src/design/domain/wardrobe/fittings.ts');
const { PANEL } = require('./fixtures/platform-carcass.ts');
const { studioContext } = require('../src/catalogue/domain/studio-context.ts');
const { platformCatalog } = require('../src/setup/domain/platform-catalog.ts');
const { chooseInside, nothingChosen } = require('../src/editing/application/projects/editor-scene.ts');
const platformPort = studioContext(platformCatalog());

function fixture({ x = 0, y = 0, z = 30, angle = 0, w = 200, h = 230, d = 60, room = true, roomWidth = 400, roomDepth = 300 } = {}) {
    const a = angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const world = (x, z) => ({ x: c * x + s * z, z: -s * x + c * z });
    const studio = room ? rectangleStudio(roomWidth, roomDepth, 300) : undefined;
    if (studio) studio.corners.forEach(p => Object.assign(p, world(p.x, p.z)));
    const model = createEditorModel(platformPort, { studio, wardrobes: [{ id: 1, name: 'Wardrobe 1', ...world(x, z), y, angle,
        state: { ...createEditorState(platformPort), w, h, d }, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 });
    const history = createSceneHistory(model.snapshot, model.restore), messages = [];
    const commands = createSceneCommands(() => model.scene, { studioCtx: platformPort, checkpoint: () => history.checkpoint(model.snapshot()),
        discardCheckpoint: () => history.discardCheckpoint(), report: message => messages.push(message) });
    const cabinet = () => model.activeCabinet();
    const collision = createCabinetGeometry(PLATFORM_STUDIO, () => model.scene.wardrobes, () => studioObstacles(model.scene.studio));
    const local = () => ({ x: c * cabinet().x - s * cabinet().z, z: s * cabinet().x + c * cabinet().z });
    const fits = () => {
        assert.equal(collision.cabinetCollides(cabinet()), false);
        const b = cabinet();
        assert.equal(ceilingClearance(model.scene.studio, { ...b, w: b.state.w, d: b.state.d })(resolveShape(PLATFORM_STUDIO, b.state)), false);
    };
    return { model, history, commands, messages, cabinet, collision, local, fits };
}
const close = (a, b, text) => assert.ok(Math.abs(a - b) < 1e-6, `${text}: ${a} vs ${b}`);

for (const angle of [0, 17, 90, 180]) test(`Size drawer ranges agree with exact room boundaries at ${angle} degrees`, () => {
    const f = fixture({ angle, roomWidth: 218.2, roomDepth: 60.8 }), before = f.model.snapshot();
    const range = createCabinetSizeRange(platformPort, () => f.model.scene), limits = range();
    assert.equal(f.model.snapshot(), before, 'querying limits cannot change the live scene');
    assert.equal(f.history.undoCount, 0);
    assert.equal(limits.w[1], 218.2); assert.equal(limits.d[1], 60.8); assert.equal(limits.h[1], 300);
    assert.equal(range(), limits, 'unchanged constraints reuse the query result');
    chooseInside(f.model.activeCabinet(), { space: { i: 0, x: 20, y: 40 } });
    assert.equal(range(), limits, 'selection does not invalidate geometric limits');
    f.model.scene.studio.walls.forEach(w => w.height = 240.6);
    close(range().h[1], 240.6 + CEILING_CLEARANCE_TOLERANCE, 'room edits invalidate the limits using the shared ceiling tolerance');
});

test('Size drawer height limits include a neighboring upper cabinet and a sloped rear ceiling', () => {
    const f = fixture();
    f.model.scene.wardrobes.push({ id: 2, name: 'Upper', x: 0, y: 230.8, z: 30, angle: 0, state: { ...createEditorState(platformPort), h: 60 }, chosen: nothingChosen() });
    assert.equal(createCabinetSizeRange(platformPort, () => f.model.scene)().h[1], 230.8);
    f.model.scene.wardrobes.pop();
    f.model.scene.studio.ceilings = [{ id: 'k1', wall: 'w1', run: 'across', depth: 160,
        profile: [{ t: 0, y: 100 }, { t: 160, y: 260 }] }];
    f.commands.followCeilings();
    const before = f.model.snapshot(), limits = createCabinetSizeRange(platformPort, () => f.model.scene)();
    assert.equal(f.model.snapshot(), before);
    assert.ok(limits.h[1] < 200 && limits.h[1] >= f.cabinet().state.h);
    assert.equal(f.commands.setCabinetSize('h', limits.h[1], false), true); f.fits();
    f.model.restore(before);
    assert.equal(f.commands.setCabinetSize('h', limits.h[1] + .1, false), false);
});

for (const preset of KITCHEN_PRESETS) test(`${preset.key}: ranges use the furniture rules and stop between neighboring units`, () => {
    const f = fixture({ room: false });
    f.cabinet().state = createKitchenDesign(PLATFORM_STUDIO, preset.unit, preset.key);
    const initial = f.cabinet().state.w;
    f.model.scene.wardrobes.push(...[-1, 1].map((side, i) => ({ id: i + 2, name: 'Neighbor', x: side * (initial / 2 + 50.4), y: 0,
        z: 30, angle: 0, state: { ...createEditorState(platformPort), w: 100 }, chosen: nothingChosen() })));
    const before = f.model.snapshot(), limits = createCabinetSizeRange(platformPort, () => f.model.scene)();
    // An appliance housing grows no wider than the appliance it is made for (kitchen-fit-commands.ts).
    const made = Math.min(...f.cabinet().state.secs[0].map(it => fitting(it.k).fits.maxWidth ?? Infinity));
    close(limits.w[1], Math.min(initial + .8, Math.floor((made + 2 * PANEL) * 10) / 10), 'the range consumes both gaps exactly, up to the appliance');
    assert.equal(f.model.snapshot(), before);
    assert.equal(f.commands.setCabinetSize('w', limits.w[1], false), true); f.fits();
});

for (const angle of [0, 17, 90, 180, 270]) for (const x of [-2.19, 1.37]) {
    test(`a 2152 mm wardrobe fills the remaining 48 mm between walls from offset ${x} at ${angle} degrees`, () => {
        const f = fixture({ x, angle, w: 215.2, roomWidth: 220 }), before = f.model.snapshot();
        assert.equal(f.commands.setCabinetSize('w', 220), true);
        close(f.cabinet().state.w, 220, 'width fills the opening');
        close(f.local().x, 0, 'unequal side gaps are both consumed exactly');
        close(f.local().z, 30, 'the back remains against the wall');
        f.fits();assert.equal(f.history.undoCount, 1);
        const filled = f.model.snapshot();
        assert.equal(f.commands.setCabinetSize('w', 220.1), false, 'one millimetre beyond the walls is still refused');
        assert.equal(f.model.snapshot(), filled);assert.equal(f.history.undoCount, 1);
        assert.equal(f.history.undo(), true);assert.equal(f.model.snapshot(), before);
    });
}

for (const angle of [0, 17, 90]) test(`depth consumes unequal front and back gaps exactly at ${angle} degrees`, () => {
    const f = fixture({ z: 30.73, angle, roomDepth: 64.8 });
    assert.equal(f.commands.setCabinetSize('d', 64.8), true);
    close(f.cabinet().state.d, 64.8, 'depth fills the opening');
    close(f.local().z, 32.4, 'both gaps close without a rounding remainder');f.fits();
});

for (const angle of [0, 17, 90, 180, 270]) {
    for (const side of ['left', 'right']) {
        test(`width grows from the free ${side === 'left' ? 'right' : 'left'} side at ${angle} degrees`, () => {
            const f = fixture({ x: side === 'left' ? -100 : 100, angle }), before = f.model.snapshot();
            const sign = side === 'left' ? -1 : 1, face = f.local().x + sign * f.cabinet().state.w / 2;
            assert.equal(f.commands.setCabinetSize('w', 260), true);
            assert.equal(f.cabinet().state.w, 260);
            close(f.local().x + sign * 130, face, 'the touching side stays put');
            close(f.local().z, 30, 'the back stays against the back wall'); f.fits();
            assert.equal(f.history.undoCount, 1);
            const after = f.model.snapshot();
            assert.equal(f.history.undo(), true); assert.equal(f.model.snapshot(), before);
            assert.equal(f.history.redo(), true); assert.equal(f.model.snapshot(), after); f.fits();
        });
    }
    for (const side of ['back', 'front']) {
        test(`depth grows from the free ${side === 'back' ? 'front' : 'back'} face at ${angle} degrees`, () => {
            const f = fixture({ z: side === 'back' ? 30 : 270, angle });
            const sign = side === 'back' ? -1 : 1, face = f.local().z + sign * 30;
            assert.equal(f.commands.setCabinetSize('d', 80), true);
            assert.equal(f.cabinet().state.d, 80);
            close(f.local().z + sign * 40, face, 'the wall face stays put');
            close(f.local().x, 0, 'depth resizing does not move sideways'); f.fits();
        });
    }
}

for (const angle of [0, 17, 90, 180]) test(`a wardrobe made shallower keeps its back on its wall at ${angle} degrees`, () => {
    const f = fixture({ angle });
    assert.equal(f.commands.setCabinetSize('d', 45), true);
    assert.equal(f.cabinet().state.d, 45);
    close(f.local().z, 22.5, 'the back stays against the wall, the front comes in');
    close(f.local().x, 0, 'depth resizing does not move sideways'); f.fits();
    assert.equal(f.history.undo(), true); close(f.local().z, 30, 'undo puts it back');
});

test('a wall cupboard made shallower stays on its wall, and a piece in the open is made shallower round its middle', () => {
    const hung = fixture({ y: 145, h: 70, d: 37, z: 18.5 });
    assert.equal(hung.commands.setCabinetSize('d', 30), true);
    close(hung.local().z, 15, 'it hangs where its wall is');
    const open = fixture({ z: 150 });
    assert.equal(open.commands.setCabinetSize('d', 40), true);
    close(open.local().z, 150, 'nothing is behind it: its middle stays');
});

test('height grows upward while side and back walls remain touching', () => {
    const f = fixture({ x: -100 });
    const pose = { x: f.cabinet().x, y: f.cabinet().y, z: f.cabinet().z };
    assert.equal(f.commands.setCabinetSize('h', 260), true);
    assert.equal(f.cabinet().state.h, 260);
    assert.deepEqual({ x: f.cabinet().x, y: f.cabinet().y, z: f.cabinet().z }, pose); f.fits();
});

test('unobstructed resizing retains its centred footprint and floor anchor', () => {
    const f = fixture({ x: 20, z: 70, room: false });
    for (const [key, value] of [['w', 280], ['d', 80], ['h', 250]]) {
        assert.equal(f.commands.setCabinetSize(key, value), true);
        assert.deepEqual(f.local(), { x: 20, z: 70 }); assert.equal(f.cabinet().y, 0); f.fits();
    }
});

test('oversized growth between opposing walls is refused without moving or changing history', () => {
    const f = fixture({ x: -100 });
    // 400 cm fits exactly, but another wardrobe occupies the otherwise free side.
    f.model.scene.wardrobes.push({ id: 2, name: 'Other', x: 150, y: 0, z: 30, angle: 0,
        state: { ...createEditorState(platformPort), w: 100 }, chosen: nothingChosen() });
    const before = f.model.snapshot();
    assert.equal(f.commands.setCabinetSize('w', 400), false);
    assert.equal(f.model.snapshot(), before); assert.equal(f.history.undoCount, 0); f.fits();
    f.model.scene.wardrobes.pop();
    f.model.scene.studio = rectangleStudio(220, 300, 300); f.cabinet().x = 0;
    const narrow = f.model.snapshot();
    assert.equal(f.commands.setCabinetSize('w', 250), false);
    assert.equal(f.model.snapshot(), narrow); assert.equal(f.history.undoCount, 0);
});

test('width still cannot overlap a neighbour when there is no wall to anchor it', () => {
    const f = fixture({ room: false });
    f.model.scene.wardrobes.push({ id: 2, name: 'Other', x: 230, y: 0, z: 30, angle: 0, state: createEditorState(platformPort), chosen: nothingChosen() });
    const before = f.model.snapshot();
    assert.equal(f.commands.setCabinetSize('w', 300), false);
    assert.equal(f.model.snapshot(), before); assert.equal(f.history.undoCount, 0);
});

test('width previews remain at the wall and follow a sloped ceiling at the enlarged footprint', () => {
    const f = fixture({ x: -125, w: 150 });
    f.model.scene.studio.ceilings = [{ id: 'k1', wall: 'w1', run: 'along', depth: 80,
        profile: [{ t: 0, y: 205 }, { t: 156, y: 205 }, { t: 306, y: 100 }, { t: 406, y: 100 }] }];
    f.commands.followCeilings();
    for (const width of [170, 190, 220]) {
        assert.equal(f.commands.setCabinetSize('w', width, false), true);
        close(f.local().x - width / 2, -200, 'left side remains at the wall');
        assert.equal(f.cabinet().state.shape.template, 'room'); f.fits();
    }
    assert.equal(f.history.undoCount, 0);
    assert.equal(f.commands.setCabinetSize('w', 240), true); f.fits();
    assert.equal(f.history.undoCount, 1);
});

test('height grows only at the free front under an across-depth slope; rear contact is preserved', () => {
    const f = fixture({ x: -100 });
    f.model.scene.studio.ceilings = [{ id: 'k1', wall: 'w1', run: 'across', depth: 160,
        profile: [{ t: 0, y: 100 }, { t: 160, y: 260 }] }];
    f.commands.followCeilings();
    const rear = resolveShape(PLATFORM_STUDIO, f.cabinet().state).top.map(p => p.y), before = f.model.snapshot();
    assert.ok(f.cabinet().state.h < 180);
    assert.equal(resizeHeightMinimum(f.cabinet().state), 60);
    assert.equal(f.commands.setCabinetSize('h', 140), true);
    assert.equal(f.cabinet().state.h, 140);
    assert.deepEqual(f.cabinet().state.shape.back, rear);
    assert.equal(f.cabinet().state.shape.template, 'custom'); f.fits();
    assert.equal(f.commands.setCabinetSize('h', 150, false), true);
    assert.deepEqual(f.cabinet().state.shape.back, rear); f.fits();
    const valid = f.model.snapshot();
    assert.equal(f.commands.setCabinetSize('h', 200, false), false);
    assert.equal(f.model.snapshot(), valid); f.fits();
    assert.equal(f.history.undo(), true); assert.equal(f.model.snapshot(), before);
});

test('height can grow downward from a touching flat ceiling when there is floor clearance', () => {
    const f = fixture({ y: 70 });
    const top = f.cabinet().y + f.cabinet().state.h;
    assert.equal(top, 300);
    assert.equal(f.commands.setCabinetSize('h', 260), true);
    assert.equal(f.cabinet().y, 40); assert.equal(f.cabinet().state.h + f.cabinet().y, top); f.fits();
});

test('a wardrobe on the floor cannot grow through a flat ceiling', () => {
    const f = fixture(); f.model.scene.studio.walls.forEach(wall => wall.height = 240);
    const before = f.model.snapshot();
    assert.equal(f.commands.setCabinetSize('h', 250, false), false);
    assert.equal(f.model.snapshot(), before); assert.equal(f.history.undoCount, 0); f.fits();
});

test('a short wardrobe can reduce height without jumping up to 180 cm', () => {
    const f = fixture({ h: 145.7, room: false });
    assert.equal(resizeHeightMinimum(f.cabinet().state), 60);
    assert.equal(f.commands.setCabinetSize('h', 120), true);
    assert.equal(f.cabinet().state.h, 120);
    assert.equal(resizeHeightMinimum(createEditorState(platformPort)), 180);
});

function controls(f) {
    const elements = new Map(), listeners = new Map(), changes = createChanges(), selectionState = selectionOf(f.model, {}, changes);
    const $ = id => {
        if (!elements.has(id)) elements.set(id, { value: '', get valueAsNumber() { return Number(this.value); },
            insertAdjacentHTML() {}, setAttribute(k, v) { this[k] = v; } });
        return elements.get(id);
    };
    const sync = () => {
        for (const key of ['w', 'h', 'd']) { $('#' + key).value = f.cabinet().state[key]; $('#' + key + '-range').value = f.cabinet().state[key]; }
    };
    bindCabinetDimensions({ studioCtx: platformPort, dom: { $ }, selectionState, changes, model: f.model, sceneCommands: f.commands, history: f.history,
        lifetime: { listen: (el, type, fn) => { if (!listeners.has(el)) listeners.set(el, new Map()); listeners.get(el).set(type, fn); } } });
    changes.listen(sync); sync();
    return { selectionState, $, emit: (id, type, value) => {
        const el = $(id); if (value !== undefined) el.value = value;
        listeners.get(el).get(type)({ target: el });
    } };
}

test('height slider bounds stay fixed during growth under a slope, then refresh at release', () => {
    const f = fixture(), fields = {}, ranges = {};
    const dom = { $: id => fields[id] ??= { min: '', max: '' }, document: { querySelector: selector => ranges[selector] ??= { min: '', max: '' } } };
    const number = () => fields['#h'], range = () => ranges['[data-dimension="h"]'];
    f.model.scene.studio.ceilings = [{ id: 'k1', wall: 'w1', run: 'across', depth: 160,
        profile: [{ t: 0, y: 100 }, { t: 160, y: 260 }] }];
    f.commands.followCeilings();
    syncCabinetSizeLimits(dom, f.cabinet().state, false);
    assert.equal(range().min, '60');
    for (const value of [120, 140, 150]) {
        assert.equal(f.commands.setCabinetSize('h', value, false), true);
        syncCabinetSizeLimits(dom, f.cabinet().state, 'h');
        assert.equal(range().min, '60', 'the thumb does not change scale under the pointer'); f.fits();
    }
    syncCabinetSizeLimits(dom, f.cabinet().state, false);
    assert.equal(range().min, number().min);
    assert.ok(Number(range().min) > 60, 'after release the scale reflects the newly shaped wardrobe');
    assert.deepEqual([fields['#w'].min, fields['#w'].max, fields['#d'].min, fields['#d'].max, number().max], ['20', '600', '15', '90', '300'], 'wardrobe limits');
});

for (const width of [375, 1280]) {
    test(`${width}px: height and depth sliders also clamp overshoot to the exact boundary and cancel cleanly`, () => {
        const height = fixture();
        height.model.scene.wardrobes.push({ id: 2, name: 'Upper cabinet', x: 0, y: 230.8, z: 30, angle: 0,
            state: { ...createEditorState(platformPort), h: 60 }, chosen: nothingChosen() });
        const depth = fixture({ roomDepth: 60.8 });
        for (const [f, axis, requested, limit] of [[height, 'h', 300, 230.8], [depth, 'd', 90, 60.8]]) {
            const ui = controls(f), before = f.model.snapshot();
            ui.emit('#' + axis + '-range', 'input', requested);
            close(f.cabinet().state[axis], limit, axis + ' closes the remaining 8 mm');f.fits();
            ui.emit('#' + axis + '-range', 'pointercancel');ui.emit('#' + axis + '-range', 'blur');
            assert.equal(f.model.snapshot(), before);assert.equal(f.history.undoCount, 0);
        }
    });

    test(`${width}px: slider overshoot closes the last 8 mm exactly like the label resizer`, () => {
        const f = fixture({ x: -1.1, w: 215.2, roomWidth: 218.2 }), ui = controls(f);
        f.cabinet().state.secs[0] = [{ id: 'drawer', k: 'drawer', h: 22 }];
        const before = f.model.snapshot();
        ui.emit('#w-range', 'input', 217.4);
        close(f.cabinet().state.w, 217.4, 'last directly accepted slider value');
        for (const value of [225, 300, 600]) {
            ui.emit('#w-range', 'input', value);
            close(f.cabinet().state.w, 218.2, 'overshoot settles exactly on the walls');
            close(f.local().x, 0, 'both wall gaps close');f.fits();
        }
        const atWall = f.model.snapshot();
        ui.emit('#w-range', 'input', 215.2);
        assert.equal(f.model.snapshot(), before, 'returning to the gesture start restores fittings and pose');
        ui.emit('#w-range', 'input', 600);ui.emit('#w-range', 'change');
        assert.equal(f.model.snapshot(), atWall);assert.equal(f.history.undoCount, 1);
        f.model.restore(before);
        const labels = createTactileEdits({ studioCtx: platformPort, model: f.model, checkpoint() {} });
        labels.beginDimension('w');labels.previewDimension(600 - 215.2);labels.finish();
        assert.equal(f.model.snapshot(), atWall, 'slider and label use the same constraint and fitting behavior');
        f.history.undo();assert.equal(f.model.snapshot(), before);
    });

    test(`${width}px: numeric width/height controls resize at a wall and undo restores size and placement`, () => {
        const f = fixture({ x: -100 }), ui = controls(f), before = f.model.snapshot();
        ui.emit('#w', 'change', 260); ui.emit('#h', 'change', 250);
        assert.equal(f.cabinet().state.w, 260); assert.equal(f.cabinet().state.h, 250);
        close(f.local().x - 130, -200, 'the wall side remains fixed');
        assert.equal(ui.$('#w').value, 260); assert.equal(f.history.undoCount, 2); f.fits();
        f.history.undo(); f.history.undo(); assert.equal(f.model.snapshot(), before);
    });

    test(`${width}px: slider growth at a wall is continuous and commits one undo step`, () => {
        const f = fixture({ x: -100 }), ui = controls(f), before = f.model.snapshot();
        for (const value of [220, 240, 280]) {
            ui.emit('#w-range', 'input', value);
            assert.equal(f.cabinet().state.w, value);
            close(f.local().x - value / 2, -200, 'each preview keeps the touching face fixed');
            assert.equal(ui.selectionState.editingSize, 'w'); assert.equal(f.history.undoCount, 0); f.fits();
        }
        ui.emit('#w-range', 'change'); ui.emit('#w-range', 'blur');
        assert.equal(f.history.undoCount, 1); assert.equal(ui.selectionState.editingSize, false);
        f.history.undo(); assert.equal(f.model.snapshot(), before);
        f.history.redo(); assert.equal(f.cabinet().state.w, 280); f.fits();
    });

    test(`${width}px: canceling a resize restores the touching side, shape and fittings`, () => {
        const f = fixture({ x: -100 }), ui = controls(f);
        f.cabinet().state.secs[0] = [{ k: 'drawer', h: 22 }];
        const before = f.model.snapshot();
        ui.emit('#w-range', 'input', 260); ui.emit('#w-range', 'input', 280);
        ui.emit('#w-range', 'pointercancel'); ui.emit('#w-range', 'blur');
        assert.equal(f.model.snapshot(), before); assert.equal(f.history.undoCount, 0);
        assert.equal(ui.selectionState.editingSize, false); assert.equal(ui.$('#w-range').value, 200); f.fits();
    });
}
