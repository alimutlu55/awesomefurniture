const { test } = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');
const { createScenePicking } = require('../src/view-3d/presentation/scene-picking.js');
const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');

for (const reverse of [false, true]) test(`a divider owns the overlap with adjacent fitting hit boxes regardless of build order ${reverse}`, () => {
    const cam = new THREE.PerspectiveCamera(35, 1, 1, 2000);
    cam.position.set(0, 100, 500); cam.lookAt(0, 100, 0); cam.updateMatrixWorld(true);
    const group = new THREE.Group(), material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 });
    // The fitting touches the real 1.8 cm board; the board's 5 cm pointer target
    // deliberately overlaps that fitting to make the thin board grabbable.
    const fitting = new THREE.Mesh(new THREE.BoxGeometry(47.3, 120, 60), material);
    fitting.position.set(-24.55, 100, 0); fitting.userData = { wardrobe: 1, i: 0, j: 0 };
    const divider = new THREE.Mesh(new THREE.BoxGeometry(5, 160, 60), material);
    divider.position.y = 100; divider.userData = { wardrobe: 1, i: 0, divider: 0 };
    group.add(fitting, divider); group.updateMatrixWorld(true);
    const picking = createScenePicking({ studioCtx: PLATFORM_STUDIO, dom: {}, interactionState: { ray: new THREE.Raycaster() }, renderState: {},
        resources: { cam, cv: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 800 }) } }, model: {} });
    const point = new THREE.Vector3(-1.5, 100, 30).project(cam);
    const e = { clientX: (point.x + 1) * 400, clientY: (1 - point.y) * 400 };
    assert.equal(picking.cast(e, reverse ? [divider, fitting] : [fitting, divider]).object, divider);
    // A closer foreground fitting must still own its own pixels.
    fitting.position.z = 15; group.updateMatrixWorld(true);
    assert.equal(picking.cast(e, [divider, fitting]).object, fitting);
});

test('interior access follows the door covering that point at its actual position', () => {
    const group = new THREE.Group();
    group.userData.wardrobe = 1;
    group.position.set(12, 0, 20);
    group.rotation.y = Math.PI / 3;
    const material = new THREE.MeshBasicMaterial();
    const makeDoor = x => {
        const pivot = new THREE.Group();
        pivot.userData = { wardrobe: 1, frontMotion: { motion: { kind: 'swing' } } };
        pivot.position.set(x, 0, 31);
        const panel = new THREE.Mesh(new THREE.BoxGeometry(48, 100, 2), material);
        panel.position.set(24, 80, 0);
        pivot.add(panel);
        group.add(pivot);
        return pivot;
    };
    const left = makeDoor(-49), right = makeDoor(1);
    let shut = true;
    const picking = createScenePicking({ studioCtx: PLATFORM_STUDIO, renderState: { wardrobeGroups: [group], pivots: [left, right], frontMotion: { hasShutFronts: id => id === 1 && shut } } });
    const cabinet = { id: 1, state: { doors: 'hinged', w: 100, d: 60 } };
    assert.equal(picking.frontBlocks(cabinet, -25, 16), false, 'the uncovered drawer is accessible below its door');
    assert.equal(picking.frontBlocks(cabinet, -25, 80), true);
    assert.equal(picking.frontBlocks(cabinet, 25, 80), true);
    left.rotation.y = -Math.PI / 2;
    assert.equal(picking.frontBlocks(cabinet, -25, 80), false);
    assert.equal(picking.frontBlocks(cabinet, 25, 80), true, 'the other bay is still covered');
    // One rule for every front (front-motion-state.ts hasShutFronts): a piece whose doors are 'none' but whose own front
    // is shut (a fridge's door, a flap) is covered there too; once every front is open nothing is.
    assert.equal(picking.frontBlocks({ ...cabinet, state: { ...cabinet.state, doors: 'none' } }, 25, 80), true, 'a fitting\'s own shut front covers what is behind it');
    shut = false;
    assert.equal(picking.frontBlocks(cabinet, 25, 80), false, 'all open: nothing is covered');
});

test('a fitting is picked only where it draws something, never on its empty space or through a highlight', () => {
    const cam = new THREE.PerspectiveCamera(35, 1, 1, 2000);
    cam.position.set(0, 100, 500); cam.lookAt(0, 100, 0); cam.updateMatrixWorld(true);
    const piece = new THREE.Group(), hidden = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 });
    piece.userData.wardrobe = 1;
    // The fitting's volume fills its band; what it draws (a rail, say) is a thin bar near its top.
    const parts = new THREE.Group(), rail = new THREE.Mesh(new THREE.BoxGeometry(40, 3, 3), new THREE.MeshBasicMaterial());
    rail.position.set(0, 150, 0); parts.add(rail); parts.userData.fittingOf = { i: 0, j: 0 };
    const volume = new THREE.Mesh(new THREE.BoxGeometry(47, 120, 60), hidden);
    volume.position.set(0, 100, 0); volume.userData = { wardrobe: 1, i: 0, j: 0, parts };
    const glow = new THREE.Mesh(new THREE.BoxGeometry(46, 119, .1), new THREE.MeshBasicMaterial({ transparent: true, opacity: .04 }));
    glow.position.set(0, 100, 30.2); glow.userData.highlight = true;
    piece.add(parts, volume, glow); piece.updateMatrixWorld(true);
    const picking = createScenePicking({ studioCtx: PLATFORM_STUDIO, dom: {}, interactionState: { ray: new THREE.Raycaster() }, renderState: { wardrobeGroups: [piece] },
        resources: { cam, cv: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 800 }) } }, model: { scene: { wardrobes: [] } } });
    const at = (x, y, z) => { const p = new THREE.Vector3(x, y, z).project(cam); return { clientX: (p.x + 1) * 400, clientY: (1 - p.y) * 400 }; };
    assert.equal(picking.cast(at(0, 80, 30), [volume]), undefined, 'empty space in the band is no object');
    assert.equal(picking.cast(at(0, 150, 0), [volume])?.object, volume, 'the rail it draws picks it, through its highlight');
    // A part in front of what it draws (a side panel seen first) takes the pointer instead.
    const side = new THREE.Mesh(new THREE.BoxGeometry(60, 10, 2), new THREE.MeshBasicMaterial());
    side.position.set(0, 150, 40); piece.add(side); piece.updateMatrixWorld(true);
    assert.equal(picking.cast(at(0, 150, 0), [volume]), undefined, 'hidden behind another part');
    // What it draws outside its band and outside the piece (a basin in a run's worktop) is its drawing too.
    piece.remove(side);
    const run = new THREE.Group(), basin = new THREE.Mesh(new THREE.BoxGeometry(30, 2, 30), new THREE.MeshBasicMaterial());
    basin.position.set(0, 175, 0); basin.userData.fittingOf = { piece: 1, i: 0, j: 0 }; run.add(basin); run.updateMatrixWorld(true);
    const shared = createScenePicking({ studioCtx: PLATFORM_STUDIO, dom: {}, interactionState: { ray: new THREE.Raycaster() }, renderState: { wardrobeGroups: [piece], sharedGroups: [run] },
        resources: { cam, cv: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 800 }) } }, model: { scene: { wardrobes: [] } } });
    const through = at(0, 175, 15);
    assert.equal(shared.cast(through, [volume]), undefined, 'the ray misses the volume above its band');
    volume.scale.y = 1.4; piece.updateMatrixWorld(true);
    assert.equal(shared.cast(through, [volume])?.object, volume, 'the basin it draws picks it');
    basin.userData.fittingOf = { piece: 2, i: 0, j: 0 };
    assert.equal(shared.cast(through, [volume]), undefined, 'another piece\'s basin does not');
});

test('a sliding leaf covers what stands behind it where it has slid to, and refuses no gesture', () => {
    const group = new THREE.Group();
    group.userData.wardrobe = 1;
    const pivot = new THREE.Group();
    pivot.userData = { wardrobe: 1, leaf: 'sliding:0', frontMotion: { motion: { kind: 'slide' } } };
    // On its track, 4 cm inside the front.
    pivot.position.set(-25, 80, 26);
    pivot.add(new THREE.Mesh(new THREE.BoxGeometry(48, 100, 2), new THREE.MeshBasicMaterial()));
    group.add(pivot);
    const picking = createScenePicking({ studioCtx: PLATFORM_STUDIO, renderState: { wardrobeGroups: [group], pivots: [pivot], frontMotion: { hasShutFronts: () => false } } });
    const cabinet = { id: 1, state: { doors: 'sliding', w: 100, d: 60 } };
    assert.equal(picking.slidingCovers(cabinet, -25, 80), true);
    assert.equal(picking.slidingCovers(cabinet, 25, 80), false);
    assert.equal(picking.frontBlocks(cabinet, -25, 80), false);
    pivot.position.x = 25;
    assert.equal(picking.slidingCovers(cabinet, -25, 80), false);
    assert.equal(picking.slidingCovers(cabinet, 25, 80), true);
});
