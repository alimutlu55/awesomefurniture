const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createEditorModel } = require('../src/ideas/application/projects/session-start.ts');
const { createSceneCommands } = require('../src/layout/application/commands/scene-commands.ts');
const { startingScene } = require('../src/editing/application/projects/editor-scene.ts');
const { createSceneHistory } = require('../src/editing/application/history/scene-history.ts');
const { createStudio } = require('../src/design/domain/studio/studio-templates.ts');
const { addCeiling } = require('../src/room/domain/studio-ceiling.ts');
const { studioContext } = require('../src/catalogue/domain/studio-context.ts');
const { platformCatalog } = require('../src/setup/domain/platform-catalog.ts');
const platform = studioContext(platformCatalog());
const platformPort = studioContext(platformCatalog());

test('Reset everything restores the starting scene and Undo restores the complete previous design', () => {
    const model = createEditorModel(platform);
    model.scene.studio = addCeiling(createStudio('bedroom'), 'w1', 'slope');
    const cabinet = structuredClone(model.activeCabinet());
    cabinet.id = 2; cabinet.name = 'Custom wardrobe'; cabinet.x = 250;
    cabinet.state.fin = 'Walnut'; cabinet.state.w = 120; cabinet.state.doors = 'hinged';
    model.scene.wardrobes.push(cabinet);
    model.scene.activeWardrobe = 2; model.scene.nextWardrobeId = 3;
    const before = model.snapshot();
    const history = createSceneHistory(model.snapshot, model.restore);
    const commands = createSceneCommands(() => model.scene, { studioCtx: platformPort, checkpoint: () => history.checkpoint() });
    commands.resetScene();
    assert.deepEqual(model.scene, startingScene());
    assert.equal(history.undoCount, 1);
    assert.ok(history.undo());
    assert.equal(model.snapshot(), before);
    assert.ok(history.redo());
    assert.deepEqual(model.scene, startingScene());
    assert.equal(model.scene.wardrobes.length, 0);
});

test('Reset everything also restores the starting wall from an empty room', () => {
    const model = createEditorModel(platform, { studio: createStudio('bedroom'), wardrobes: [], activeWardrobe: 0, nextWardrobeId: 8 });
    createSceneCommands(() => model.scene, { studioCtx: platformPort }).resetScene();
    assert.deepEqual(model.scene, startingScene());
});
