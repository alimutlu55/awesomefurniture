import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { createMeasurementPreview } from '../../src/layout/application/commands/measurement-preview';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { editsOf } from '../helpers/edits';
const platform = studioContext(platformCatalog());

function fixture() {
    const model = createEditorModel(platform), { history, told } = editsOf(model);
    return { model, history, told, edit: createMeasurementPreview({ model, history, studioCtx: platform }) };
}
test('shared item badge previews restore their origin, cancel exactly and commit one undo step', () => {
    const { model, history, edit } = fixture();
    model.activeCabinet().state.secs[0] = [{ k: 'drawer', h: 22 }];
    const ref = { kind: 'item-size', section: 0, index: 0, axis: 'h' } as const, before = model.snapshot();
    edit.begin(ref); assert.equal(edit.preview(8), 30); assert.equal(history.undoCount, 0);
    edit.preview(0); assert.equal(model.snapshot(), before);
    edit.preview(12); edit.finish(false); assert.equal(history.undoCount, 1);
    const after = model.snapshot(); history.undo(); assert.equal(model.snapshot(), before);
    history.redo(); assert.equal(model.snapshot(), after);
    edit.begin(ref); edit.preview(-5); edit.finish(true); assert.equal(model.snapshot(), after);
});
test('a badge that is only tapped tells nobody, so that it stays on the page for the click that opens it', () => {
    const { model, told, edit } = fixture();
    model.scene.studio = rectangleStudio(300, 250);
    const walled = model.snapshot();
    edit.begin({ kind: 'studio', selection: 'wall', id: 'w1', field: 'length' }); assert.equal(edit.finish(false), false);
    assert.deepEqual([told, model.snapshot()], [[], walled]);
});
test('item gap badges stop at valid positions and reject missing targets', () => {
    const { model, edit } = fixture();
    model.activeCabinet().state.secs[0] = [{ k: 'drawer', h: 22 }];
    const ref = { kind: 'item-gap', section: 0, index: 0, side: 'bottom' } as const;
    edit.begin(ref); assert.equal(edit.preview(20), 20); edit.finish(false);
    edit.begin(ref); assert.ok(edit.preview(1000)! < 1000); edit.finish(false);
    const rules = createWardrobeGeometry(PLATFORM_STUDIO, () => model.activeCabinet().state);
    assert.equal(rules.sectionLayoutValid(0), true);
    assert.equal(edit.read({ ...ref, index: 999 }), null);
});
test('shelf size and clearance use the same transaction and preserve fittings', () => {
    const { model, edit, history } = fixture(), state = model.activeCabinet().state;
    state.dividers = [{ i: 0, orientation: 'horizontal', x0: 0, x1: 100, y: 100, area: { x0: 0, x1: 196.4, y0: 0, y1: 218.4 } }];
    const size = { kind: 'board-size', index: 0, axis: 'w' } as const;
    edit.begin(size); assert.equal(edit.preview(-10), 90); edit.finish(false);
    const gap = { kind: 'board-gap', index: 0, side: 'before' } as const, old = edit.read(gap)!;
    edit.begin(gap); assert.equal(edit.preview(10), old + 10); edit.finish(false);
    assert.equal(history.undoCount, 2);
    assert.ok(createWardrobeGeometry(PLATFORM_STUDIO, () => model.activeCabinet().state).dividerValid(model.activeCabinet().state.dividers[0]!, 0));
});
test('wall badge works with an empty Studio, including cancel and undo', () => {
    const { model, edit, history } = fixture();
    model.scene.studio = rectangleStudio(300, 250); model.scene.wardrobes = []; model.scene.activeWardrobe = 0;
    const ref = { kind: 'studio', selection: 'wall', id: 'w1', field: 'length' } as const;
    const before = model.snapshot(), start = edit.read(ref)!;
    edit.begin(ref); assert.equal(edit.preview(20), start + 20); edit.finish(true); assert.equal(model.snapshot(), before);
    edit.begin(ref); assert.equal(edit.preview(-20), start - 20); edit.finish(false);
    assert.equal(history.undoCount, 1); history.undo(); assert.equal(model.snapshot(), before);
});
test('opening badges share width and wall-clearance validation without overlapping room ends', async () => {
    const { addOpening } = await import('../../src/room/domain/studio-edit');
    const { model, edit } = fixture();
    model.scene.wardrobes = []; model.scene.activeWardrobe = 0;
    model.scene.studio = addOpening(rectangleStudio(300, 250), 'w1', 'door')!;
    const id = model.scene.studio.openings[0]!.id;
    const width = { kind: 'studio', selection: 'opening', id, field: 'width' } as const, start = edit.read(width)!;
    edit.begin(width); assert.equal(edit.preview(10), start + 10); edit.finish(false);
    const gap = { ...width, field: 'left' };
    edit.begin(gap); assert.ok(edit.preview(1000)! < 300); edit.finish(false);
    const right = edit.read({ ...width, field: 'right' })!; assert.ok(right >= 0);
});
test('ceiling height badge retains physical validation and cancellation', async () => {
    const { addCeiling } = await import('../../src/room/domain/studio-ceiling');
    const { model, edit, history } = fixture();
    model.scene.wardrobes = []; model.scene.activeWardrobe = 0;
    model.scene.studio = addCeiling(rectangleStudio(300, 250), 'w1', 'slope')!;
    assert.ok(model.scene.studio);
    const id = model.scene.studio.ceilings![0]!.id, ref = { kind: 'studio', selection: 'ceiling', id, field: 'p0' } as const;
    const before = model.snapshot(), start = edit.read(ref)!;
    edit.begin(ref); assert.equal(edit.preview(-10), start - 10); edit.finish(true); assert.equal(model.snapshot(), before);
    edit.begin(ref); assert.equal(edit.preview(-10), start - 10); edit.finish(false); assert.equal(history.undoCount, 1);
    history.undo(); assert.equal(model.snapshot(), before);
});
test('reach badge edits the project max reach, stops at its limits and cancels without a checkpoint', () => {
    const { model, edit, history } = fixture(), ref = { kind: 'reach' } as const;
    assert.equal(edit.read(ref), null, 'no max reach set: nothing to edit');
    model.scene.maxReach = 185;
    const before = model.snapshot();
    edit.begin(ref); assert.equal(edit.preview(1000), 250); edit.finish(true);
    assert.equal(model.snapshot(), before); assert.equal(history.undoCount, 0);
    edit.begin(ref); assert.equal(edit.preview(-500), 100); edit.preview(15); edit.finish(false);
    assert.equal(model.scene.maxReach, 200); assert.equal(model.activeCabinet().state.profile.reachStd, 200); assert.equal(history.undoCount, 1);
});
