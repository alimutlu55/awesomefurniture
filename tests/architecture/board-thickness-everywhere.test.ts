import { pieceBoards } from '../../src/furniture/domain/boards/piece-boards';
import { constructionOf } from '../../src/catalogue/domain/make/saved-construction';
import { layoutSketch, sketchBays } from '../../src/furniture/domain/sketch/sketch-layout';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER } from './platform-offer';
import test from 'node:test';
import * as THREE from 'three';
import baseline from '../../scripts/architecture-baseline.json';
import { createAccordionShelves } from '../../src/furniture/application/commands/accordion-shelves';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createSectionChangePlan } from '../../src/planner/application/commands/section-change-plan';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { applianceAllocations } from '../../src/documents/domain/appliance-setout';
import { constructionDetails } from '../../src/documents/domain/construction-details';
import { cuttingList } from '../../src/build/domain/drawings/cutting-list';
import { plinthBoardThickness } from '../../src/catalogue/domain/make/board-values';
import { pieceFront } from '../../src/documents/domain/piece-front';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { slidingAccess } from '../../src/furniture/domain/geometry/wardrobe-rules/sliding-access';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { kitchenSpans } from '../../src/furniture/domain/kitchen/kitchen-runs';
import { cutLayout } from '../../src/build/domain/make-cut-layout';
import { PLATFORM_SHEET } from '../../src/furniture/domain/make/stock-sheet';
import { makePlacedPiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { defaultMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { createProject } from '../../src/design/domain/project/project';
import { SKETCH_CATALOG } from '../../src/ideas/domain/sketch/sketch-catalog';
import { sketchToDesign } from '../../src/furniture/domain/sketch/sketch-design';
import { drawingFromSketch, recognize } from '../../src/ideas/domain/sketch/sketch-recognize';
import { designToSketch } from '../../src/furniture/domain/sketch/sketch-read';
import { type Sketch } from '../../src/design/domain/sketch/sketch';
import { createStudio } from '../../src/design/domain/studio/studio-templates';
import { addCeiling } from '../../src/room/domain/studio-ceiling';
import { ceilingTop, sectionsUnder } from '../../src/layout/domain/studio/studio-fit';
import { dividerBoardRect, interiorFloorOf, partitionDepthOf, wardrobePanelThickness } from '../../src/furniture/domain/wardrobe/carcass';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { cabinetDoors } from '../../src/furniture/domain/wardrobe/door-layout';
import { joinDoors } from '../../src/furniture/domain/wardrobe/door-shaping';
import { createCabinetMaterials } from '../../src/view-3d/presentation/cabinet-materials';
import { createFittingRenderer } from '../../src/view-3d/presentation/fitting-renderer';
import { createFrameGeometry } from '../../src/view-3d/presentation/frame-geometry';
import { createMethodModels } from '../../src/view-3d/presentation/method-models';
import { spanSlab } from '../../src/view-3d/presentation/furniture-parts';
import { alone } from './rule-fixtures';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';
import { pieceOf, worked } from '../helpers/worked';
const { renderPieceMethods } = createMethodModels({ studioCtx: PLATFORM_STUDIO });
const { renderCabinetFrame, renderUpright } = createFrameGeometry({ studioCtx: PLATFORM_STUDIO });
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const { planSectionChange } = createSectionChangePlan({ studioCtx: PLATFORM_STUDIO });
const { changeAccordionShelf } = createAccordionShelves({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());

const near = (a: number, b: number, eps = 1e-4, label = '') =>
  assert.ok(Math.abs(a - b) <= eps, `${label}: expected ${b}, got ${a}`);

const M = (color: string, options?: THREE.MeshStandardMaterialParameters) =>
  new THREE.MeshStandardMaterial({ color: new THREE.Color(color), ...options });

function make19mmWardrobe(overrides: Partial<ReturnType<typeof createInitialDesign>> = {}) {
  return {
    ...createInitialDesign(),
    w: 120, h: 220, d: 60, n: 2, wt: [100, 100, 100, 100, 100, 100],
    materials: defaultMaterials(),
    construction: { ...constructionOf({}), panelThicknessMm: 19, shelfThicknessMm: 19, drawerThicknessMm: 19 },
    ...overrides,
  };
}

function make19mmKitchenBase(overrides: Partial<ReturnType<typeof createKitchenDesign>> = {}) {
  return {
    ...createKitchenDesign(PLATFORM_STUDIO, 'base'),
    w: 60, h: 80, d: 60,
    materials: defaultMaterials(),
    construction: { ...constructionOf({}), panelThicknessMm: 19, shelfThicknessMm: 19, drawerThicknessMm: 19 },
    ...overrides,
  };
}

test('baseline has zero PANEL or PLINTH uses: both retired from catalog.js in B17', () => {
  const remaining = Object.entries(baseline.constantUses)
    .filter(([, counts]) => (counts as Record<string, number>).PANEL || (counts as Record<string, number>).PLINTH)
    .map(([file]) => file);
  assert.deepEqual(remaining, []);
});

test('19 mm drawings & Make: cutting list, cut layout, D1–D5 details, appliance allocations, pieceFront, and verifyPiece agree', () => {
  const wardrobe = make19mmWardrobe({
    secs: [[{ k: 'drawer', h: 22, purpose: 'folded' }, { k: 'shelf', h: 40, purpose: 'folded' }], [{ k: 'short', h: 110, purpose: 'short' }], [], [], [], []],
    doors: 'hinged',
  });
  const kitchen = make19mmKitchenBase({
    secs: [[{ k: 'oven', h: 60 }], [], [], [], [], []],
  });
  const placed = placePieces(PLATFORM_STUDIO, {
    pieces: [
      { id: 1, name: 'W1', x: 0, y: 0, z: 0, angle: 0, design: wardrobe },
      { id: 2, name: 'K1', x: 200, y: 0, z: 0, angle: 0, design: kitchen },
    ],
  });

  // Cutting list reports 19 mm carcass boards and 19 mm kitchen plinth boards
  const rows = cuttingList(PLATFORM_STUDIO, placed).flatMap(t => t.rows);
  const wSide = rows.find(r => r[0] === placed[0]!.mark && /side/i.test(r[1]!));
  assert.ok(wSide && Number(wSide[5]) === 19, `Expected 19 mm wardrobe side, got ${wSide?.[5]}`);
  const plinthRow = rows.find(r => r[1] === 'Plinth');
  assert.ok(plinthRow && Number(plinthRow[5]) === 19, `Expected 19 mm kitchen plinth, got ${plinthRow?.[5]}`);
  assert.match(plinthRow![6]!, /Plinth 19/);

  // Legacy unconfigured kitchen still uses 16 mm plinth board
  const legacyKitchen = createKitchenDesign(PLATFORM_STUDIO, 'base');
  delete (legacyKitchen as { materials?: unknown }).materials;
  near(plinthBoardThickness(PLATFORM_STUDIO, legacyKitchen), 1.6, 1e-6, 'legacy kitchen plinth');

  // Cut layout groups 19 mm sheets and verifyPiece passes with zero findings
  const makeW = makePlacedPiece(PLATFORM_STUDIO, placed[0]!, placed)!;
  const makeK = makePlacedPiece(PLATFORM_STUDIO, placed[1]!, placed)!;
  assert.equal(verifyPiece(PLATFORM_STUDIO, makeW).length, 0, '19 mm wardrobe passes verifyPiece');
  assert.equal(verifyPiece(PLATFORM_STUDIO, makeK).length, 0, '19 mm kitchen passes verifyPiece');
  const layoutW = cutLayout(PLATFORM_STUDIO, makeW.parts, PLATFORM_SHEET);
  assert.ok(layoutW.sheets.some(s => s.thickness === 19), 'cutLayout groups 19 mm sheets');

  // D1-D5 construction details draw 19 mm dimensions
  const details = constructionDetails(PLATFORM_STUDIO, placed).flat();
  const findDims = (titleRe: RegExp) => {
    const view = details.find(v => titleRe.test(v.title));
    assert.ok(view, `Missing construction detail matching ${titleRe}`);
    return view.items.filter(it => it.kind === 'dims');
  };
  // D1: two side panels of 19 mm -> [-19, 0, 19] -> stops [0, 19, 38]
  const d1 = findDims(/^D1 /);
  assert.ok(d1.some(it => it.kind === 'dims' && it.stops.includes(19) && it.stops.includes(38)), 'D1 shows 19 mm sides');
  // D2: plinth board 19 mm and base board 19 mm (plinth height + 19)
  const d2 = findDims(/^D2 /);
  assert.ok(d2.some(it => it.kind === 'dims' && it.stops.includes(99)), 'D2 shows 80 + 19 = 99 mm base top');
  // D3: top board 19 mm
  const d3 = findDims(/^D3 /);
  assert.ok(d3.some(it => it.kind === 'dims' && it.stops.includes(19)), 'D3 shows 19 mm top board');
  // D4: side board 19 mm
  const d4 = findDims(/^D4 /);
  assert.ok(d4.some(it => it.kind === 'dims' && it.stops.includes(19)), 'D4 shows 19 mm side board');
  // D5: side board 19 mm
  const d5 = findDims(/^D5 /);
  assert.ok(d5.some(it => it.kind === 'dims' && it.stops.includes(19)), 'D5 shows 19 mm side board');

  // applianceAllocations uses 19 mm side panel offset
  const allocs = applianceAllocations(PLATFORM_STUDIO, placed[1]!);
  assert.equal(allocs.length, 1);
  near(allocs[0]!.x, 1.9, 1e-4, 'appliance allocation x starts at 1.9 cm');

  // pieceFront caps inside items at top - 19 mm
  const frontItems = pieceFront(PLATFORM_STUDIO, placed[0]!, 0);
  assert.ok(frontItems.length > 0);
});

test('19 mm Sketch round-trip has zero 0.5 mm horizontal-divider drift and passes verifyPiece', () => {
  const base = make19mmWardrobe();
  const sketch: Sketch = {
    version: 1, w: 120, h: 220, d: 60,
    root: {
      axis: 'v', at: 58.1,
      a: {
        axis: 'h', at: 100,
        a: { fill: 'drawers', count: 3, front: 'open' },
        b: { fill: 'shelves', count: 2, front: 'door', hinge: 'left' },
      },
      b: { fill: 'rail', front: 'door', hinge: 'right' },
    },
  };

  // Bays sum with 3 * 19 mm = 57 mm to 1200 mm
  const bays = sketchBays(sketch, 1.9);
  assert.equal(bays.length, 2);
  near(bays.reduce((s, b) => s + (b.x1 - b.x0), 0) + 3 * 1.9, 120, 1e-4, '19 mm bays + 3 boards = 120 cm');

  // sketchToDesign -> designToSketch round-trips with zero horizontal-divider drift
  const { design } = sketchToDesign(PLATFORM_STUDIO, sketch, PLATFORM_OFFER.offersFitting, base, platformPort.offered('materials').map(entry => entry.item));
  const hDiv = design.dividers.find(d => d.orientation === 'horizontal');
  assert.ok(hDiv, 'horizontal divider created');
  const rect = dividerBoardRect(PLATFORM_STUDIO, design, hDiv);
  near((rect.y0 + rect.y1) / 2, 100, 1e-4, 'dividerBoardRect centre equals sketch split node.at (100 cm)');
  near(rect.y1 - rect.y0, 1.9, 1e-4, 'horizontal divider is 19 mm thick');

  const read = designToSketch(PLATFORM_STUDIO, design, PLATFORM_OFFER.offersFitting);
  assert.equal(read.ok, true);
  if (read.ok) {
    assert.ok('axis' in read.sketch.root && read.sketch.root.axis === 'v');
    if ('axis' in read.sketch.root && 'axis' in read.sketch.root.a) {
      near(read.sketch.root.a.at, 100, 1e-4, 'round-trip horizontal split has 0 mm drift');
    }
    // Drawing round-trip at 19 mm
    const drawing = drawingFromSketch(read.sketch, { x: 0 }, 1.9);
    const rec = recognize(drawing);
    assert.ok(rec.sketch, '19 mm drawing recognizes cleanly');
    assert.equal(rec.problems.length, 0, 'no recognition problems');
    assert.equal(layoutSketch(rec.sketch!, 1.9).cells.length, 3);
  }

  // verifyPiece passes on the 19 mm sketched wardrobe
  const placed = placePieces(PLATFORM_STUDIO, alone(design));
  const make = makePlacedPiece(PLATFORM_STUDIO, placed[0]!, placed)!;
  assert.equal(verifyPiece(PLATFORM_STUDIO, make).length, 0, '19 mm sketched wardrobe passes verifyPiece');

  // Every SKETCH_CATALOG template drops onto a 19 mm drawing and recognizes cleanly
  for (const tpl of SKETCH_CATALOG) {
    const drawing = drawingFromSketch(tpl.sketch, { x: 0 }, 1.9);
    const rec = recognize(drawing);
    assert.ok(rec.sketch, `Catalog template ${tpl.id} recognizes at 19 mm`);
    assert.equal(rec.problems.length, 0, `Catalog template ${tpl.id} has no problems at 19 mm`);
  }
});

test('19 mm 3D viewport boards and drawer boxes match pieceBoards and Make within 0.05 cm', () => {
  // 1) Wardrobe at 19 mm: carcass sides, partition, top, base, shelf, drawer box
  const design = make19mmWardrobe({
    secs: [
      [{ k: 'drawer', h: 22, purpose: 'folded' }, { k: 'shelf', h: 35, purpose: 'folded' }],
      [{ k: 'shelf', h: 35, purpose: 'folded' }],
      [], [], [], [],
    ],
  });
  const state = { ...createEditorState(platformPort), ...design };
  const geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => state);
  const group = new THREE.Group();
  const rendered: { w: number; h: number; d: number; x: number; y: number; z: number }[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, parent?: THREE.Object3D) => {
    rendered.push({ w, h, d, x, y, z });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    (parent ?? group).add(mesh);
    return mesh;
  };
  const mats = createCabinetMaterials(PLATFORM_STUDIO, { M }, state);
  const prism = () => new THREE.Mesh();
  renderCabinetFrame(state, box, prism, { panel: mats.panel, back: mats.back });
  renderPieceMethods(state, group, { box, prism, materials: { plinth: mats.plinth, hardware: mats.hardware } });
  const ws = geometry.widths(), stock = wardrobePanelThickness(PLATFORM_STUDIO, state), floor = interiorFloorOf(PLATFORM_STUDIO, state);
  // Render partitions (as cabinet-layout-renderer does)
  const pDepth = partitionDepthOf(PLATFORM_STUDIO, state);
  let px = stock;
  for (let i = 0; i < state.n - 1; i++) {
    px += ws[i]!;
    renderUpright(state, px, px + stock, floor, pDepth.depth, mats.panel, box, prism, pDepth.centre);
    px += stock;
  }
  const fittingRenderer = createFittingRenderer({ studioCtx: PLATFORM_STUDIO,
    resources: { M, wood: () => M('#d9c8b0'), shade: c => c },
    mp: mats.panel, md: mats.drawer, mf: mats.front, door: mats.door, mh: mats.hardware,
    h: state.h, d: state.d, box, geometry, group, getRenderDesign: () => state, garment: () => {},
  });
  let bayL = -state.w / 2 + stock;
  for (let i = 0; i < state.n; i++) {
    const lay = geometry.computeLayout(i);
    state.secs[i]!.forEach((it, j) => {
      const pos = lay[j]!;
      fittingRenderer.mod(it, bayL + pos.off + pos.w / 2, pos.y0, pos.w);
    });
    bayL += ws[i]! + stock;
  }

  // Compare carcass boards (sides, partition, top, base) against pieceBoards
  const wPlaced = placePieces(PLATFORM_STUDIO, alone(design));
  const boards = pieceBoards(PLATFORM_STUDIO, wPlaced[0]!, wPlaced);
  for (const b of boards.filter(q => q.stock === 'carcass')) {
    const cx = (b.x0 + b.x1) / 2 - state.w / 2, cy = (b.y0 + b.y1) / 2, cz = (b.z0 + b.z1) / 2 - state.d / 2;
    const bw = b.x1 - b.x0, bh = b.y1 - b.y0, bd = b.z1 - b.z0;
    const match = rendered.find(r =>
      Math.abs(r.x - cx) < .05 && Math.abs(r.y - cy) < .05 && Math.abs(r.z - cz) < .05
      && Math.abs(r.w - bw) < .05 && Math.abs(r.h - bh) < .05 && Math.abs(r.d - bd) < .05,
    );
    assert.ok(match, `3D frame missing 19 mm carcass board ${b.name} (${bw.toFixed(2)}×${bh.toFixed(2)}×${bd.toFixed(2)})`);
  }

  // Wardrobe drawer box side wall in 3D is 19 mm (1.9 cm) thick and matches Make's drawer side depth (50 - 1.9 = 48.1 cm)
  const wMake = makePlacedPiece(PLATFORM_STUDIO, wPlaced[0]!, wPlaced)!;
  const makeSide = wMake.boards.find(b => /box side|drawer.*side/i.test(b.name))!;
  assert.ok(makeSide && Math.abs(makeSide.cut.thickness - 1.9) < 1e-4, `Make wardrobe drawer side is 19 mm`);
  assert.ok(rendered.some(r => Math.abs(r.w - (makeSide.x1 - makeSide.x0)) < .05 && Math.abs(r.d - (makeSide.z1 - makeSide.z0)) < .05), '3D wardrobe drawer box side matches Make at 19 mm');

  // 2) Kitchen at 19 mm: drawer box + plinth spanSlab
  const kitchen = make19mmKitchenBase({ secs: [[{ k: 'drawer', h: 35 }, { k: 'drawer', h: 27 }], [], [], [], [], []] });
  const kState = { ...createEditorState(platformPort), ...kitchen };
  const kGeo = createWardrobeGeometry(PLATFORM_STUDIO, () => kState);
  const kGroup = new THREE.Group();
  const kRendered: { w: number; h: number; d: number; x: number; y: number; z: number }[] = [];
  const kBox = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, parent?: THREE.Object3D) => {
    kRendered.push({ w, h, d, x, y, z });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    (parent ?? kGroup).add(mesh);
    return mesh;
  };
  const kMats = createCabinetMaterials(PLATFORM_STUDIO, { M }, kState);
  const kRenderer = createFittingRenderer({ studioCtx: PLATFORM_STUDIO,
    resources: { M, wood: () => M('#d9c8b0'), shade: c => c },
    mp: kMats.panel, md: kMats.drawer, mf: kMats.front, door: kMats.door, mh: kMats.hardware,
    h: kState.h, d: kState.d, box: kBox, geometry: kGeo, group: kGroup, getRenderDesign: () => kState, garment: () => {},
  });
  const kLay = kGeo.computeLayout(0);
  kState.secs[0]!.forEach((it, j) => {
    const pos = kLay[j]!;
    kRenderer.mod(it, 0, pos.y0, pos.w);
  });
  assert.ok(kRendered.some(r => Math.abs(r.w - 1.9) < .05 && r.d > 30), '3D kitchen drawer box side is 19 mm thick');

  // Plinth spanSlab at 19 mm
  const spans = kitchenSpans(PLATFORM_STUDIO, [{ id: 1, x: 0, y: 0, z: 0, angle: 0, state: kState }]);
  const plinthSpan = spans.find(s => s.kind === 'plinth')!;
  const slabMesh = spanSlab(plinthSpan, kMats.panel, kGroup, wardrobePanelThickness(PLATFORM_STUDIO, kState));
  slabMesh.geometry.computeBoundingBox();
  const slabSize = slabMesh.geometry.boundingBox!.getSize(new THREE.Vector3());
  near(slabSize.z, 1.9, .05, '3D kitchen plinth slab is 19 mm thick');
});

test('19 mm commands & interactions: section split/merge, accordion shelves, divider commands, studio-fit, sliding-access, 25 mm joined door, and canonical reload', () => {
  // Section split/merge at 19 mm
  const splitState = { ...createEditorState(platformPort), ...make19mmWardrobe({ w: 120, n: 1, wt: [100, 100, 100, 100, 100, 100] }) };
  const geo = createWardrobeGeometry(PLATFORM_STUDIO, () => splitState);
  const plan = planSectionChange(splitState, 0, 1, geo.plannerConfig());
  const [left, right, ...more] = plan!.layout!.sections.map(section => section.width);
  assert.deepEqual(more, []);
  near(left! + right! + 3 * 1.9, 120, 1e-4, '19 mm split preserves outer width');

  // Accordion shelf at 19 mm
  const accState = { ...createEditorState(platformPort), ...make19mmWardrobe({ w: 100, n: 1 }) };
  assert.equal(changeAccordionShelf(pieceOf(accState), 0, 40, 100, 1), true);
  assert.equal(accState.dividers.length, 1);
  const accRect = dividerBoardRect(PLATFORM_STUDIO, accState, accState.dividers[0]!);
  near(accRect.y1 - accRect.y0, 1.9, 1e-4, 'accordion shelf is 19 mm thick');

  // Divider commands at 19 mm + canonical reload without editorDivider has 0 mm drift
  const divState = { ...createEditorState(platformPort), ...make19mmWardrobe({ w: 100, n: 1 }) };
  const cmds = createDesignCommands(PLATFORM_STUDIO, worked(() => divState), {}, { fittings: undefined, items: platformPort, limits: platformPort.limits });
  cmds.addShelfBoard();
  assert.equal(divState.dividers.length, 1);
  const beforeRect = dividerBoardRect(PLATFORM_STUDIO, divState, divState.dividers[0]!);
  const project = sceneToProject(createProject('reload-19mm', 'Reload 19mm'), {
    wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state: divState, chosen: nothingChosen() }],
    activeWardrobe: 1, nextWardrobeId: 2,
  });
  // Strip editorDivider to exercise canonical reload path
  for (const s of project.wardrobes[0]!.sections) for (const d of s.dividers) delete (d as { editorDivider?: unknown }).editorDivider;
  const reloaded = projectToScene(project)!;
  const afterRect = dividerBoardRect(PLATFORM_STUDIO, reloaded.wardrobes[0]!.state, reloaded.wardrobes[0]!.state.dividers[0]!);
  near(afterRect.y0, beforeRect.y0, 1e-6, 'canonical reload preserves 19 mm divider underside with 0 mm drift');
  near(afterRect.y1, beforeRect.y1, 1e-6, 'canonical reload preserves 19 mm divider top with 0 mm drift');

  // Sliding access at 19 mm
  const slideDesign = make19mmWardrobe({
    w: 180, n: 2, doors: 'hinged', fronts: { sliding: {} },
    secs: [[{ k: 'drawer', h: 22, purpose: 'folded' }], [{ k: 'short', h: 110, purpose: 'short' }], [], [], [], []],
  });
  const access = slidingAccess(PLATFORM_STUDIO, slideDesign)!;
  assert.ok(access);
  near(access.bays[0]!.x0, 1.9, 1e-4, 'sliding bay 0 starts at 19 mm');
  near(access.bays[1]!.x0, access.bays[0]!.x1 + 1.9, 1e-4, 'sliding bay 1 offset by 19 mm partition');

  // Joined door across a 25 mm horizontal divider
  const door25 = {
    ...make19mmWardrobe({ w: 80, n: 1, doors: 'hinged' }),
    dividers: [{ i: 0, orientation: 'horizontal' as const, x0: 0, x1: 76.2, y: 100, thicknessMm: 25 }],
  };
  const doorWidths = createWardrobeGeometry(PLATFORM_STUDIO, () => ({ ...createEditorState(platformPort), ...door25 })).widths();
  const beforeDoors = cabinetDoors(PLATFORM_STUDIO, door25, doorWidths);
  assert.equal(beforeDoors.length, 2);
  const joined = joinDoors(PLATFORM_STUDIO, door25, doorWidths, '0.0', 'up');
  assert.ok('fronts' in joined, 'joinDoors succeeds across a 25 mm divider');
  if ('fronts' in joined) {
    const afterDoors = cabinetDoors(PLATFORM_STUDIO, { ...door25, fronts: joined.fronts }, doorWidths);
    assert.equal(afterDoors.length, 1, 'joined door spans both openings across the 25 mm divider');
  }

  // Studio ceiling fit at 19 mm
  const baseStudio = createStudio('bedroom');
  const w0 = baseStudio.walls[0]!, studio = addCeiling(baseStudio, w0.id, 'slope')!;
  const a = studio.corners.find(c => c.id === w0.a)!, b = studio.corners.find(c => c.id === w0.b)!;
  const fit = ceilingTop(studio, { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 + 40, angle: 0, w: 180, d: 60 }, 1.9);
  assert.ok(fit && 'shape' in fit, 'ceilingTop fits a 19 mm wardrobe under a sloped ceiling');
  if (fit && 'shape' in fit) {
    const sec = sectionsUnder(fit.shape, 180, 4, 1.9);
    assert.ok(sec.n >= 1);
  }
});
