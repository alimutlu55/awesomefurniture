import { FRONT_STYLES } from '../../src/catalogue/domain/wardrobe/front-style-items';
import type { FrontStyle } from '../../src/design/domain/wardrobe/front-settings';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { defaultMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createCabinetMaterials } from '../../src/view-3d/presentation/cabinet-materials';
import { createDoorRenderer } from '../../src/view-3d/presentation/door-renderer';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const { renderCabinetDoors } = createDoorRenderer({ studioCtx: PLATFORM_STUDIO });
const platform = studioContext(platformCatalog());

// Door styles in 3D: each draws a leaf as one mesh without an outline, as a slab does (no draw call more per door), in a decor
// the style is made in; a handle-rail door has no handle; a style in a decor it is not made in is drawn as a slab.
const M = (color: string, options?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), ...options });
const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, parent?: THREE.Object3D) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); mesh.position.set(x, y, z); parent?.add(mesh); return mesh;
};
function doors(style: FrontStyle, frontDecorId = 'egger-u702-st9') {
  const design = { ...createEditorState(platform), doors: 'hinged' as const, fronts: { style } };
  design.materials = { ...defaultMaterials(), frontDecorId, linkedDecors: false };
  const materials = createCabinetMaterials(PLATFORM_STUDIO, { M }, design), geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => design);
  return renderCabinetDoors(design, geometry.widths(), new THREE.Group(), box, () => new THREE.Group(), { M }, materials.front, materials.hardware) as THREE.Object3D[];
}
const kinds = (pivot: THREE.Object3D) => pivot.children.map(c => c instanceof THREE.LineSegments ? 'line' : c instanceof THREE.Mesh ? 'mesh' : 'group');

test('every door style draws a leaf as one mesh with no line round it, as a drawer front is; a handle rail has no handle', () => {
  const slab = doors('slab').map(kinds);
  assert.ok(slab.length && slab.every(k => k.filter(x => x === 'mesh').length === 1 && !k.includes('line')));
  for (const { key } of FRONT_STYLES) {
    const pivots = doors(key);
    pivots.forEach((p, i) => {
      const k = kinds(p);
      assert.equal(k.filter(x => x === 'mesh').length, 1, `${key}: one mesh`);
      assert.ok(!k.includes('line'), `${key}: no line`);
      assert.equal(k.filter(x => x === 'group').length, key === 'rail' ? 0 : slab[i]!.filter(x => x === 'group').length, `${key}: its handle`);
    });
  }
});

test('a styled leaf keeps its size and thickness; its detail is in its mesh', () => {
  for (const { key } of FRONT_STYLES.filter(s => s.key !== 'slab')) for (const pivot of doors(key)) {
    const mesh = pivot.children.find(c => c instanceof THREE.Mesh) as THREE.Mesh;
    mesh.geometry.computeBoundingBox();
    const size = mesh.geometry.boundingBox!.getSize(new THREE.Vector3());
    assert.ok(Math.abs(size.z - 1.8) < .01, `${key}: 18 mm thick (${size.z})`);
    assert.ok(mesh.geometry.getAttribute('position').count > 36, `${key}: more than a plain box`);
  }
});

test('a style drawn in a decor it is not made in is a slab', () => {
  const points = (style: FrontStyle) => doors(style, 'egger-h1318-st10').map(p => (p.children.find(c => c instanceof THREE.Mesh) as THREE.Mesh).geometry.getAttribute('position').count);
  assert.deepEqual(points('shaker'), points('slab'), 'the slab\'s own shape');
});

test('a handle-rail door has no handle on the hardware list, in Make or in its details: its profile is listed by length', async () => {
  const { hardwareList } = await import('../../src/build/domain/drawings/hardware-list');
  const { placePieces } = await import('../../src/layout/domain/room-pieces');
  const { makePiece } = await import('../../src/build/domain/make-parts');
  const { doorFacts } = await import('../../src/checks/domain/drawings/door-facts');
  const design = { ...createEditorState(platform), w: 100, doors: 'hinged' as const, fronts: { style: 'rail' as const } };
  design.materials = { ...defaultMaterials(), frontDecorId: 'egger-u702-st9', linkedDecors: false };
  const input = { pieces: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, design }] }, rows = hardwareList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, input)).flatMap(t => t.rows);
  assert.ok(!rows.some(r => r[0] === 'Handle'), 'no handle');
  const profile = rows.find(r => r[0] === 'Handle rail profile')!;
  assert.ok(profile && Number(profile[2]) === 2 && /mm long$/.test(profile[1]!), 'a profile for each of the two doors');
  assert.ok(!makePiece(PLATFORM_STUDIO, input, 1)!.fittings.some(f => f.kind === 'handle'), 'none drilled');
  const facts = doorFacts(PLATFORM_STUDIO, input, 1, '0.0.0')!;
  assert.equal(facts.handle, null); assert.equal(facts.grip, 'Handle rail');
  // The same doors as slabs keep their handles.
  const slab = { ...design, fronts: undefined };
  assert.ok(hardwareList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, { pieces: [{ ...input.pieces[0]!, design: slab }] })).flatMap(t => t.rows).some(r => r[0] === 'Handle'));
});

test('a leaf\'s own handle-rail style reaches the hardware list and the piece\'s hardware, as it reaches 3D and Make', async () => {
  const { hardwareList } = await import('../../src/build/domain/drawings/hardware-list');
  const { placePieces } = await import('../../src/layout/domain/room-pieces');
  const { makePiece } = await import('../../src/build/domain/make-parts');
  const { pieceHardware } = await import('../../src/furniture/domain/hardware/piece-hardware');
  const design = { ...createEditorState(platform), w: 100, doors: 'hinged' as const, fronts: { leaves: { '0.0.0': { style: 'rail' as const }, '0.0.1': { style: 'rail' as const } } } };
  design.materials = { ...defaultMaterials(), frontDecorId: 'egger-u702-st9', linkedDecors: false };
  const input = { pieces: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, design }] }, rows = hardwareList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, input)).flatMap(t => t.rows);
  assert.equal(Number(rows.find(r => r[0] === 'Handle rail profile')?.[2]), 2, 'both leaves are handle rails');
  assert.ok(!makePiece(PLATFORM_STUDIO, input, 1)!.fittings.some(f => f.kind === 'handle'), 'none drilled');
  const { HANDLE_ENTRY } = await import('../../src/catalogue/domain/hardware/hardware-registry');
  assert.ok(!pieceHardware(PLATFORM_STUDIO, design).includes(HANDLE_ENTRY), 'no handle among the piece\'s hardware');
  assert.ok(pieceHardware(PLATFORM_STUDIO, { ...design, fronts: undefined }).includes(HANDLE_ENTRY), 'as slabs, it takes handles');
});

test('a handle-rail leaf its grip does not fit (a sloped top) is made as a slab everywhere: a handle in 3D, Make, the lists and its details', async () => {
  const { hardwareList } = await import('../../src/build/domain/drawings/hardware-list');
  const { placePieces } = await import('../../src/layout/domain/room-pieces');
  const { makePiece } = await import('../../src/build/domain/make-parts');
  const { pieceHardware } = await import('../../src/furniture/domain/hardware/piece-hardware');
  const { HANDLE_ENTRY } = await import('../../src/catalogue/domain/hardware/hardware-registry');
  const { doorFacts } = await import('../../src/checks/domain/drawings/door-facts');
  const design = { ...createEditorState(platform), w: 100, h: 220, n: 1, wt: [1], secs: [[]], doors: 'hinged' as const, fronts: { style: 'rail' as const },
    shape: { template: 'sloped' as const, top: [{ x: 0, y: 220 }, { x: 100, y: 160 }] } };
  design.materials = { ...defaultMaterials(), frontDecorId: 'egger-u702-st9', linkedDecors: false };
  const materials = createCabinetMaterials(PLATFORM_STUDIO, { M }, design), geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => design);
  const pivots = renderCabinetDoors(design, geometry.widths(), new THREE.Group(), box, () => new THREE.Group(), { M }, materials.front, materials.hardware) as THREE.Object3D[];
  const drawn = pivots.filter(p => p.children.some(c => c.userData.handle)).length;
  const input = { pieces: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, design }] };
  const drilled = makePiece(PLATFORM_STUDIO, input, 1)!.fittings.filter(f => f.kind === 'handle').length;
  const rows = hardwareList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, input)).flatMap(t => t.rows);
  assert.ok(pivots.length > 0 && drawn === pivots.length, `every sloped leaf has its handle in 3D (${drawn} of ${pivots.length})`);
  assert.equal(drilled, drawn, 'Make drills each');
  assert.ok(!rows.some(r => r[0] === 'Handle rail profile'), 'no rail profile listed');
  assert.ok(pieceHardware(PLATFORM_STUDIO, design).includes(HANDLE_ENTRY));
  assert.equal(doorFacts(PLATFORM_STUDIO, input, 1, '0.0.0')?.grip, undefined);
});

/** A style of each geometry, its numbers as a business might set them (test-only). */
const SAMPLES: Record<string, Record<string, number | string>> = {
  'mock-inframe': { insetMm: 60, grooveWidthMm: 6, grooveDepthMm: 3 },
  grooved: { grooveShape: 'v', grooveWidthMm: 6, grooveDepthMm: 3, pitchMm: 100, direction: 'vertical', remainder: 'ends', rhythm: 'leaf' },
  slatted: { slatWidthMm: 30, gapMm: 10, slatDepthMm: 8, direction: 'vertical', backing: 'board', remainder: 'ends', rhythm: 'leaf' },
  louvre: { frameMm: 60, slatWidthMm: 40, gapMm: 10, angleDeg: 45, remainder: 'ends' },
  'framed-infill': { frameMm: 60 },
  'aluminium-frame': { profileWidthMm: 20 },
  raised: { frameMm: 70, recessMm: 8, raiseMm: 35, panelEdge: 'ogee' },
  arched: { frameMm: 70, recessMm: 6, archMm: 120 },
  rounded: { curve: 'arc', cornerMm: 40, which: 'all' },
};
/** The infill a sample of a geometry that holds one is given: a platform glass. */
const INFILLS: Record<string, string> = { 'framed-infill': 'agc-glass-planibel-grey-float', 'aluminium-frame': 'agc-glass-imagin-flutes-reeded' };
const sampleStyle = async (geometry: string) => {
  const { frontGeometry } = await import('../../src/furniture/domain/wardrobe/front-geometries');
  const numbers = SAMPLES[geometry]!, fields = frontGeometry(geometry)!.numbers.map(f => f.key);
  assert.deepEqual(Object.keys(numbers).sort(), [...fields].sort(), `${geometry}: the sample has its geometry's numbers`);
  return { key: `test-${geometry}`, name: geometry, geometry, numbers, decors: ['unicolor_matte'] as const };
};

test('each new geometry draws a 60 × 90 cm leaf as one geometry per material, inside the leaf and its thickness, with its lines', async () => {
  const { styledFront, styleLines } = await import('../../src/view-3d/presentation/front-style-geometry');
  const outline = [{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 90 }, { x: 0, y: 90 }];
  for (const geometry of Object.keys(SAMPLES)) {
    const style = { ...await sampleStyle(geometry), ...(INFILLS[geometry] ? { infill: INFILLS[geometry] } : {}) }, drawn = styledFront(outline, 1.8, style)!;
    // One geometry per material: the leaf's own face (or an aluminium frame's metal), and an infill where it holds one.
    const meshes = [drawn.face, drawn.metal, drawn.infill].filter(g => g !== null);
    assert.equal(meshes.length, INFILLS[geometry] ? 2 : 1, `${geometry}: its draws`);
    assert.ok(!!drawn.face !== !!drawn.metal && !!drawn.infill === !!INFILLS[geometry], `${geometry}: face or frame, and its infill`);
    const box = new THREE.Box3();
    for (const g of meshes) { g.computeBoundingBox(); box.union(g.boundingBox!); }
    assert.ok(box.min.x >= -1e-6 && box.max.x <= 60 + 1e-6 && box.min.y >= -1e-6 && box.max.y <= 90 + 1e-6, `${geometry}: inside the leaf`);
    assert.ok(Math.abs(box.min.z + .9) < 1e-6 && Math.abs(box.max.z - .9) < 1e-6, `${geometry}: 18 mm thick (${box.min.z}, ${box.max.z})`);
    const lines = styleLines(outline, style);
    assert.ok(lines.loops.length + lines.runs.length > 0, `${geometry}: its detail as lines`);
  }
});

test('each new geometry: a sample here, fits a 60 × 90 cm leaf and not a 5 cm one, and hangs as decision 5 says', async () => {
  const { FRONT_GEOMETRIES, styleFits, frontGeometry } = await import('../../src/furniture/domain/wardrobe/front-geometries');
  const { FRONT_OVERLAYS } = await import('../../src/design/domain/wardrobe/front-settings');
  const platform = ['slab', 'shaker', 'grip'], framed = ['louvre', 'framed-infill', 'aluminium-frame', 'raised', 'arched'];
  assert.deepEqual(FRONT_GEOMETRIES.map(g => g.key).filter(k => !platform.includes(k)).sort(), Object.keys(SAMPLES).sort(), 'every new geometry is drawn above');
  for (const geometry of Object.keys(SAMPLES)) {
    const style = await sampleStyle(geometry);
    assert.ok(styleFits(style, { width: 60, height: 90, rectangular: true }) && !styleFits(style, { width: 5, height: 5, rectangular: true }), `${geometry}: fits`);
    const hung = FRONT_OVERLAYS.filter(o => frontGeometry(geometry)!.overlays(o, style.numbers)).map(o => o.key);
    assert.deepEqual(hung, framed.includes(geometry) ? ['full', 'inset'] : ['full', 'half', 'inset'], `${geometry}: its overlays`);
  }
});

test('a grooved front\'s grooves keep one rhythm along a row when its rhythm says so, else are centred on each leaf', async () => {
  const { styleLines } = await import('../../src/view-3d/presentation/front-style-geometry');
  const style = await sampleStyle('grooved'), leaf = [{ x: 0, y: 0 }, { x: 45, y: 0 }, { x: 45, y: 90 }, { x: 0, y: 90 }];
  const at = (offsetCm: number, rhythm: string) => styleLines(leaf, { ...style, numbers: { ...style.numbers, rhythm } }, { offsetCm }).runs.map(r => r[0]!.x + offsetCm);
  const row = [...at(0, 'row'), ...at(45.3, 'row')];
  assert.ok(row.every(x => Math.abs(((x * 10) % 100 + 100) % 100 - 97) < 1e-6), `on one 100 mm grid from the piece's left edge: ${row}`);
  const own = at(0, 'leaf');
  assert.ok(Math.abs(own[0]! - (45 - own.at(-1)!)) < .11, 'centred on the leaf');
});

test('open slats stand on two battens; a slatted front counts its slats by the division rule', async () => {
  const { styledFront, styleLines } = await import('../../src/view-3d/presentation/front-style-geometry');
  const style = await sampleStyle('slatted'), outline = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 90 }, { x: 0, y: 90 }];
  // 400 mm: 10 slats of 30 with 9 gaps of 10 take 390, 5 mm at each end: 9 gaps drawn as lines.
  assert.equal(styleLines(outline, style).runs.length, 9);
  const open = styledFront(outline, 1.8, { ...style, numbers: { ...style.numbers, backing: 'none' } })!.face!;
  open.computeBoundingBox();
  assert.ok(Math.abs(open.boundingBox!.min.z + .9) < 1e-6, 'the battens reach the back');
});

test('a V or rounded groove is its width at the face, and meets its bottom at its middle', async () => {
  const { styledFront, styleLines } = await import('../../src/view-3d/presentation/front-style-geometry');
  const outline = [{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 90 }, { x: 0, y: 90 }];
  for (const grooveShape of ['v', 'round', 'square']) for (const direction of ['vertical', 'horizontal']) {
    const base = await sampleStyle('grooved'), style = { ...base, numbers: { ...base.numbers, grooveShape, direction } };
    const face = styledFront(outline, 1.8, style)!.face!, position = face.getAttribute('position');
    const across = direction === 'vertical', at = (i: number) => across ? position.getX(i) : position.getY(i);
    const top: number[] = [], bottom: number[] = [];
    for (let i = 0; i < position.count; i++) if (Math.abs(position.getZ(i) - .9) < 1e-4) top.push(at(i)); else if (Math.abs(position.getZ(i) - .6) < 1e-4) bottom.push(at(i));
    for (const run of styleLines(outline, style).runs) {
      const middle = across ? run[0]!.x : run[0]!.y;
      // At the face (positions are 32-bit floats): an edge at each side of the groove, 3 mm from its middle, and nothing in between.
      assert.ok([-.3, .3].every(d => top.some(x => Math.abs(x - middle - d) < 1e-4)) && !top.some(x => Math.abs(x - middle) < .3 - 1e-4),
        `${grooveShape} ${direction}: 6 mm at the face, at ${middle}`);
      if (grooveShape !== 'square') assert.ok(bottom.some(x => Math.abs(x - middle) < 1e-4), `${grooveShape} ${direction}: its sides meet at its middle`);
    }
  }
});

test('a mirror infill is drawn as a mirror leaf\'s mirror; a glass one as its pane alone', async () => {
  const { styledPanel } = await import('../../src/view-3d/presentation/front-style-geometry');
  const { createDecorMaterial } = await import('../../src/view-3d/presentation/cabinet-materials');
  const { getDecor } = await import('../../src/catalogue/domain/materials/decor-catalog');
  const outline = [{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 90 }, { x: 0, y: 90 }];
  for (const [geometry, infill, mirror] of [['framed-infill', 'agc-glass-mirox-silver-mnge', true], ['aluminium-frame', 'agc-glass-mirox-bronze-mnge', true],
    ['framed-infill', 'agc-glass-planibel-grey-float', false]] as const) {
    const style = { ...await sampleStyle(geometry), infill }, parent = new THREE.Group();
    styledPanel(outline, 1.8, 0, style, { face: M('#ccc'), metal: () => M('#333'), infill: id => createDecorMaterial({ M }, getDecor(PLATFORM_STUDIO, id)) }, parent);
    assert.equal(parent.children.some(c => c.userData.planarMirror), mirror, `${geometry} with ${infill}`);
  }
});

test('light and dark fronts shade the actual relief, leaving the raised face at its original finish', () => {
  for (const id of ['egger-w1100-st9', 'egger-u963-st9', 'alpi-10-87-open-pore']) {
    for (const style of ['shaker', 'slim', 'arched', 'fluted', 'slatted', 'rail']) {
      const panel = doors(style, id)[0]!.children.find(c => c instanceof THREE.Mesh) as THREE.Mesh;
      const shade = panel.geometry.getAttribute('frontCavity');
      assert.ok(shade, id + ' ' + style);
      assert.equal(Math.min(...shade.array), 0);
      assert.ok(Math.max(...shade.array) > .3);
      assert.ok(!Array.isArray(panel.material) && panel.material.userData.frontRelief);
    }
  }
});
