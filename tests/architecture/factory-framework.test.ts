import type { DrawingInput } from '../../src/furniture/domain/placed-piece';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { defaultMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { makePiece, cutWithBand } from '../../src/build/domain/make-parts';
import { partOperations } from '../../src/build/domain/part-operations';
import { tapedSides } from '../../src/build/domain/contour-parts';
import { pieceAllPartDxf } from '../../src/build/domain/part-dxf';
import { compilePartProgram } from '../../src/build/domain/factory/part-program';
import { partProgramToDxf } from '../../src/build/domain/factory/cam/dxf-post';
import { partProgramToMpr } from '../../src/documents/domain/factory/cam/mpr-post';
import { partProgramToCix } from '../../src/documents/domain/factory/cam/cix-post';
import { compileFactoryJob, exportJobCam, exportJobCutListCsv, exportJobDxf } from '../../src/documents/domain/factory/compile-factory-job';
import { edgeDeductionsMm, edgeMapTag } from '../../src/furniture/domain/boards/part-edges';
import { solveDoorHinges } from '../../src/furniture/domain/boards/door-hinges';
import { frontManufacturingSpec } from '../../src/furniture/domain/wardrobe/made-fronts';
import { FRONT_GEOMETRIES, frontGeometry } from '../../src/furniture/domain/wardrobe/front-geometries';
import { createFactoryService } from '../../src/documents/application/factory/factory-service';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createDoorRenderer } from '../../src/view-3d/presentation/door-renderer';
import { dxfText } from '../../src/documents/presentation/make/dxf-writer';
const { renderCabinetDoors } = createDoorRenderer({ studioCtx: PLATFORM_STUDIO });

const asInput = (design: EditorDesign, name = 'Wardrobe'): DrawingInput => ({
  pieces: [{ id: 1, name, x: 0, y: 0, z: 0, angle: 0, design }],
});

test('edge banding · narrow shelf bands its physical front edge (v1 / b1), never its longer side touching the partition', () => {
  // 34 cm outer width -> 30.4 cm bay width < 58 cm shelf depth.
  const narrow: EditorDesign = {
    ...createInitialDesign(), w: 34, h: 200, d: 60, n: 1, wt: [1], doors: 'none',
    secs: [[{ k: 'shelf', h: 35 }, { k: 'shelf', h: 35 }]],
  };
  const shelf = cabinetBoards(PLATFORM_STUDIO, narrow).find(b => b.name === 'Shelf')!;
  assert.ok(shelf.cut.length < shelf.cut.width, `shelf is narrower (${shelf.cut.length}) than deep (${shelf.cut.width})`);
  assert.ok(shelf.banding?.v1 && !shelf.banding.v0 && !shelf.banding.u0 && !shelf.banding.u1, 'only front edge v1 is banded');
  assert.deepEqual([...tapedSides(shelf)], ['b1'], 'tapedSides maps v1 to z1 (b1 = front edge), not a1 (side edge)');

  const mp = makePiece(PLATFORM_STUDIO, asInput(narrow), 1)!;
  const shelfPart = mp.parts.find(p => p.name === 'Shelf')!;
  const catalogCut = cutWithBand(PLATFORM_STUDIO, shelfPart, 'catalog');
  const d = edgeDeductionsMm(shelfPart.banding);
  assert.ok(d.v1 > 0, 'catalog edgeband thickness is hydrated onto shelf v1');
  assert.ok(Math.abs(catalogCut.length - shelfPart.cut.length) < 1e-9, 'front banding leaves shelf length unchanged');
  assert.ok(Math.abs((shelfPart.cut.width - catalogCut.width) * 10 - d.v1) < 1e-6, 'front banding deducts width by tape mm');
  assert.match(edgeMapTag(shelfPart.banding), /^\d(?:\.\d)? \/ - \/ - \/ -$/);
});

test('PartProgram & CAM · unified 6-sided operations include drawer-bottom grooves and export DXF, WoodWOP MPR, and Biesse CIX for all machined parts', () => {
  const design: EditorDesign = {
    ...createInitialDesign(), w: 100, h: 220, d: 60, n: 2, wt: [1, 1], doors: 'hinged',
    construction: { joints: 'cam', back: 'grooved' },
    secs: [[{ k: 'drawer', h: 20 }, { k: 'shelf', h: 30 }], [{ k: 'long', h: 160 }]],
  };
  const mp = makePiece(PLATFORM_STUDIO, asInput(design), 1)!;

  // Drawer box sides must include their bottom groove in BOTH partOperations() and PartProgram.
  const boxSide = mp.parts.find(p => p.name === 'Box side')!;
  const ops = partOperations(mp, boxSide);
  assert.ok(ops.machining.some(m => m.kind === 'groove'), 'partOperations includes drawer-bottom groove');

  const preEdge = compilePartProgram(PLATFORM_STUDIO, mp, boxSide, { datum: 'pre-edge', bandOverrideMm: 1 });
  const finished = compilePartProgram(PLATFORM_STUDIO, mp, boxSide, { datum: 'finished', bandOverrideMm: 1 });
  assert.ok(preEdge.operations.some(op => op.kind === 'groove' && op.grooveKind === 'drawer-bottom'), 'PartProgram has drawer-bottom groove');
  assert.ok(preEdge.operations.some(op => op.kind === 'drill'), 'PartProgram has box joinery bores');
  assert.equal(preEdge.cutMm.width, Number((finished.finishedMm.width - 1).toFixed(2)), 'pre-edge deducts 1 mm top rim tape');

  // Door with 4-side banding shifts pre-edge hole coordinates by (u0, v0) tape thickness.
  const door = mp.parts.find(p => p.name === 'Door')!;
  const doorPre = compilePartProgram(PLATFORM_STUDIO, mp, door, { datum: 'pre-edge', bandOverrideMm: 2 });
  const doorFin = compilePartProgram(PLATFORM_STUDIO, mp, door, { datum: 'finished', bandOverrideMm: 2 });
  assert.deepEqual(doorPre.datumOffsetMm, { u: 2, v: 2 });
  const cupPre = doorPre.operations.find(o => o.kind === 'drill' && o.purpose === 'cup');
  const cupFin = doorFin.operations.find(o => o.kind === 'drill' && o.purpose === 'cup');
  assert.ok(cupPre && cupFin && cupPre.kind === 'drill' && cupFin.kind === 'drill');
  assert.equal(Math.round((cupFin.uMm - cupPre.uMm) * 10) / 10, 2);
  assert.equal(Math.round((cupFin.vMm - cupPre.vMm) * 10) / 10, 2);

  // All three CAM post-processors emit valid machine code for non-rounded rectangular panels.
  const dxf = partProgramToDxf(doorPre, 'w1');
  const dxfOut = dxfText(dxf);
  assert.ok(dxfOut.includes('CUT_OUTLINE') && dxfOut.includes('FINISHED_OUTLINE') && dxfOut.includes('DRILL_D35'));

  const mpr = partProgramToMpr(doorPre, 'w1');
  assert.ok(mpr.file.endsWith('.mpr') && mpr.content.includes('[H') && mpr.content.includes('<100 \\WerkStck\\') && mpr.content.includes('<102 \\BohrVert\\'));

  const cix = partProgramToCix(doorPre, 'w1');
  assert.ok(cix.file.endsWith('.cix') && cix.content.includes('BEGIN MAINDATA') && cix.content.includes('NAME=BG'));

  // pieceAllPartDxf covers EVERY machined rectangular part (sides, top, base, drawer boxes, doors).
  const allDxf = pieceAllPartDxf(PLATFORM_STUDIO, mp, 'wardrobe');
  assert.ok(allDxf.length >= 6, `all machined rectangular parts produce DXF (${allDxf.length} files)`);
});

test('front styles · every geometry defines manufacturing specs; routed Shaker emits CNC pocket and multi-part styles explode cleanly', () => {
  for (const g of FRONT_GEOMETRIES) {
    assert.equal(typeof g.manufacture, 'function', `${g.key}: implements manufacture()`);
  }

  // Routed Shaker emits a recessed face pocket into PartProgram & WoodWOP MPR.
  const shakerDesign: EditorDesign = {
    ...createInitialDesign(), w: 100, h: 200, d: 60, n: 2, wt: [1, 1], doors: 'hinged',
    fronts: { style: 'shaker' },
    materials: { ...defaultMaterials('White'), frontDecorId: 'egger-u702-st9' },
  };
  const mp = makePiece(PLATFORM_STUDIO, asInput(shakerDesign), 1)!;
  const doorPart = mp.parts.find(p => p.stock === 'door')!;
  const prog = compilePartProgram(PLATFORM_STUDIO, mp, doorPart);
  assert.equal(prog.route, 'cnc', 'routed Shaker door routes to CNC');
  assert.ok(prog.operations.some(op => op.kind === 'pocket' && op.purpose === 'shaker-recess'), 'Shaker recess pocket emitted');
  assert.ok(partProgramToMpr(prog).content.includes('<112 \\Tasche\\'), 'WoodWOP MPR includes pocket macro');

  // Direct geometry verification for 5-piece Shaker, aluminium frame, slatted, and grooved fronts.
  const leaf = { width: 50, height: 200, rectangular: true };
  const shakerDef = frontGeometry('shaker')!;
  const fivePiece = shakerDef.manufacture!(leaf, { build: 'five-piece', stileMm: 65, railMm: 65, recessMm: 6, innerProfile: 'square' }, 18);
  assert.equal(fivePiece.buildMode, 'assembled');
  assert.equal(fivePiece.subParts.reduce((s, p) => s + p.qty, 0), 5, '2 stiles + 2 rails + 1 centre panel');

  const aluDef = frontGeometry('aluminium-frame')!;
  const alu = aluDef.manufacture!(leaf, { profileWidthMm: 22 }, 18);
  assert.equal(alu.buildMode, 'assembled');
  assert.ok(alu.subParts.some(p => p.usesInfillDecor));
  assert.ok(alu.hardware.some(h => h.kind === 'bracket' && h.qty === 4));

  const groovedDef = frontGeometry('grooved')!;
  const grooved = groovedDef.manufacture!(leaf, { grooveShape: 'round', grooveWidthMm: 4, grooveDepthMm: 3, pitchMm: 24, direction: 'vertical', remainder: 'ends', rhythm: 'leaf' }, 18);
  assert.equal(grooved.buildMode, 'cnc-face');
  assert.ok(grooved.faceOps.length >= 10, 'fluted front generates all parallel face grooves');

  // Reader on made-fronts works cleanly without callers touching style keys.
  const doorBoard = cabinetBoards(PLATFORM_STUDIO, shakerDesign).find(b => b.stock === 'door')!;
  const read = frontManufacturingSpec(PLATFORM_STUDIO, shakerDesign, doorBoard, doorBoard.cut.thickness);
  assert.ok(read.spec.faceOps.length === 1);

  // Drawings hardwareList agrees with FactoryJob hardware on hinged wardrobe hinge count.
  const drawHw = hardwareList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, asInput(shakerDesign)));
  const jobHw = compileFactoryJob(PLATFORM_STUDIO, asInput(shakerDesign)).hardware.purchasing;
  const drawHinges = drawHw
    .flatMap(t => t.rows)
    .filter(r => r[0]!.toLowerCase().includes('hinge') && !r[0]!.toLowerCase().includes('plate'))
    .reduce((s, r) => s + Number(r[2]), 0);
  const jobHinges = jobHw.filter(l => l.key === 'hinge').reduce((s, l) => s + l.qty, 0);
  assert.ok(drawHinges > 0, 'shaker wardrobe has hinges');
  assert.equal(drawHinges, jobHinges, 'Drawings hardwareList and FactoryJob agree on hinge count');
});

test('FactoryJob · compiles a multi-unit kitchen run with worktop splits, cutouts, inter-cabinet bolts, job-wide nesting, labels, and fail-closed gate', () => {
  // 5 × 90 cm base units = 450 cm run (> 4100 mm slab limit -> 2 slabs + 3 dogbone bolts + 4 inter-cabinet seams) + sink + hob.
  const u1 = { ...createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers'), w: 90 };
  const u2 = { ...createKitchenDesign(PLATFORM_STUDIO, 'base'), w: 90 };
  const u3 = { ...createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers'), w: 90 };
  const u4 = { ...createKitchenDesign(PLATFORM_STUDIO, 'base'), w: 90 };
  const u5 = { ...createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers'), w: 90 };
  const sinkFixture = createKitchenDesign(PLATFORM_STUDIO, 'sink-top');
  const hobFixture = createKitchenDesign(PLATFORM_STUDIO, 'hob-top');

  const kitchenInput: DrawingInput = {
    pieces: [
      { id: 1, name: 'Base 1', x: -180, y: 0, z: 0, angle: 0, design: u1 },
      { id: 2, name: 'Sink unit', x: -90, y: 0, z: 0, angle: 0, design: u2 },
      { id: 3, name: 'Base 3', x: 0, y: 0, z: 0, angle: 0, design: u3 },
      { id: 4, name: 'Hob unit', x: 90, y: 0, z: 0, angle: 0, design: u4 },
      { id: 5, name: 'Base 5', x: 180, y: 0, z: 0, angle: 0, design: u5 },
      { id: 6, name: 'Sink', x: -90, y: u2.h + 3.8, z: 0, angle: 0, design: sinkFixture },
      { id: 7, name: 'Hob', x: 90, y: u4.h + 3.8, z: 0, angle: 0, design: hobFixture },
    ],
  };

  const job = compileFactoryJob(PLATFORM_STUDIO, kitchenInput, { jobId: 'ORD-2026-001', maxWorktopSlabMm: 4100 });
  assert.equal(job.jobId, 'ORD-2026-001');
  assert.equal(job.tree.units.length, 5, 'five cabinet units in product tree');
  assert.ok(job.tree.units.every(u => u.assemblies.some(a => a.kind === 'carcass')), 'every unit has explicit carcass assembly');
  assert.ok(job.tree.units.some(u => u.assemblies.some(a => a.kind === 'drawer')), 'drawer units have explicit drawer sub-assemblies');

  // Worktop splits cleanly into 2 slabs <= 4100 mm with dogbone connecting bolts and sink/hob CNC cutouts.
  const worktopRun = job.tree.runs.find(r => r.kind === 'worktop')!;
  assert.equal(worktopRun.parts.length, 2, '4500 mm worktop splits into 2 slabs');
  assert.equal(worktopRun.seams, 1);
  assert.ok(worktopRun.parts.every(p => p.finishedMm.length <= 4100));
  const totalCutouts = worktopRun.parts.flatMap(p => p.cutouts ?? []);
  assert.equal(totalCutouts.length, 2, 'sink and hob cutouts projected onto worktop slabs');
  for (const wtPart of worktopRun.parts) {
    const prog = job.programByCode.get(wtPart.code)!;
    assert.ok(prog.operations.some(op => op.kind === 'pocket' && op.purpose === 'cutout'), `${wtPart.code} has CNC cutout pocket`);
  }

  // Adjacent cabinets emit 4 inter-cabinet vertical seam joints & connecting screws in hardware BOM.
  assert.equal(job.tree.interCabinetJoints.length, 4, '4 seams between 5 adjacent base units');
  assert.ok(job.hardware.purchasing.some(l => l.key === 'worktop-bolt' && l.qty === 3), '3 dogbone bolts for 1 worktop seam');
  assert.ok(job.hardware.purchasing.some(l => l.key === 'cabinet-connector' && l.qty === 16), '16 inter-cabinet connecting screws');
  assert.ok(job.hardware.kittingByUnit.length >= 5, 'hardware kitted per unit');

  // Job-level nesting packs parts across multiple units onto shared sheets and issues unique barcodes.
  assert.ok(job.nesting.sheets.length > 0 && job.nesting.yield > 0);
  assert.ok(job.nesting.sheets.some(s => new Set(s.parts.map(p => p.unitMark)).size > 1), 'shared sheets batch parts from multiple cabinets');
  assert.ok(job.nesting.banding.length > 0);
  assert.equal(new Set(job.labels.map(l => l.barcode)).size, job.labels.length, 'every physical board instance has a unique barcode');
  assert.equal(job.labels.length, job.tree.allParts.reduce((s, p) => s + p.qty, 0));

  // CAM & CutRite CSV exports work across the whole job.
  const csv = exportJobCutListCsv(PLATFORM_STUDIO, job, id => id);
  assert.ok(csv.startsWith('PartCode,Unit,Assembly,Name,Qty,'));
  assert.ok(exportJobDxf(job).length > 10);
  assert.ok(exportJobCam(job, 'mpr').length > 10);
  assert.ok(exportJobCam(job, 'cix').length > 10);

  // Application-layer FactoryService caches by revision and fails closed on unbuildable designs.
  const service = createFactoryService(PLATFORM_STUDIO);
  const badDesign: EditorDesign = {
    ...createInitialDesign(), w: 100, h: 220, d: 60, n: 1, wt: [1],
    shape: { template: 'custom', top: [{ x: 0, y: 220 }, { x: 100, y: 190 }], back: [210, 190] } as EditorDesign['shape'],
  };
  const badScene: EditorScene = {
    wardrobes: [{ id: 1, name: 'Bad', x: 0, y: 0, z: 0, angle: 0, state: badDesign as never, chosen: nothingChosen() }],
    activeWardrobe: 1, nextWardrobeId: 2,
  };
  const blocked = service.release(badScene);
  assert.equal(blocked.ok, false, 'FactoryService refuses release when blocking DFM defect exists');
  if (!blocked.ok) assert.ok(blocked.blockers.length > 0);

  const okScene: EditorScene = {
    wardrobes: [{ id: 1, name: 'Good', x: 0, y: 0, z: 0, angle: 0, state: createInitialDesign() as never, chosen: nothingChosen() }],
    activeWardrobe: 1, nextWardrobeId: 2,
  };
  const released = service.release(okScene);
  assert.equal(released.ok, true, 'FactoryService releases clean wardrobe with full CAM pack');
  if (released.ok) {
    assert.ok(released.dxf.length > 0 && released.mpr.length > 0 && released.cix.length > 0);
    assert.equal(service.compile(okScene), released.job, 'revision cache returns same compiled FactoryJob');
  }
});

test('Construction Triangle parity · 3D Editor Viewport doors match Make hinge count and upright attachment via shared solveDoorHinges', () => {
  const heavyDoorDesign: EditorDesign = {
    ...createInitialDesign(), w: 120, h: 240, d: 60, n: 2, wt: [1, 1], doors: 'hinged',
    secs: [[{ k: 'drawer', h: 20 }, { k: 'shelf', h: 35 }], [{ k: 'long', h: 160 }]],
  };
  const mp = makePiece(PLATFORM_STUDIO, asInput(heavyDoorDesign), 1)!;
  const boards = cabinetBoards(PLATFORM_STUDIO, heavyDoorDesign);
  const widths = createWardrobeGeometry(PLATFORM_STUDIO, () => heavyDoorDesign).widths();
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial();
  const pivots = renderCabinetDoors(
    heavyDoorDesign as never, widths,
    group,
    ((w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, p: THREE.Object3D = group) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      mesh.position.set(x, y, z);
      p.add(mesh);
      return mesh;
    }) as never,
    (() => new THREE.Group()) as never,
    { M: () => mat } as never, mat, mat, undefined, [], [], undefined, boards,
  );

  const makeHinges = mp.fittings.filter(f => f.kind === 'hinge').length;
  const viewportHinges = pivots
    .filter(p => p.userData.frontMotion?.motion.kind === 'swing')
    .reduce((sum, p) => sum + ((p.userData.hinges as unknown[] | undefined)?.length ?? 0), 0);
  assert.equal(viewportHinges, makeHinges, `3D viewport hinge count (${viewportHinges}) equals Make hinge count (${makeHinges})`);

  // Domain solver directly matches Make's hinge count on each door board.
  const doorBoards = boards.filter(b => b.stock === 'door');
  for (const db of doorBoards) {
    const solved = solveDoorHinges(PLATFORM_STUDIO, heavyDoorDesign, boards, db, { hinge: db.x0 < 30 ? 'left' : 'right' });
    assert.ok(solved.post && solved.stations.length === solved.count);
  }
});
