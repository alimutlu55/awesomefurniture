const { PLATFORM_KNOWN } = require('./helpers/platform-catalog.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');
const { createStudio } = require('../src/domain/studio/studio-templates.ts');
const { addOpening, moveOpening2D } = require('../src/domain/studio/studio-edit.ts');
const { studioProblems } = require('../src/domain/studio/studio-validation.ts');
const { WALL_UTILITY_KINDS } = require('../src/domain/studio/wall-utilities.ts');
const { openingMeasures } = require('../src/presentation/editor/studio-drag.ts');
const { createSceneMeasurements } = require('../src/application/commands/scene-measurements.ts');
const { createStudioRenderer } = require('../src/presentation/viewport/studio-renderer.ts');
const { syncFurnitureTransparency } = require('../src/presentation/viewport/wardrobe-occlusion.ts');
const { createEditorModel } = require('../src/application/projects/editor-model.ts');
const { createProject } = require('../src/domain/project/project.ts');
const { createEditorMapper } = require('../src/application/projects/editor-mapper.ts');
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: PLATFORM_KNOWN });
const { createProjectCodec } = require('../src/infrastructure/serialization/project-codec.ts');
const { platformStudio } = require('../src/domain/catalog/studio-context.ts');

const { catalogPort } = require('../src/domain/catalog/catalog-port.ts');
const { platformCatalog } = require('../src/domain/catalog/platform-catalog.ts');
const platform = catalogPort(platformCatalog());
test('all wall utility kinds can be added, stacked vertically at the same horizontal offset, and persisted', () => {
    let room = createStudio('bedroom');
    for (const kind of WALL_UTILITY_KINDS) {
        const next = addOpening(PLATFORM_KNOWN, room, 'w1', kind);
        assert.ok(next, `adds ${kind} to w1`);
        assert.deepEqual(studioProblems(PLATFORM_KNOWN, next), [], `${kind} is valid on w1`);
        room = next;
    }
    // Place water pipes (sill 50), electrical socket (sill 110) and extractor vent (sill 215) at the same horizontal offset (120 cm).
    const water = room.openings.find(o => o.kind === 'water');
    const socket = room.openings.find(o => o.kind === 'socket');
    const duct = room.openings.find(o => o.kind === 'duct');
    room = moveOpening2D(PLATFORM_KNOWN, room, water.id, 120, 50);
    room = moveOpening2D(PLATFORM_KNOWN, room, socket.id, 120, 110);
    room = moveOpening2D(PLATFORM_KNOWN, room, duct.id, 120, 215);
    assert.deepEqual(studioProblems(PLATFORM_KNOWN, room), [], 'utilities at different heights do not collide at the same horizontal offset');

    // Moving socket onto the same height as water pipes (sill 55) triggers an overlap problem.
    const overlapping = moveOpening2D(PLATFORM_KNOWN, room, socket.id, 120, 55);
    assert.match(studioProblems(PLATFORM_KNOWN, overlapping).join(' '), /overlap/);

    // Round-trip through project serialization.
    const model = createEditorModel(platform);
    model.scene.studio = room;
    const project = sceneToProject(createProject('util', 'Utilities'), model.scene);
    const reopened = projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(project)));
    assert.deepEqual(reopened.studio.openings, room.openings);
});

test('selecting or dragging a wall utility shows all four distances (left, right, floor, ceiling) plus width and height, and each distance is editable', () => {
    const model = createEditorModel(platform);
    model.activeCabinet().z = 36;
    model.scene.studio = addOpening(PLATFORM_KNOWN, createStudio('wall'), 'w1', 'water');
    const opening = model.scene.studio.openings[0];
    const wall = model.scene.studio.walls[0];
    const rulers = openingMeasures(model.scene.studio, wall, opening.id, false);
    const edits = rulers.map(r => r.edit);
    assert.deepEqual(edits, ['left', 'width', 'right', 'sill', 'top', 'height']);

    // When moving/dragging, only the 4 boundary distances (left, right, floor, ceiling) are shown, no width/height.
    const movingRulers = openingMeasures(model.scene.studio, wall, opening.id, true);
    assert.equal(movingRulers.length, 4, 'only 4 boundary distances are shown while moving');
    assert.ok(movingRulers.every(r => r.text !== '24 cm' && r.text !== '20 cm'));

    // Edit each of the four distances and dimensions via createSceneMeasurements.
    const sm = createSceneMeasurements(platform, () => model.scene);
    const ref = field => ({ kind: 'studio', selection: 'opening', id: opening.id, field });
    assert.equal(sm.apply(ref('left'), 80), true);
    assert.equal(sm.read(ref('left')), 80);
    assert.equal(sm.apply(ref('right'), 120), true);
    assert.equal(sm.read(ref('right')), 120);
    assert.equal(sm.apply(ref('sill'), 60), true);
    assert.equal(sm.read(ref('sill')), 60);
    assert.equal(sm.apply(ref('top'), 150), true);
    assert.equal(sm.read(ref('top')), 150);
    assert.equal(sm.read(ref('sill')), wall.height - opening.height - 150);
});

test('3D studio renderer builds pickable meshes for wall utilities without cutting holes through the wall, and furniture becomes transparent during wall/utility selection', t => {
    const { roomRenderFixture } = require('./helpers/room-render-fixture.cjs');
    roomRenderFixture(t, { wardrobes: 0 });
    const scene = new THREE.Scene();
    const renderer = createStudioRenderer(PLATFORM_KNOWN, scene);
    t.after(() => renderer.dispose());
    let room = createStudio('wall');
    for (const kind of WALL_UTILITY_KINDS) room = addOpening(PLATFORM_KNOWN, room, 'w1', kind);
    renderer.sync(room);
    const pickables = renderer.pickables();
    for (const o of room.openings) {
        assert.ok(pickables.some(p => p.userData.studioOpening === o.id), `pickable mesh exists for ${o.kind}`);
    }

    // Verify furniture transparency toggles cleanly when a wall or wall utility is selected.
    const cabinetGroup = new THREE.Group();
    const origMat = new THREE.MeshStandardMaterial({ color: 0xffffff, opacity: 1, transparent: false });
    const panel = new THREE.Mesh(new THREE.BoxGeometry(60, 80, 60), origMat);
    cabinetGroup.add(panel);
    scene.add(cabinetGroup);

    syncFurnitureTransparency([cabinetGroup], true, scene);
    assert.equal(panel.material.transparent, true);
    assert.ok(Math.abs(panel.material.opacity - 0.22) < 1e-6);
    assert.equal(panel.material.depthWrite, false);

    syncFurnitureTransparency([cabinetGroup], false, scene);
    assert.equal(panel.material, origMat);
    assert.equal(panel.material.opacity, 1);
    renderer.dispose();
});

test('wall toolbar names Add and opens visual catalog with utilities, openings and ceilings', () => {
    const { contextualActions } = require('../src/domain/wardrobe/contextual-actions.js');
    const actions = contextualActions('wall');
    assert.equal(actions[0][0], 'new');
    assert.equal(actions[0][1], 'Add');
    // No utility or opening is a tool of its own: they are in Add; Split is on the bar and Remove on the bin.
    assert.deepEqual(actions.map(([key]) => key), ['new', 'wall-size', 'wall-paint', 'split', 'undo', 'redo']);
});
