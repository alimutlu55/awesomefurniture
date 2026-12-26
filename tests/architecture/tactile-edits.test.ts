import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { createTactileEdits } from '../../src/layout/application/commands/tactile-edits';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { createCabinetGeometry } from '../../src/layout/domain/geometry/cabinet-geometry';
import { studioObstacles } from '../../src/layout/domain/pieces/room-things';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry';
import { createAccordionShelves } from '../../src/furniture/application/commands/accordion-shelves';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { editsOf } from '../helpers/edits';
const { changeAccordionShelf } = createAccordionShelves({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());
const platform = studioContext(platformCatalog());

function fixture() {
    const model = createEditorModel(platform), { history, told } = editsOf(model);
    return { model, history, told, edits: createTactileEdits({ studioCtx: platformPort, model, history }) };
}
test('dimension scrubbing previews live, reverses without drift, commits once and cancels atomically', () => {
    const { model, history, edits } = fixture(), before = model.snapshot();
    edits.beginDimension('w'); assert.equal(edits.previewDimension(20), 220); assert.equal(history.undoCount, 0);
    edits.previewDimension(0); assert.equal(model.snapshot(), before);
    edits.previewDimension(35); assert.equal(edits.finish(), true); assert.equal(history.undoCount, 1);
    const after = model.snapshot(); history.undo(); assert.equal(model.snapshot(), before);
    history.redo(); assert.equal(model.snapshot(), after);
    edits.beginDimension('d'); edits.previewDimension(15); edits.finish(true); assert.equal(model.snapshot(), after);
    assert.equal(history.undoCount, 1);
});
test('a size that is only tapped tells nobody, so that it stays on the page for the click that opens it', () => {
    const { told, edits } = fixture();
    edits.beginDimension('w'); assert.equal(edits.finish(), false); assert.deepEqual(told, []);
});
test('scrubbing stops at a studio wall and stays there instead of resetting to the original width', () => {
    const f = fixture(); f.model.scene.studio = rectangleStudio(220, 115);
    f.model.scene.wardrobes = []; f.model.scene.activeWardrobe = 0;
    assert.ok(createSceneCommands(() => f.model.scene, { studioCtx: platformPort }).addCabinet(false, undefined, 'w1', { w: 200, from: 10 }));
    f.edits.beginDimension('w'); const value = f.edits.previewDimension(100)!;
    assert.ok(value > 200 && value <= 220);
    assert.equal(f.edits.previewDimension(200), value);
    const collision = createCabinetGeometry(PLATFORM_STUDIO, () => f.model.scene.wardrobes, () => studioObstacles(PLATFORM_STUDIO, f.model.scene.studio));
    assert.equal(collision.cabinetCollides(f.model.activeCabinet()), false); f.edits.finish();
    assert.equal(f.history.undoCount, 1);
});
test('each stepped height badge grows its matching rear while the other edge retains its height', () => {
    const f = fixture(), state = f.model.activeCabinet().state;
    state.shape = { template: 'sloped', top: [{ x: 0, y: 205 }, { x: 200, y: 141 }], back: [210, 150] }; state.h = 210;
    f.edits.beginDimension('h-right'); assert.equal(f.edits.previewDimension(10), 151); f.edits.finish();
    const shape = f.model.activeCabinet().state.shape!;
    assert.deepEqual(shape.top.map(p => p.y), [205, 151]); assert.deepEqual(shape.back, [210, 151]);
    f.edits.beginDimension('h-right'); assert.equal(f.edits.previewDimension(-20), 131); f.edits.finish();
    assert.deepEqual(f.model.activeCabinet().state.shape!.back, [210, 131], 'lowering a badge follows the same rear rule');
});
test('accordion adds several valid shelves, reverses, cancels and records the whole gesture once', () => {
    const f = fixture(), before = f.model.snapshot();
    f.edits.beginShelves(0, 80, 110); assert.equal(f.edits.previewShelves(3), 3);
    assert.equal(f.model.activeCabinet().state.dividers.length, 3); assert.equal(f.history.undoCount, 0);
    const rules = createWardrobeGeometry(PLATFORM_STUDIO, () => f.model.activeCabinet().state);
    assert.ok(f.model.activeCabinet().state.dividers.every((d, k) => rules.dividerValid(d, k)));
    f.edits.previewShelves(0); assert.equal(f.model.snapshot(), before);
    f.edits.previewShelves(2); f.edits.finish(); assert.equal(f.history.undoCount, 1);
    const after = f.model.snapshot(); f.history.undo(); assert.equal(f.model.snapshot(), before);
    f.history.redo(); assert.equal(f.model.snapshot(), after);
    f.edits.beginShelves(0, 80, 110); assert.equal(f.edits.previewShelves(-1), -1);
    f.edits.finish(true); assert.equal(f.model.snapshot(), after);
});
test('shelf edits preserve other sections, fittings and their positions, and stop below sloped ceilings', () => {
    const f = fixture(), state = f.model.activeCabinet().state;
    state.n = 2; state.wt = [1, 1, 1, 1, 1, 1]; state.secs[0] = [{ k: 'shelf', h: 45 }];
    state.shape = { template: 'sloped', top: [{ x: 0, y: 180 }, { x: 200, y: 80 }] }; state.h = 180;
    const items = structuredClone(state.secs), rules = createWardrobeGeometry(PLATFORM_STUDIO, () => state), layout = JSON.stringify(rules.computeLayout(0));
    for (let n = 0; n < 10; n++) changeAccordionShelf(f.model.activeCabinet(), 0, 30, 100, 1);
    assert.deepEqual(state.secs, items); assert.equal(JSON.stringify(rules.computeLayout(0)), layout);
    assert.ok(state.dividers.every((d, k) => d.i === 0 && rules.dividerValid(d, k)));
    assert.equal(changeAccordionShelf(f.model.activeCabinet(), 1, 500, 100, 1), false);
});
test('an accordion in another visible wardrobe edits that wardrobe and undo restores the previous selection', () => {
    const f = fixture(), second = structuredClone(f.model.activeCabinet()); second.id = 2; second.x = 250;
    f.model.scene.wardrobes.push(second); const before = f.model.snapshot();
    f.edits.beginShelves(0, 50, 100, 2); f.edits.previewShelves(2); f.edits.finish();
    assert.equal(f.model.scene.wardrobes[0]!.state.dividers.length, 0);
    assert.equal(f.model.scene.wardrobes[1]!.state.dividers.length, 2);
    assert.equal(f.model.scene.activeWardrobe, 2);
    f.history.undo(); assert.equal(f.model.snapshot(), before);
    f.edits.beginShelves(0, 50, 100, 2); f.edits.previewShelves(1); f.edits.finish(true);
    assert.equal(f.model.snapshot(), before);
    f.edits.beginShelves(0, 50, 100, 2); assert.equal(f.edits.finish(), false);
    assert.equal(f.model.snapshot(), before); assert.equal(f.history.undoCount, 0);
});
test('cabinet exact entry preserves tenths for overall dimensions and shaped edges', () => {
    const f = fixture();
    f.edits.beginDimension('w'); assert.equal(f.edits.previewDimension(11.5), 211.5); f.edits.finish();
    f.edits.beginDimension('h-left'); assert.equal(f.edits.previewDimension(-2.3), 227.7); f.edits.finish();
    f.history.undo(); assert.equal(f.model.activeCabinet().state.h, 230);
});
