import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { AUTO_ALIGN_CM, resolveAlignment } from '../../src/basics/domain/geometry/alignment';
import { axisGuide, autoGuideTranslation } from '../../src/kit/presentation/smart-guides';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { createTactileEdits } from '../../src/layout/application/commands/tactile-edits';
import { createStudio } from '../../src/design/domain/studio/studio-templates';
import { setOpeningSize } from '../../src/room/domain/studio-edit';
import { alignRoomField } from '../../src/room/presentation/room-field-alignment';
import { autoProfileValue, snapCorner, snapMove } from '../../src/room/presentation/surface-shape-snap';
import { createEditorGestures } from '../../src/editor/presentation/editor-gestures.js';
import type { Studio } from '../../src/design/domain/studio/studio';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';
import { worked } from '../helpers/worked';
import { editsOf } from '../helpers/edits';
const platformPort = studioContext(platformCatalog());
const platform = studioContext(platformCatalog());

const frame = (x: number, y: number) => ({ x, y, z: 0 });
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test('one millimetre is inclusive, submillimetres align, and neither zoom nor a prior lock widens the catch', () => {
    const target = { v: 100, label: 'target' };
    for (const d of [-.1, -.05, 0, .05, .1]) {
        assert.equal(resolveAlignment(100 + d, [target], { tolerance: AUTO_ALIGN_CM, lock: target, hold: 1 }), target);
        const guide = axisGuide('a', '', 'x', 100 + d, 100, [0, 80], frame);
        near(autoGuideTranslation([guide]).x, -d);
    }
    for (const d of [-.101, -.2, .101, .2]) {
        assert.equal(resolveAlignment(100 + d, [target], { tolerance: AUTO_ALIGN_CM, lock: target, hold: 1 }), null);
        near(autoGuideTranslation([axisGuide('a', '', 'x', 100 + d, 100, [0, 80], frame)]).x, 0);
    }
});

test('automatic corrections respect the active movement axes', () => {
    const x = axisGuide('x', '', 'x', 99.9, 100, [0, 80], frame);
    const y = axisGuide('y', '', 'y', 29.95, 30, [0, 80], frame);
    const d = autoGuideTranslation([x, y], ['x']); near(d.x, .1); near(d.y, 0); near(d.z, 0);
});

test('divider gap controls automatically match another shelf at 1 mm and release outside 1 mm', () => {
    const state = { ...createEditorState(platform), w: 200, h: 240, n: 2 }, geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => state);
    state.secs = [[], []];
    state.dividers = [{ i: 0, orientation: 'horizontal', x0: 0, x1: geometry.widths()[0]!, y: 100 },
        { i: 1, orientation: 'horizontal', x0: 0, x1: geometry.widths()[1]!, y: 120 }];
    state.dividers.forEach(d => { d.area = { x0: 0, x1: geometry.widths()[d.i]!, y0: 0, y1: geometry.ih() }; });
    const commands = createDesignCommands(PLATFORM_STUDIO, worked(() => state), {}, { fittings: undefined, items: platform, limits: platform.limits });
    commands.setDividerClearance(0, 'before', 119); near(state.dividers[0]!.y!, 120);
    commands.setDividerClearance(0, 'before', 118.9); near(state.dividers[0]!.y!, 119.8);
});

test('centred cabinet resizing closes a 1 mm side gap, but leaves a 1.5 mm gap and supports cancellation', () => {
    const state = { ...createEditorState(platform), w: 100, h: 200, n: 1 }, model = createEditorModel(platform, { wardrobes: [
        { id: 1, name: 'A', x: 0, y: 0, z: 0, angle: 0, state, chosen: nothingChosen() },
        { id: 2, name: 'B', x: 101, y: 0, z: 0, angle: 0, state: structuredClone(state), chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 3 });
    const edits = createTactileEdits({ studioCtx: platformPort, model, history: editsOf(model).history }), before = model.snapshot();
    edits.beginDimension('w'); near(edits.previewDimension(1.7)!, 101.7); near(edits.previewDimension(1.8)!, 102);
    near(edits.previewDimension(1.9)!, 102); near(edits.previewDimension(1.7)!, 101.7);
    edits.finish(true); assert.equal(model.snapshot(), before);
});

test('interior fitting pointer preview aligns a 1 mm gap, leaves larger gaps and supports Alt precision', () => {
    const state = { ...createEditorState(platform), w: 104, h: 200, n: 1, doors: 'none' as const };
    state.secs[0] = [{ k: 'drawer', h: 20, w: 30, x: 0, y: 20 }, { k: 'sdrawer', h: 20, w: 20, x: 31, y: 20 }];
    const model = createEditorModel(platform, { wardrobes: [{ id: 1, name: 'A', x: 0, y: 0, z: 0, angle: 0, state, chosen: { ...nothingChosen(), item: 0 } }], activeWardrobe: 1, nextWardrobeId: 2 });
    const geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => state), interactionState = { drag: { from: { i: 0, j: 0 }, offsetX: 0, offsetY: 0 } };
    const before = model.snapshot(), node = { hidden: true, innerHTML: '', classList: { toggle() {} } };
    const gestures = createEditorGestures({ studioCtx: PLATFORM_STUDIO, model, geometry, interactionState, cameraState: {}, camera: {}, picking: { frontPoint: (e: unknown) => e },
        dom: { $: () => node }, inspector: {}, resources: { cv: { style: {} } }, rendering: { holdOverlay() {}, clearPreview() {},
            updatePreviewOutlines() {}, drawClearances() {}, dropPreviewLabels() {} } } as never);
    for (const [x, altKey, expected] of [[.9, false, 1], [.8, false, .8], [.9, true, .9]] as const) {
        gestures.previewAt({ x: -52 + 1.8 + 15 + x, y: geometry.interiorFloor() + 30, altKey } as never);
        const plan = (interactionState as unknown as { previewPlan: { valid: boolean; layouts: { x0: number }[][]; index: number } }).previewPlan;
        assert.ok(plan.valid); near(plan.layouts[0]![plan.index]!.x0, expected);
    }
    assert.equal(model.snapshot(), before, 'preview remains reversible');
});

test('room height fields snap at 1 mm, ignore targets outside 1 mm, and skip blocked alignments', () => {
    const base = createStudio('bedroom'), wall = base.walls[0]!.id;
    const room = { ...base, openings: [
        { id: 'a', kind: 'window' as const, wall, offset: 100, width: 40, sill: 50, height: 60 },
        { id: 'b', kind: 'window' as const, wall, offset: 220, width: 40, sill: 50, height: 80 }] };
    const edit = (r: Studio, v: number) => setOpeningSize(r, 'a', { height: v });
    const run = (v: number, allowed = true) => alignRoomField(room, { kind: 'opening', id: 'a' }, 'height', v,
        edit, () => allowed)!.openings.find(o => o.id === 'a')!.height;
    near(run(79.9), 80); near(run(79.8), 79.8); near(run(79.9, false), 79.9);
});

test('profile pointer and typed edits catch at 10 mm at every zoom and do not pull from farther away', () => {
    const bounds = { minX: 0, maxX: 300, minY: 0, maxY: 260 }, room = { top: 260, from: 0, to: 300 };
    const points = [{ x: 20, y: 20 }, { x: 80, y: 20 }, { x: 80, y: 80 }, { x: 20, y: 80 }];
    for (const px of [.01, .1, 1, 10]) {
        near(snapCorner(points, 2, { x: 90, y: 259 }, bounds, room, px, .1).at.y, 260);
        near(snapCorner(points, 2, { x: 90, y: 258.9 }, bounds, room, px, .1).at.y, 258.9);
        near(snapMove(points, -19, 0, bounds, room, px, .1).dx, -20);
    }
    const edit = (v: number) => points.map(p => p.y === 80 ? { ...p, y: v } : p);
    near(autoProfileValue(259, edit, bounds, room), 260); near(autoProfileValue(258.9, edit, bounds, room), 258.9);
});

test('dragging catches within a few screen pixels, holds through the release and starts free', async () => {
    const { snapToleranceCm, snapArmed, INTERIOR_SNAP_CM, ROOM_SNAP_CM } = await import('../../src/basics/domain/geometry/alignment');
    near(snapToleranceCm(4), 2); near(snapToleranceCm(4, true), 3.5);
    near(snapToleranceCm(.1), ROOM_SNAP_CM); near(snapToleranceCm(.1, false, INTERIOR_SNAP_CM), INTERIOR_SNAP_CM);
    near(snapToleranceCm(1000), AUTO_ALIGN_CM); near(snapToleranceCm(0), AUTO_ALIGN_CM);
    const held = new Set<string>(), guide = (v: number) => axisGuide('a', '', 'x', v, 100, [0, 80], frame);
    near(autoGuideTranslation([guide(98.6)], ['x'], 1.5, held).x, 1.4); assert.ok(held.has('a'), 'a caught line is held');
    near(autoGuideTranslation([guide(102.2)], ['x'], 1.5, held).x, -2.2);
    near(autoGuideTranslation([guide(102.5)], ['x'], 1.5, held).x, 0); assert.equal(held.size, 0, 'beyond the hold it lets go');
    near(autoGuideTranslation([guide(101.6)], ['x'], 1.5, held).x, 0);
    const g: { left?: boolean } = {};
    assert.equal(snapArmed(g, .5, 1), false); assert.equal(snapArmed(g, 1.2, 1), true); assert.equal(snapArmed(g, 0, 1), true);
});

test('a wardrobe slid across the floor is offered sides, fronts and walls, never centres, levels or equal spacing', async () => {
    const { createSceneSmartGuides } = await import('../../src/layout/presentation/scene-smart-guides');
    const { cabinetSmartGuides } = createSceneSmartGuides({ studioCtx: PLATFORM_STUDIO });
    const state = { ...createEditorState(platform), w: 100, h: 200, n: 1 };
    const model = createEditorModel(platform, { wardrobes: [{ id: 1, name: 'A', x: 0, y: 0, z: 0, angle: 0, state, chosen: nothingChosen() },
        { id: 2, name: 'B', x: 103, y: 0, z: 1, angle: 0, state: structuredClone(state), chosen: nothingChosen() }], activeWardrobe: 2, nextWardrobeId: 3 });
    const guides = cabinetSmartGuides(model.scene, model.activeCabinet(), 'floor');
    assert.ok(guides.some(g => g.label === 'Side by side') && guides.some(g => g.label === 'Fronts aligned'));
    assert.ok(!guides.some(g => /Centres|Equal|level/i.test(g.label)), guides.map(g => g.label).join());
    assert.ok(guides.filter(g => g.id.startsWith('gap:')).every(g => g.quiet), 'contact is snapped to, drawn elsewhere');
});
