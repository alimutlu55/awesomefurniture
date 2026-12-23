const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createEditorModel } = require('../src/ideas/application/projects/session-start.ts');
const { createEditorState } = require('../src/furniture/application/projects/editor-state.ts');
const { createDesignCommands } = require('../src/planner/application/commands/design-commands.ts');
const { createWardrobeGeometry } = require('../src/furniture/domain/geometry/wardrobe-geometry.js');
const { createItemResize } = require('../src/editor/presentation/item-resize.js');
const { bindSizeSlider, syncSizeRange } = require('../src/kit/presentation/size-control.ts');
const { editsOf } = require('./helpers/edits.ts');
const { MODS } = require('../src/furniture/domain/wardrobe/catalog.js');
const { nothingChosen } = require('../src/editing/application/projects/editor-scene.ts');

const { studioContext } = require('../src/catalogue/domain/studio-context.ts');
const { platformCatalog } = require('../src/setup/domain/platform-catalog.ts');
const platform = studioContext(platformCatalog());
function fixture(kind = 'drawer') {
    const state = { ...createEditorState(platform), w: 123.6, n: 1, doors: 'none' };
    state.secs[0] = [{ k: kind, h: MODS[kind].h, x: 30, y: 0, w: 60 }, { k: 'drawer', h: 22, x: 0, y: 0, w: 30 }];
    const model = createEditorModel(platform, { wardrobes: [{ id: 1, name: 'W', x: 0, z: 0, y: 0, angle: 0, state, chosen: { ...nothingChosen(), item: 0 } }], activeWardrobe: 1, nextWardrobeId: 2 });
    const geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => model.activeCabinet().state), commands = createDesignCommands(PLATFORM_STUDIO, () => model.activeCabinet(), {}, { fittings: undefined, items: platform, limits: platform.limits });
    const { history, changes, steps: checkpoints } = editsOf(model);
    const resize = createItemResize({ studioCtx: PLATFORM_STUDIO, model, history, changes, geometry, commands, inspector: { itemUI() {} }, shellState: { G: {} } });
    const range = { min: '25', max: '90', value: '60', step: '.1', get valueAsNumber() { return Number(this.value); }, handlers: {} };
    const show = () => {
        const g = geometry.itemGeom(0, 0), edge = geometry.widthEdgeFor(g);
        const max = geometry.itemEdgeSize(g, edge, edge === 'left' ? -Infinity : Infinity, geometry.resizeObstacles(0), 0, geometry.itemMinW(state.secs[0][0]), 15, 200).w;
        syncSizeRange(range, '25', String(max), String(g.w));
    };
    changes.listen(show);
    bindSizeSlider({ range, history, changes, lifetime: { listen: (el, event, fn) => el.handlers[event] = fn },
        preview: value => resize.setManualItemSize('right', value, false) });
    const emit = (event, value) => { if (value !== undefined) range.value = String(value); range.handlers[event](); };
    return { model, geometry, range, emit, checkpoints };
}

for (const kind of ['drawer', 'sdrawer', 'shelf', 'basket']) test(`${kind}: reversing the Size slider preserves its original anchor and contents`, () => {
    const f = fixture(kind), before = f.model.snapshot();
    f.emit('pointerdown');
    for (const width of [75, 90, 80, 60]) {
        f.emit('input', width);
        assert.equal(f.geometry.itemGeom(0, 0).w, width);
        assert.equal(f.geometry.itemGeom(0, 0).gapL, 30, 'reaching the right side cannot switch the resize anchor');
        assert.equal(f.range.max, '90', 'track scale stays fixed even when the preferred edge changes');
        assert.equal(Number(f.range.value), width);
    }
    f.emit('pointerup'); f.emit('change'); f.emit('blur');
    assert.equal(f.model.snapshot(), before); assert.equal(f.checkpoints.length, 0);
    f.emit('input', 75); f.emit('pointerup'); f.emit('change');
    assert.equal(f.checkpoints.length, 1);
    f.model.restore(f.checkpoints[0]); assert.equal(f.model.snapshot(), before);
});

for (const ending of ['pointercancel', 'lostpointercapture']) test(`${ending} restores the original slider geometry and leaves the next gesture usable`, () => {
    const f = fixture(), before = f.model.snapshot();
    f.emit('pointerdown'); f.emit('input', 90); f.emit(ending); f.emit('blur');
    assert.equal(f.model.snapshot(), before); assert.equal(f.range.value, '60'); assert.equal(f.checkpoints.length, 0);
    f.emit('pointerdown'); f.emit('input', 80); f.emit('pointerup');
    assert.equal(f.geometry.itemGeom(0, 0).w, 80); assert.equal(f.checkpoints.length, 1);
});

test('a stationary slider press finishes even when no input or change event is emitted', () => {
    const f = fixture(), before = f.model.snapshot();
    f.emit('pointerdown'); f.emit('pointerup');
    f.emit('input', 75); f.emit('pointerup');
    assert.equal(f.checkpoints.length, 1); assert.equal(f.checkpoints[0], before);
});
