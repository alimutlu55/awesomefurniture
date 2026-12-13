const { test } = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');
const { placeSpaceAddButton } = require('../src/presentation/viewport/space-add-button.js');

// The Add fitting pill on the chosen space stands in front of the piece. Where a shut door covers its space, a tap there
// means the door: the pill shows only while no shut front covers where it sits, and comes back as the doors open. (With
// shelf boards behind a kitchen door a space is small, and the pill came up under the finger that chose the piece, so the
// next tap on the door opened Add fitting instead of choosing the door.)
function placed(covered) {
    const labels = { children: [], appendChild(el) { this.children.push(el); } };
    const document = { createElement: () => ({ setAttribute() {}, className: '', innerHTML: '' }) };
    const space = { x0: 0, x1: 56.4, y0: 9.8, y1: 34.1, w: 56.4, h: 24.3 };
    const geometry = { sectionSpaceMeasurements: () => space, sectionSpaces: () => [space], spaceCentre: () => ({ x: 28.2, y: 22 }), ceilingIn: () => 100 };
    const renderState = { labs: [], Gr: new THREE.Group() };
    placeSpaceAddButton({ dom: { $: () => labels, document }, geometry, getRenderDesign: () => ({ space: null }), inspector: { openPillMenu() {} },
        renderState, V: THREE.Vector3, covered, seam: .3, i: 0, x: -28.2, d: 58, iy: 9.8 });
    assert.equal(renderState.labs.length, 1, 'the pill is placed');
    return renderState.labs[0];
}

test('the Add fitting pill hides where a shut front covers its space, and shows as the doors open', () => {
    let shut = true;
    const asked = [];
    const pill = placed((x, y) => { asked.push([x, y]); return shut; });
    assert.equal(pill.visible, false, 'behind a shut door: hidden, so a tap there chooses the door');
    assert.deepEqual(asked[0], [0, 22], 'asked at the pill\'s own point on the front');
    shut = false;
    assert.notEqual(pill.visible, false, 'the doors opened: the pill is back');
});

test('the Add fitting pill shows on a space no front covers', () => {
    // The label layout shows a label unless it says `visible: false` (label-layout.js).
    assert.notEqual(placed(() => false).visible, false);
});

test('the Add fitting pill on the gap between a pair of shut leaves hides; with one leaf open it shows', () => {
    // The pill sits at x 0, where a pair of leaves meets a 3 mm reveal apart: the gap itself is covered by neither.
    let rightOpen = false;
    const pill = placed(x => Math.abs(x) > .15 && (x < 0 || !rightOpen));
    assert.equal(pill.visible, false, 'both leaves shut: hidden');
    rightOpen = true;
    assert.notEqual(pill.visible, false, 'the right leaf open: what is behind it is in reach, the pill shows');
});
