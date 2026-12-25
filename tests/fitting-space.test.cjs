const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { roomRenderFixture } = require('./helpers/room-render-fixture.cjs');
const { createWardrobeGeometry } = require('../src/furniture/domain/geometry/wardrobe-geometry.js');
const { createDesignCommands } = require('../src/planner/application/commands/design-commands.ts');
const { createAddSuggestions } = require('../src/editor/presentation/add-suggestions.js');

// Fittings are added from the Fittings panel alone: no button for it stands on the furniture. The panel offers what goes in
// the space that was tapped, and without one in the highest space of the section that something can stand in.
function fixture(t, width, wardrobes = 1) {
    const f = roomRenderFixture(t, { width, wardrobes });
    const state = () => f.model.activeCabinet().state, chosen = () => f.model.activeCabinet().chosen;
    f.inspector.inside = () => f.selectionState.deep || chosen().item >= 0;
    f.selectionState.change({ room: null, focusOn: true });
    const geometry = createWardrobeGeometry(PLATFORM_STUDIO, state);
    const commands = createDesignCommands(PLATFORM_STUDIO, f.model.activeCabinet, {}, { fittings: undefined, items: PLATFORM_STUDIO, limits: PLATFORM_STUDIO.limits });
    const offered = () => createAddSuggestions(PLATFORM_STUDIO, f.model.activeCabinet, geometry, () => true).addSuggestions().list.filter(card => card.fit).map(card => card.k);
    return { ...f, state, chosen, geometry, commands, offered };
}

for (const width of [375, 1280]) {
    test(`${width}px: no button stands on the space of a chosen piece, whole or inside it`, t => {
        const f = fixture(t, width);
        for (const deep of [false, true]) {
            f.selectionState.change({ deep });
            f.renderer.build();
            assert.ok(f.nodes.labels.children.length > 0, 'its sizes and handles are there');
            assert.deepEqual(f.nodes.labels.children.filter(el => /Add fitting/.test(el.innerHTML + el.getAttribute('aria-label'))), []);
        }
    });
}

test('with nothing tapped, a strip under a sloped top does not stop fittings from being offered and added', t => {
    const f = fixture(t, 1280), highest = f.geometry.sectionSpaces(0).sort((a, b) => b.y1 - a.y1)[0];
    assert.ok(highest.h < 15, 'the highest space is a strip');
    assert.equal(f.chosen().space, null);
    assert.ok(f.geometry.sectionSpaceMeasurements(0, null).h >= 15);
    assert.ok(f.offered().includes('drawer'));
    f.commands.addMod('drawer');
    assert.equal(f.state().secs[0].length, 1);
    assert.equal(f.geometry.sectionLayoutValid(0), true, 'it clears the slope');
});

test('a tap on the frame, where no space is, counts as none', t => {
    const f = fixture(t, 1280);
    for (const point of [{ i: 0, x: -1, y: 100 }, { i: 0, x: 50, y: f.state().h }]) {
        assert.ok(f.geometry.sectionSpaceMeasurements(0, point).h >= 15);
    }
});

test('a section with less than 15 cm free answers with what is left', t => {
    const f = fixture(t, 1280);
    f.model.scene.studio = null; f.state().shape = undefined;
    const space = f.geometry.sectionSpaceMeasurements(0);
    f.state().secs[0] = [{ k: 'drawer', h: space.h - 10, x: 0, y: 0, w: space.w }];
    const left = f.geometry.sectionSpaceMeasurements(0).h;
    assert.ok(left > 0 && left < 15);
});

test('a fitting goes into the chosen section of the chosen piece alone', t => {
    const f = fixture(t, 1280, 2);
    f.commands.changeSections(1); f.selectionState.change({ inside: { bay: 1 } });
    f.commands.addMod('drawer');
    assert.deepEqual(f.state().secs.slice(0, 2).map(items => items.length), [0, 1]);
    assert.equal(f.geometry.sectionLayoutValid(1), true, 'the added fitting clears the slope');
    assert.equal(f.model.scene.wardrobes[1].state.secs[0].length, 0);
});
