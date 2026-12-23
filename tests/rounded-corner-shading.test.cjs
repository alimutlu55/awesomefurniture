const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');
const { roomRenderFixture } = require('./helpers/room-render-fixture.cjs');
const { createCornerChanges } = require('../src/furniture/application/commands/corner-commands.ts');
const { cornerChange } = createCornerChanges({ studioCtx: PLATFORM_STUDIO });
const { withMethod } = require('../src/furniture/domain/construction/piece-methods.ts');
const { resolveShape, outerPolyline } = require('../src/furniture/domain/wardrobe/shape/wardrobe-shape.ts');
const { outerBottomPolyline } = require('../src/furniture/domain/wardrobe/shape/bottom-profile.ts');
const { pieceSidesFrom } = require('../src/furniture/domain/make/method-parts.ts');
const { wardrobePanelThickness } = require('../src/furniture/domain/wardrobe/carcass.ts');
const { studioContext } = require('../src/catalogue/domain/studio-context.ts');
const { platformCatalog } = require('../src/setup/domain/platform-catalog.ts');

const port = studioContext(platformCatalog());

const inside = (poly, x, y) => {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i], b = poly[j];
        if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) hit = !hit;
    }
    return hit;
};

/** A bay's painted back shading (a contact shadow in its corners) and its hit box, rendered on a rounded piece: every
 * point of them seen from the front that lies outside the piece's outline, curves and all. */
function drawnOutsideThePiece(t, change, legs = false) {
    const f = roomRenderFixture(t), state = f.model.activeCabinet().state;
    const plain = { ...state, shape: undefined, h: 200 };
    const rounded = cornerChange(legs ? withMethod(plain, 'base', 'legs') : plain, change);
    assert.ok('design' in rounded, rounded.refusal);
    Object.assign(state, rounded.design, { shape: undefined });
    f.renderer.build();
    const design = f.model.activeCabinet().state, half = design.w / 2;
    const outline = [...outerBottomPolyline(PLATFORM_STUDIO, design, pieceSidesFrom(design), 0, design.w),
        ...outerPolyline(resolveShape(PLATFORM_STUDIO, design), 0, design.w, wardrobePanelThickness(PLATFORM_STUDIO, design)).reverse()];
    const group = f.renderState.Gr, shading = [];
    group.traverse(o => { if (o.isMesh && o.material?.map && o.material.polygonOffset) shading.push(o); });
    assert.ok(shading.length > 0 && f.renderState.hits.length > 0, 'the shading and the hit box are drawn');
    const outside = [];
    for (const [what, meshes] of [['shading', shading], ['hit box', f.renderState.hits]]) for (const mesh of meshes) {
        mesh.updateMatrixWorld(true);
        const toGroup = new THREE.Matrix4().copy(group.matrixWorld).invert().multiply(mesh.matrixWorld);
        const pos = mesh.geometry.getAttribute('position'), v = new THREE.Vector3();
        for (let k = 0; k < pos.count; k++) {
            v.fromBufferAttribute(pos, k).applyMatrix4(toGroup);
            if (!inside(outline, v.x + half, v.y)) outside.push(`${what} at ${(v.x + half).toFixed(1)}, ${v.y.toFixed(1)}`);
        }
    }
    return [...new Set(outside)];
}

test('rounded top corners: no square shading or hit box shows behind the curve', t => {
    assert.deepEqual(drawnOutsideThePiece(t, { topLeft: true, topRight: true, curve: 'arc', r: 20 }), []);
});

test('rounded corners on legs: nothing square shows past the top or the bottom curves', t => {
    assert.deepEqual(drawnOutsideThePiece(t, { topLeft: true, topRight: true, bottomLeft: true, bottomRight: true, curve: 'parabola', r: 20 }, true), []);
});
