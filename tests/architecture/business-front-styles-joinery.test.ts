import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { closedKitchen } from '../helpers/closed-kitchen';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { defaultMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { frontsProblems, madeStyle, resolveFronts } from '../../src/furniture/domain/wardrobe/front-styles';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { doorStyleHtml } from '../../src/doors/presentation/door-style-picker';
import { createCabinetMaterials } from '../../src/view-3d/presentation/cabinet-materials';
import { createDoorRenderer } from '../../src/view-3d/presentation/door-renderer';
import { worked } from '../helpers/worked';

/** B20 with joinery installed: its own front styles are offered in its studio only, and drawn from their numbers. Its own
 * file: it installs a catalog for the whole process. */
const fixture = (name: string) => deserializeBusinessProfile(readFileSync(new URL(`../fixtures/businesses/${name}.json`, import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business: 'joinery', profile: fixture('joinery'), assets: 'https://assets.example/joinery/' });
const testStudio = studioContext(testCatalog);
const { renderCabinetDoors } = createDoorRenderer({ studioCtx: testStudio });
const port = studioContext(testCatalog);
const SHAKER_80 = 'b:joinery:shaker-80';

function wardrobe(): EditorDesign {
  const state = { ...createEditorState(port), doors: 'hinged' } as EditorDesign;
  state.materials = { ...defaultMaterials(), frontDecorId: 'egger-u702-st9', linkedDecors: false };
  return state;
}

test('joinery · its Shaker 80/8 is offered, in the picker, on the piece and on one leaf', () => {
  assert.ok(port.offered('front-styles').some(e => e.id === SHAKER_80));
  assert.ok(doorStyleHtml(port).includes(`data-front-style="${SHAKER_80}"`) && doorStyleHtml(port).includes('>Shaker 80/8<'));
  const state = wardrobe(), commands = createDesignCommands(testStudio, worked(() => state), {}, { fittings: undefined, items: port, limits: port.limits });
  assert.ok(commands.setFrontStyle(SHAKER_80));
  assert.equal(resolveFronts(testStudio, state).style, SHAKER_80);
  assert.equal(madeStyle(testStudio, state).name, 'Shaker 80/8');
  assert.deepEqual(frontsProblems(studioContext(testCatalog), state.fronts!, undefined), []);
  assert.ok(commands.setLeafStyle('0.0.0', 'profiled'));
  assert.equal(madeStyle(testStudio, state, undefined, state.fronts?.leaves?.['0.0.0']?.style).key, 'profiled', 'a leaf of its own style');
});

test('joinery · its own style is not known to the platform or to another studio', () => {
  assert.equal(platformStudio().get('front-styles', SHAKER_80), undefined);
  const minimal = resolveCatalog(fixture('minimal') as never, { business: 'minimal' });
  assert.ok(minimal.ok && studioContext(minimal.catalog).get('front-styles', SHAKER_80) === undefined);
  const platform = studioContext(platformCatalog()), state = { ...createEditorState(platform), doors: 'hinged' } as EditorDesign;
  assert.equal(createDesignCommands(testStudio, worked(() => state), {}, { fittings: undefined, items: platform, limits: platform.limits }).setFrontStyle(SHAKER_80), false);
  assert.ok(frontsProblems(platformStudio(), { style: SHAKER_80 }, undefined).some(p => p.includes(SHAKER_80)));
});

test('joinery · its leaves are drawn from its numbers: 80 mm stiles', () => {
  const state = wardrobe();
  state.fronts = { style: SHAKER_80 };
  const M = (color: string) => new THREE.MeshStandardMaterial({ color });
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, parent?: THREE.Object3D) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); mesh.position.set(x, y, z); parent?.add(mesh); return mesh;
  };
  const materials = createCabinetMaterials(testStudio, { M }, state);
  const pivots = renderCabinetDoors(state, createWardrobeGeometry(testStudio, () => state).widths(), new THREE.Group(), box, () => new THREE.Group(), { M }, materials.front, materials.hardware);
  assert.ok(pivots.length > 0);
  for (const pivot of pivots) {
    const mesh = pivot.children.find(c => c instanceof THREE.Mesh) as THREE.Mesh;
    const xs = Array.from(mesh.geometry.getAttribute('position').array as ArrayLike<number>).filter((_, i) => i % 3 === 0), x0 = Math.min(...xs);
    assert.ok(xs.some(x => Math.abs(x - x0 - 8) < 1e-4), 'the frame\'s inner edge 8 cm in');
  }
});

test('joinery · its Slatted oak is offered and drawn from its numbers: one rhythm along a row of doors', async () => {
  const { styleLines } = await import('../../src/view-3d/presentation/front-style-geometry');
  const { frontStyle } = await import('../../src/furniture/domain/wardrobe/front-styles');
  const style = frontStyle(testStudio, 'b:joinery:slatted-oak')!;
  assert.ok(port.offered('front-styles').some(e => e.id === style.key) && doorStyleHtml(port).includes('>Slatted oak<'));
  const state = wardrobe();
  state.fronts = { style: style.key };
  assert.equal(madeStyle(testStudio, state).key, 'slab', 'not in a matte: it is made in veneers');
  assert.equal(madeStyle(testStudio, state, 'alpi-10-87-open-pore').key, style.key);
  const leaf = [{ x: 0, y: 0 }, { x: 49.7, y: 0 }, { x: 49.7, y: 200 }, { x: 0, y: 200 }];
  const gaps = (offsetCm: number) => styleLines(leaf, style, { offsetCm }).runs.map(r => Math.round((r[0]!.x + offsetCm) * 10));
  assert.ok([...gaps(1.9), ...gaps(52)].every(x => (x % 40 + 40) % 40 === 35), 'every gap on the row\'s 40 mm grid');
});

test('joinery · its Glazed frame holds the platform glass: each leaf a frame and a glass pane, two draws', () => {
  const state = wardrobe();
  state.fronts = { style: 'b:joinery:glazed-frame' };
  assert.ok(doorStyleHtml(port).includes('>Glazed frame<'));
  const M = (color: string) => new THREE.MeshStandardMaterial({ color });
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, parent?: THREE.Object3D) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); mesh.position.set(x, y, z); parent?.add(mesh); return mesh;
  };
  const materials = createCabinetMaterials(testStudio, { M }, state);
  const pivots = renderCabinetDoors(state, createWardrobeGeometry(testStudio, () => state).widths(), new THREE.Group(), box, () => new THREE.Group(), { M }, materials.front, materials.hardware);
  assert.ok(pivots.length > 0);
  for (const pivot of pivots) {
    const meshes = pivot.children.filter(c => c instanceof THREE.Mesh) as THREE.Mesh[];
    assert.equal(meshes.length, 2, 'its frame and its glass');
    assert.ok(meshes[0]!.material === materials.front && meshes[1]!.material !== materials.front, 'the frame in the fronts\' board, the pane in the glass');
  }
});

test('joinery · Make and the cut list name each front by its style and numbers: Shaker 80/8, Slatted oak 30/10, Glazed frame 60', async () => {
  const { makePiece } = await import('../../src/build/domain/make-parts');
  const { cuttingList } = await import('../../src/build/domain/drawings/cutting-list');
  const { materialSchedule } = await import('../../src/documents/domain/material-schedule');
  const { placePieces } = await import('../../src/layout/domain/room-pieces');
  const { createMakeExport, partsListCsv } = await import('../../src/documents/presentation/make/make-export');
  const { cutListCsv, makePdf } = createMakeExport({ studioCtx: testStudio });
  const { cutLayout } = await import('../../src/build/domain/make-cut-layout');
  const { PLATFORM_SHEET } = await import('../../src/furniture/domain/make/stock-sheet');
  for (const [id, label, decor] of [['shaker-80', 'Shaker 80/8', 'egger-u702-st9'], ['slatted-oak', 'Slatted oak 30/10', 'alpi-10-87-open-pore'],
    ['glazed-frame', 'Glazed frame 60', 'egger-u702-st9']] as const) {
    const state = { ...wardrobe(), fronts: { style: `b:joinery:${id}` } } as EditorDesign;
    state.materials = { ...state.materials!, frontDecorId: decor };
    const input = { pieces: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, design: state }] }, piece = makePiece(testStudio, input, 1)!;
    const doors = piece.parts.filter(p => p.stock === 'door');
    assert.ok(doors.length && doors.every(p => p.name === `Door, ${label}`), `${id}: Make's parts (${doors.map(p => p.name)})`);
    assert.ok(cuttingList(testStudio, placePieces(testStudio, input)).flatMap(t => t.rows).some(r => r[1] === `Door, ${label}`), `${id}: the cutting list`);
    assert.ok(cutListCsv(piece, d => d, 0).includes(`Door, ${label}`) && partsListCsv(piece, d => d).includes(`Door, ${label}`), `${id}: Make's CSV`);
    const pdf = Buffer.from(makePdf(piece, { title: 'W', material: d => d, band: 0, cut: cutLayout(testStudio, piece.parts, PLATFORM_SHEET), producer: 'Atelier du Bois' })).toString('latin1');
    assert.ok(pdf.toLowerCase().includes(Buffer.from(`Door, ${label}`, 'latin1').toString('hex')), `${id}: Make's PDF (its text, as the PDF writes it)`);
    assert.ok(materialSchedule(testStudio, placePieces(testStudio, input)).flatMap(t => t.rows).some(r => r[1] === 'Front style' && r[2] === label), `${id}: the material schedule`);
  }
});

test('joinery · a kitchen unit\'s two doors in Slatted oak keep one rhythm across the joint, as a wardrobe\'s do', async () => {
  const { FRONT_BUILDERS, styleLines } = await import('../../src/view-3d/presentation/front-style-geometry');
  // The unit's doors are the door system's: drawn by the door renderer, as a wardrobe's (front-style-probe.ts).
  const { renderDoorHandles } = await import('./front-style-probe');
  const { cabinetDoorLeaves } = await import('../../src/furniture/domain/wardrobe/door-layout');
  const { sectionWidths } = await import('../../src/furniture/domain/wardrobe/shape/wardrobe-shape');
  const { frontStyle } = await import('../../src/furniture/domain/wardrobe/front-styles');
  const style = frontStyle(testStudio, 'b:joinery:slatted-oak')!, unit = closedKitchen('base', testStudio);
  unit.w = 80;
  unit.fronts = { style: style.key };
  unit.materials = { ...unit.materials!, frontDecorId: 'alpi-10-87-open-pore' };
  const calls: { outline: readonly { x: number; y: number }[]; offsetCm: number }[] = [], parts = FRONT_BUILDERS.slatted.parts;
  FRONT_BUILDERS.slatted.parts = (outline, t, n, at) => { calls.push({ outline, offsetCm: at.offsetCm }); return parts(outline, t, n, at); };
  try { renderDoorHandles(unit, testStudio); } finally { FRONT_BUILDERS.slatted.parts = parts; }
  assert.equal(calls.length, 2, 'two doors drawn in it');
  const lefts = cabinetDoorLeaves(testStudio, unit, sectionWidths(testStudio, unit)).map(l => l.x0);
  const gaps = calls.flatMap(({ outline, offsetCm }, n) => {
    const x0 = Math.min(...outline.map(p => p.x));
    assert.ok(Math.abs(offsetCm - lefts[n]!) < 1e-9, 'each measured from the unit\'s left face');
    return styleLines(outline, style, { offsetCm }).runs.map(r => (r[0]!.x - x0 + offsetCm) * 10);
  });
  // A door starts half a 3 mm reveal in (1.5 mm): its slats are whole millimetres on the door (divideRun), so they keep the
  // unit's 40 mm grid to within half a millimetre.
  const off = (mm: number) => Math.abs((((mm - 35) % 40) + 60) % 40 - 20);
  assert.ok(gaps.length > 10 && gaps.every(x => off(x) <= .5 + 1e-9), `every gap on the unit's 40 mm grid: ${gaps.map(x => x.toFixed(1))}`);
});
