import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { createFrontMotionState, doorFrontKey } from '../../src/view-3d/presentation/front-motion-state';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { buildHingeConfig, hingeFixedBox, hingeLinkagePose, verifyHingeClearance } from '../../src/furniture/domain/wardrobe/hinge-kinematics';
import { doorFit } from '../../src/furniture/domain/wardrobe/door-fit';
import { frontSolids, solveFrontTravel } from '../../src/build/domain/wardrobe/front-travel';
import { analyzeFrontClearance } from '../../src/build/domain/wardrobe/front-clearance';
import { makePiece } from '../../src/build/domain/make-parts';
import { makeFrontTravel } from '../../src/build/domain/make-front-travel';
import { createMake3d } from '../../src/documents/presentation/make/make-3d';
import { createDoorRenderer } from '../../src/view-3d/presentation/door-renderer';
import { createFrontAnimation } from '../../src/view-3d/presentation/front-animation';
import { createFrontActions, openAction } from '../../src/editor/presentation/front-actions';
import { slidingPart } from '../../src/view-3d/presentation/drawer-slide';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';
const { renderCabinetDoors } = createDoorRenderer({ studioCtx: PLATFORM_STUDIO });
const { leafToolState } = createFrontActions({ studioCtx: PLATFORM_STUDIO });
const platform = studioContext(platformCatalog());

const DEG = Math.PI / 180;

const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, group?: THREE.Object3D) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  group?.add(m);
  return m;
};

function makeDrawerItemGroup(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  const g = new THREE.Group();
  const front = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), new THREE.MeshStandardMaterial());
  front.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  g.add(front);
  return g;
}

test('zero-protrusion 155° hinge meets published clearance points across full, half, and inset mounts', () => {
  const full = buildHingeConfig({
    kind: 'zero', doorThicknessCm: 1.8, revealCm: 0.2,
    uprightFaceX: 1.8, carcassFrontZ: 60, hingeEdgeX: 0.1, doorBackZ: 60.3,
    dir: 1, cupFromEdgeMm: 22.5, plateSetbackMm: 37, maxAngleRad: 155 * DEG,
  });
  assert.equal(full.cranking, 'full');
  const fullCheck = verifyHingeClearance(full);
  assert.equal(fullCheck.protrusionAt90Mm, 0, '71B7550 full overlay has 0 mm protrusion at 90°');
  assert.ok(fullCheck.protrusionAtMaxMm <= 0, '71B7550 stays clear of opening at 155°');
  assert.ok(fullCheck.minRevealMm < 2.0, `intermediate outward swing (${fullCheck.minRevealMm} mm) clears 2 mm reveal`);
  assert.ok(fullCheck.clearsCarcass, 'door never clips carcass front edge');

  const half = buildHingeConfig({
    kind: 'zero', doorThicknessCm: 1.8, revealCm: 0.2,
    uprightFaceX: 119.1, carcassFrontZ: 60, hingeEdgeX: 119.9, doorBackZ: 60.3,
    dir: -1, cupFromEdgeMm: 22.5, plateSetbackMm: 37, maxAngleRad: 155 * DEG,
  });
  assert.equal(half.cranking, 'half');
  const halfCheck = verifyHingeClearance(half);
  assert.equal(halfCheck.protrusionAt90Mm, 0, '71B7650 half overlay has 0 mm protrusion at 90°');
  assert.ok(halfCheck.minRevealMm < 2.0, `half-overlay intermediate swing (${halfCheck.minRevealMm} mm) clears closed neighbor`);
  assert.ok(halfCheck.clearsCarcass);

  const inset = buildHingeConfig({
    kind: 'zero', doorThicknessCm: 1.8, revealCm: 0.2,
    uprightFaceX: 1.8, carcassFrontZ: 60, hingeEdgeX: 2.0, doorBackZ: 58.2,
    dir: 1, cupFromEdgeMm: 22.5, plateSetbackMm: 37, maxAngleRad: 155 * DEG,
  });
  assert.equal(inset.cranking, 'inset');
  assert.equal(inset.plateHeightMm, 9, 'inset 71B7650 uses 9 mm mounting plate');
  const insetCheck = verifyHingeClearance(inset);
  assert.equal(insetCheck.protrusionAt90Mm, 0, 'inset 71B7650 + 9 mm plate achieves 0 mm protrusion at 90°');

  // Linkage stays connected at closed, 45°, 90°, and 155° poses with rigid scissor links.
  for (const deg of [0, 45, 90, 155]) {
    const pose = hingeLinkagePose(deg * DEG, half);
    assert.ok(pose.midJointMm !== null, 'zero-protrusion hinge has a scissor mid-joint');
    const l1 = Math.hypot(pose.midJointMm[0] - pose.armKnuckleMm[0], pose.midJointMm[1] - pose.armKnuckleMm[1]);
    const l2 = Math.hypot(pose.cupOuterMm[0] - pose.midJointMm[0], pose.cupOuterMm[1] - pose.midJointMm[1]);
    assert.ok(l1 <= 26.05 && l2 <= 26.05, `scissor links stay rigid at ${deg}° (${l1.toFixed(1)}, ${l2.toFixed(1)} mm)`);
  }
});

test('single door with internal drawer opens to 155° with zero protrusion and full 39 cm drawer travel', () => {
  const design = {
    ...createEditorState(platform),
    w: 60, h: 240, d: 60, n: 1, doors: 'hinged' as const,
    secs: [[{ k: 'drawer' as const, h: 20 }], [], [], [], [], []],
  };
  const cabinet = { id: 1, name: 'Single bay', x: 0, y: 0, z: 0, angle: 0, design };
  const piece = makePiece(PLATFORM_STUDIO, { pieces: [cabinet] }, cabinet.id)!;
  const doorIdx = piece.boards.findIndex(b => b.stock === 'door');
  const drawerIdx = piece.boards.findIndex(b => b.name === 'Drawer front');
  const end = makeFrontTravel(piece, [])(1);

  assert.equal(end[doorIdx], 1, 'single door reaches full 155°');
  assert.equal(end[drawerIdx], 1, 'internal drawer extends full 39 cm behind zero-protrusion door');
  assert.ok(analyzeFrontClearance(piece).allClear, 'no clearance conflicts on single-bay door + drawer');
});

test('240×240×60 two-bay wardrobe: identifies shared-partition conflict, moves only the selected front and reports blocked travel', () => {
  const d0 = { k: 'drawer' as const, h: 20 };
  const d1 = { k: 'drawer' as const, h: 20 };
  const design = {
    ...createEditorState(platform),
    w: 240, h: 240, d: 60, n: 2, doors: 'hinged' as const,
    secs: [[d0], [d1], [], [], [], []],
  };
  const cabinet = { id: 1, name: '2-bay wardrobe', x: 0, y: 0, z: 0, angle: 0, design };
  const piece = makePiece(PLATFORM_STUDIO, { pieces: [cabinet] }, cabinet.id)!;

  // 1. Opening both bays simultaneously is physically blocked by the two 18 mm middle leaves sharing an 18 mm partition.
  const report = analyzeFrontClearance(piece);
  assert.equal(report.allClear, false, 'both drawers cannot clear simultaneously on an 18 mm shared partition');
  assert.equal(report.blocked.length, 2);
  for (const b of report.blocked) {
    assert.ok(b.blockedByDoor !== null && b.neighborDoor !== null, 'identifies colliding middle leaves');
    assert.equal(b.clearsWhenNeighborClosed, true, 'parking the neighbouring middle leaf closed lets this drawer clear');
    assert.ok((b.requiredPartitionMm ?? 0) >= 38, `reports required partition width (${b.requiredPartitionMm} mm)`);
    assert.ok((b.requiredSpacerMm ?? 0) >= 10, `reports required hinge-side spacer (${b.requiredSpacerMm} mm)`);
  }
  // Cabinet dimensions and part sizes are preserved unchanged.
  assert.equal(piece.size.w, 240);
  assert.equal(piece.size.h, 240);
  assert.equal(piece.size.d, 60);

  // 2. Editor viewport: the drawer cannot move through a closed door.
  const widths = createWardrobeGeometry(PLATFORM_STUDIO, () => design).widths();
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial();
  const items = [
    { it: d0, group: makeDrawerItemGroup(-118, -1.1, 10, 30, 27.9, 29.7) },
    { it: d1, group: makeDrawerItemGroup(1.1, 118, 10, 30, 27.9, 29.7) },
  ];
  const pivots = renderCabinetDoors(design, widths, group, box as never, (() => new THREE.Group()) as never, { M: () => mat } as never, mat, mat, undefined, items);
  assert.equal(pivots.length, 6, '2 drawers + 4 hinged leaves');

  // Verify visible hinge assemblies were added for every door leaf (matching Make's 5 hinges per 240 cm door = 20 total).
  const doorPivots = pivots.filter(p => p.userData.frontMotion.motion.kind === 'swing');
  assert.equal(doorPivots.length, 4);
  for (const dp of doorPivots) {
    assert.equal(dp.userData.hinges.length, 5, '240 cm leaf gets 5 visible hinge assemblies');
  }

  const scene = { poseKey: '', pieces: [cabinet] };
  pivots.forEach(p => Object.assign(p.userData, { state: design, wardrobe: 1 }));
  const frontMotion = createFrontMotionState(), animate = createFrontAnimation(PLATFORM_STUDIO, frontMotion);
  const chosen = { ...nothingChosen(), item: 0 }, model = { scene: { wardrobes: [{ id: 1, state: design, chosen }], activeWardrobe: 1 }, activeCabinet: () => ({ state: design, chosen }) } as never;
  const tool = leafToolState({ selectionState: { leaf: null } as never, model, frontMotion });
  const toggleDrawer = () => assert.ok(openAction('open-drawer', { studioCtx: PLATFORM_STUDIO, model, frontMotion }));
  const step = (advance = 1) => animate(pivots, scene, advance);
  const drawer = frontMotion.itemKey(1, d0), neighborDrawer = frontMotion.itemKey(1, d1);
  const travel = (p: THREE.Object3D) => p.userData.frontMotion.travel as number;
  const bay0Doors = doorPivots.filter(p => p.userData.bay === 0);
  const bay1Doors = doorPivots.filter(p => p.userData.bay === 1);
  const keyOf = (p: THREE.Object3D) => doorFrontKey(1, p.userData.leaf);
  step();
  toggleDrawer();
  step();
  assert.ok(doorPivots.every(p => travel(p) === 0), 'opening a drawer leaves all doors where they are');
  assert.ok(frontMotion.travel(drawer) < .02, 'drawer is stopped by its closed doors');
  const blockedTravel = frontMotion.travel(drawer);
  assert.equal(tool.label('open-drawer'), blockedTravel > .0001 ? 'Close' : 'Open');
  if (blockedTravel > .0001) { toggleDrawer(); step(); }

  for (const door of bay0Doors) {
    frontMotion.start([keyOf(door)], 1);
    step();
  }
  assert.equal(frontMotion.travel(drawer), 0, 'opening the doors does not replay the blocked drawer request');
  assert.equal(frontMotion.travel(neighborDrawer), 0);
  assert.ok(bay1Doors.every(p => travel(p) === 0));

  toggleDrawer();
  step();
  assert.equal(frontMotion.travel(drawer), 1, 'drawer can extend once both covering doors are open');
  const middle = keyOf(bay1Doors[0]!);
  frontMotion.start([middle], 1);
  step();
  assert.ok(frontMotion.travel(middle) < 1, 'the neighboring door cannot finish opening');
  const blockedSwing = Math.abs(bay1Doors[0]!.rotation.y) / DEG;
  assert.ok(blockedSwing > .016 && blockedSwing < .1, `the middle door stops within hinge clearance (${blockedSwing}°)`);
  assert.equal(frontMotion.label(middle), 'Open', 'a swing within hinge clearance still offers Open');
  assert.equal(frontMotion.request(), null, 'the blocked request has finished');
  assert.ok(frontMotion.start([middle]));
  assert.equal(frontMotion.request()?.get(middle), 1, 'pressing Open retries opening');
  step();
  const before = doorPivots.map(travel);
  toggleDrawer();
  step(.35);
  assert.ok(frontMotion.travel(drawer) < 1);
  step();
  assert.equal(frontMotion.travel(drawer), 0);
  assert.deepEqual(doorPivots.map(travel), before, 'closing the drawer never moves a door or retries blocked motion');

  // A new mesh list after a selection change keeps the same front positions.
  const next = renderCabinetDoors(design, widths, new THREE.Group(), box as never,
    (() => new THREE.Group()) as never, { M: () => mat } as never, mat, mat, undefined, items.map(({ it }, i) => ({
      it, group: makeDrawerItemGroup(i ? 1.1 : -118, i ? 118 : -1.1, 10, 30, 27.9, 29.7),
    })));
  next.forEach(p => Object.assign(p.userData, { state: design, wardrobe: 1 }));
  animate(next, { ...scene }, 1);
  assert.deepEqual(next.filter(p => p.userData.leaf).map(travel), before);

  // 4. Make 3D builds visible moving hinge assemblies matching Make's hinge fittings.
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
  const make3d = createMake3d(PLATFORM_STUDIO, { contact } as unknown as Parameters<typeof createMake3d>[1], new THREE.Scene());
  try {
    make3d.show(piece, { x: 0, y: 0, z: 0, angle: 0 });
    const hingeCount = piece.fittings.filter(f => f.kind === 'hinge').length;
    const hingeGroups = make3d.group.children.filter(c => c.userData.hingeAssembly);
    assert.equal(hingeGroups.length, hingeCount, 'Make 3D draws one moving hinge assembly per Make hinge fitting');
    make3d.setOpen(1);
  } finally {
    make3d.dispose();
    contact.geometry.dispose();
    contact.material.dispose();
  }
  void slidingPart;
});

test('engine fixes: thick door preserves 3 mm gap, hinged partition is flush, hinge plate blocks unspaced drawers, and 26 mm spacers clear short-door drawers', () => {
  // 1. Thick 25 mm door preserves a 3 mm back-face buffer gap instead of intersecting the carcass.
  const thickDesign = {
    ...createEditorState(platform),
    w: 60, h: 200, d: 60, n: 1, doors: 'hinged' as const,
    construction: { joints: 'confirmat' as const, back: 'nailed' as const, panelThicknessMm: 25 as const },
  };
  const thickFit = doorFit(PLATFORM_STUDIO, thickDesign);
  assert.ok(Math.abs((thickFit.standoff - 2.5 / 2) - 0.3) < 1e-6, `25 mm door keeps 3 mm back-face gap, got ${(thickFit.standoff - 1.25) * 10} mm`);

  // 2. Door-bearing center partition runs flush to the carcass front (z1 = d = 60 cm).
  const twoBay = {
    ...createEditorState(platform),
    w: 240, h: 240, d: 60, n: 2, doors: 'hinged' as const,
    secs: [[{ k: 'drawer' as const, h: 20 }], [{ k: 'drawer' as const, h: 20 }], [], [], [], []],
  };
  const twoPiece = makePiece(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, design: twoBay }] }, 1)!;
  const partition = twoPiece.boards.find(b => b.name === 'Partition')!;
  assert.equal(partition.z1, 60, 'hinged-door partition runs flush to carcass front (60 cm)');
  assert.ok(twoPiece.fittings.some(f => f.kind === 'hinge' && f.purpose === 'half-overlay'), 'Make tags shared-partition hinges as half-overlay');

  // 3. A fixed hinge plate/arm solid blocks an unspaced drawer at the same Y-height.
  const cfg = buildHingeConfig({
    kind: 'zero', doorThicknessCm: 1.8, revealCm: 0.2,
    uprightFaceX: 1.8, carcassFrontZ: 60, hingeEdgeX: 0.1, doorBackZ: 60.3,
    dir: 1, cupFromEdgeMm: 22.5, plateSetbackMm: 37, maxAngleRad: 155 * DEG,
  });
  const plateSolid = frontSolids([hingeFixedBox(cfg, 1, 20)], { x: 0, y: 0, z: 0, angle: 0 });
  const unspacedDrawer = {
    boxes: [{ x0: 2.0, x1: 58.0, y0: 10, y1: 30, z0: 20, z1: 54.0 }],
    motion: { kind: 'slide' as const, by: 39 },
    pose: { x: 0, y: 0, z: 0, angle: 0 },
    owner: 1,
  };
  const blockedTravel = solveFrontTravel([unspacedDrawer], plateSolid, [], [1])(1)[0]!;
  assert.ok(blockedTravel < 0.05, `unspaced drawer stops at fixed hinge plate instead of ghosting (travel=${blockedTravel})`);

  // 4. Short 50 cm lower door over two 25 cm drawers automatically gets 26 mm hinge-side packer strips and clears every hinge.
  const shortDoor = {
    ...createEditorState(platform),
    w: 60, h: 240, d: 60, n: 1, doors: 'hinged' as const,
    dividers: [{ i: 0, orientation: 'horizontal' as const, y: 50, x0: 0, x1: 56.4 }],
    secs: [[{ k: 'drawer' as const, h: 24 }, { k: 'drawer' as const, h: 24 }], [], [], [], [], []],
  };
  const shortPiece = makePiece(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'Short', x: 0, y: 0, z: 0, angle: 0, design: shortDoor }] }, 1)!;
  const spacers = shortPiece.boards.filter(b => b.name === 'Hinge spacer');
  assert.ok(spacers.length >= 2, '26 mm hinge-side packer strips are generated behind the short door');
  const endShort = makeFrontTravel(shortPiece, [])(1);
  shortPiece.boards.forEach((b, i) => {
    if (b.name === 'Drawer front') assert.equal(endShort[i], 1, `spaced drawer at y=${b.y0} clears every hinge plate and extends 100%`);
  });

  // 5. Stacked drawers behind the same door always share identical widths & X alignment (never staggered).
  const stacked = {
    ...createEditorState(platform),
    w: 240, h: 240, d: 60, n: 2, doors: 'hinged' as const,
    secs: [[{ k: 'drawer' as const, h: 24 }, { k: 'drawer' as const, h: 24 }], [], [], [], [], []],
  };
  const stackedPiece = makePiece(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'Stacked', x: 0, y: 0, z: 0, angle: 0, design: stacked }] }, 1)!;
  const stackedFronts = stackedPiece.boards.filter(b => b.name === 'Drawer front');
  assert.equal(stackedFronts.length, 2, 'two stacked drawer fronts built');
  assert.ok(Math.abs(stackedFronts[0]!.x0 - stackedFronts[1]!.x0) < 0.01, `stacked drawers align on left (${stackedFronts[0]!.x0} vs ${stackedFronts[1]!.x0})`);
  assert.ok(Math.abs(stackedFronts[0]!.x1 - stackedFronts[1]!.x1) < 0.01, `stacked drawers align on right (${stackedFronts[0]!.x1} vs ${stackedFronts[1]!.x1})`);

  // 6. Shared-partition hinge stagger in door-renderer.ts never pushes a hinge down into a drawer's Y-span.
  const staggeredDesign = {
    ...createEditorState(platform),
    w: 240, h: 240, d: 60, n: 2, wt: [1, 1], doors: 'hinged' as const,
    secs: [[], [{ k: 'drawer' as const, h: 28.8 }, { k: 'drawer' as const, h: 28.8 }], [], [], [], []],
  };
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial();
  const bx = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, parent: THREE.Object3D = g) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); mesh.position.set(x, y, z); parent.add(mesh); return mesh;
  };
  const dGroup = new THREE.Group();
  const dMesh = new THREE.Mesh(new THREE.BoxGeometry(114, 57.6, 50), mat);
  dMesh.position.set(60, 8.2 + 28.8, 0);
  dGroup.add(dMesh);
  g.add(dGroup);
  const pivots = renderCabinetDoors(staggeredDesign, createWardrobeGeometry(PLATFORM_STUDIO, () => staggeredDesign).widths(), g, bx as never, (() => new THREE.Mesh()) as never, { M: () => mat } as never, mat, mat, undefined, [{ it: { k: 'drawer' }, group: dGroup }]);
  const bay1Hinges = pivots.filter(p => p.userData.bay === 1).flatMap(p => (p.userData.hingeBoxes ?? []) as { y0: number; y1: number }[]);
  assert.ok(bay1Hinges.length > 0, 'bay 1 has visible hinges');
  for (const hb of bay1Hinges) {
    assert.ok(hb.y0 >= 8.2 + 57.6, `staggered hinge box [${hb.y0}, ${hb.y1}] must stay clear above drawer stack top (${8.2 + 57.6})`);
  }

  // 7. Fixed horizontal shelves never collide with hinges, and left/right doors of a 2-door pair keep symmetric hinge Y-heights.
  // The shelf is the piece's own, with one pair of doors hung across it: the 3D view hangs doors on what is cut (piece-hinges.ts).
  const shelved = { ...staggeredDesign, fronts: { leaves: { '1.0': { join: ['up' as const] } } },
    dividers: [{ i: 1, orientation: 'horizontal' as const, y: 148.4, x0: 0, x1: 116.4 }] };
  const gSym = new THREE.Group(), dCopy = dGroup.clone();
  gSym.add(dCopy);
  const shelf = makePiece(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'Shelved', x: 0, y: 0, z: 0, angle: 0, design: shelved }] }, 1)!.boards.find(b => b.y0 > 100 && b.y1 < 200 && b.y1 - b.y0 < 3 && b.x1 - b.x0 > 100)!;
  const pivotsSym = renderCabinetDoors(shelved, createWardrobeGeometry(PLATFORM_STUDIO, () => shelved).widths(), gSym, bx as never, (() => new THREE.Mesh()) as never, { M: () => mat } as never, mat, mat, undefined, [{ it: { k: 'drawer' }, group: dCopy }]);
  const bay1Doors = pivotsSym.filter(p => p.userData.bay === 1 && p.userData.leaf);
  assert.equal(bay1Doors.length, 2, 'bay 1 has a 2-door pair');
  const leftYs = ((bay1Doors[0]!.userData.hingeBoxes ?? []) as { y0: number; y1: number }[]).map(b => Math.round((b.y0 + b.y1) * 5));
  const rightYs = ((bay1Doors[1]!.userData.hingeBoxes ?? []) as { y0: number; y1: number }[]).map(b => Math.round((b.y0 + b.y1) * 5));
  assert.deepEqual(leftYs, rightYs, 'left and right doors of a 2-door pair have symmetric, aligned hinge heights');
  for (const hb of [...(bay1Doors[0]!.userData.hingeBoxes ?? []), ...(bay1Doors[1]!.userData.hingeBoxes ?? [])] as { y0: number; y1: number }[]) {
    assert.ok(hb.y1 <= shelf.y0 + .01 || hb.y0 >= shelf.y1 - .01, `hinge box [${hb.y0}, ${hb.y1}] must clear fixed shelf at [${shelf.y0}, ${shelf.y1}]`);
  }
});
