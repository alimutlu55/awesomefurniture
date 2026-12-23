import type { DrawingInput } from '../../src/furniture/domain/placed-piece';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createProject } from '../../src/design/domain/project/project';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
import { cuttingList } from '../../src/build/domain/drawings/cutting-list';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { boardMass, boreableCm, isPane, substrateOf } from '../../src/catalogue/domain/materials/substrate';
import { designerPalettes } from '../../src/catalogue/domain/materials/designer-palettes';
import { decorCode, getDecor } from '../../src/catalogue/domain/materials/decor-catalog';
import { frontsProblems } from '../../src/furniture/domain/wardrobe/front-styles';
import { hinge } from '../../src/furniture/domain/wardrobe/hinge-rules';
import { buildHingeConfig } from '../../src/furniture/domain/wardrobe/hinge-kinematics';
import { createHingeAssembly3D } from '../../src/view-3d/presentation/hinge-3d';
import { Box3, MeshBasicMaterial } from 'three';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platform = studioContext(platformCatalog());

/** Glass and mirror (P1-16): a front material any style that allows it can use, per leaf. A pane of glass hangs on clamp
 * hinges with nothing drilled; a mirror on its carrier board hangs on cup hinges bored in the carrier. Designs with glass
 * doors open as they were. */

const MIRROR = 'agc-glass-mirox-silver-mnge';
const scene = (state: EditorDesign): EditorScene => ({ wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 });
const save = (s: EditorScene) => createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('p', 'P'), s));
const input = (design: EditorDesign): DrawingInput => ({ pieces: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, design }] });
function wardrobe(change: Partial<EditorDesign> = {}) {
  const s = createEditorState(platform);
  Object.assign(s, { w: 200, n: 2, wt: [1, 1, 1, 1, 1, 1], doors: 'hinged', secs: [[], [], [], [], [], []] }, change);
  return s;
}

test('designs with glass doors open and save unchanged', () => {
  const glassPalette = designerPalettes.find(p => getDecor(PLATFORM_STUDIO, p.materials.frontDecorId).category === 'glass_mirror');
  const states = [wardrobe({ doors: 'glass' }), ...(glassPalette ? [wardrobe({ doors: 'glass', materials: structuredClone(glassPalette.materials) })] : [])];
  for (const state of states) {
    const json = save(scene(state)), back = projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(json))!.wardrobes[0]!.state;
    assert.equal(back.doors, 'glass');
    assert.equal(save(projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(json))!), json);
    // Every leaf of a glass-door cabinet is glass: clamp hinges, nothing drilled.
    const rows = hardwareList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, input(back))).flatMap(t => t.rows).filter(r => /hinge/i.test(r[0]!));
    assert.deepEqual(rows.map(r => r[0]), [hinge(PLATFORM_STUDIO, 'glass').name]);
    assert.deepEqual(makePiece(PLATFORM_STUDIO, input(back), 1)!.holes.filter(h => h.kind === 'cup'), []);
  }
});

test('one mirror leaf among wood ones is a mirror on its carrier board: cup hinges bored in the carrier, as many as its weight takes, cut from mirror', () => {
  const s = wardrobe({ fronts: { leaves: { '0.0.0': { decor: MIRROR } } } }), pieces = placePieces(PLATFORM_STUDIO, input(s));
  const rows = hardwareList(PLATFORM_STUDIO, pieces).flatMap(t => t.rows).filter(r => /hinge/i.test(r[0]!)).map(r => [r[0], Number(r[2])]);
  // A mirror on a board is no pane: clamp hinges rated for 3 kg of glass do not carry it. Five hinges a wood leaf by its
  // height; the mirror leaf weighs more than five carry, so it takes six.
  assert.deepEqual(rows, [[hinge(PLATFORM_STUDIO, 'standard').name, 21]], 'cup hinges on every leaf, one more on the mirror');
  const piece = makePiece(PLATFORM_STUDIO, input(s), 1)!, doors = piece.boards.map((b, i) => ({ b, i })).filter(({ b }) => b.stock === 'door');
  const mirror = doors.filter(({ b }) => b.decorId === MIRROR);
  assert.equal(mirror.length, 1);
  const { b: leaf, i: at } = mirror[0]!, thickness = getDecor(PLATFORM_STUDIO, MIRROR).thicknessMm / 10;
  assert.ok(Math.abs(leaf.z1 - leaf.z0 - thickness) < 1e-9, 'at the mirror\'s thickness');
  assert.equal(substrateOf(PLATFORM_STUDIO, MIRROR, thickness).key, 'mirror');
  assert.equal(isPane(PLATFORM_STUDIO, MIRROR), false, 'a mirror on a carrier is a board door');
  const kg = boardMass(substrateOf(PLATFORM_STUDIO, MIRROR, thickness), leaf.cut.length * leaf.cut.width * leaf.cut.thickness), each = hinge(PLATFORM_STUDIO, 'standard').loadKg;
  assert.ok(kg > 5 * each && kg <= 6 * each, `${kg.toFixed(1)} kg is more than five hinges carry and no more than six`);
  const drilled = piece.holes.filter(h => h.board === at);
  assert.deepEqual(drilled.map(h => h.kind), Array(6).fill('cup'), 'six cups and nothing else: no handle screws through the glass');
  // The cups are bored in the carrier, behind the glass: what is left behind each is the carrier less the cup.
  assert.ok(drilled.every(h => boreableCm(PLATFORM_STUDIO, MIRROR, thickness) * 10 - h.depth >= 2), 'every cup leaves 2 mm of carrier or more');
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, piece).map(f => f.what), []);
  assert.ok(doors.filter(({ i }) => i !== at).every(({ i }) => piece.holes.filter(h => h.board === i && h.kind === 'cup').length === 5), 'the wood leaves keep their five cups');
  const cut = cuttingList(PLATFORM_STUDIO, pieces).flatMap(t => t.rows).filter(r => r[1] === 'Door' && r[6]!.includes(decorCode(getDecor(PLATFORM_STUDIO, MIRROR))));
  assert.equal(cut.length, 1, 'the cutting list lists the mirror leaf in mirror');
});

test('a leaf\'s decor must be a front decor its style allows', () => {
  assert.deepEqual(frontsProblems(platformStudio(), { leaves: { '0.0': { decor: MIRROR } } }, undefined), []);
  assert.match(frontsProblems(platformStudio(), { style: 'shaker', leaves: { '0.0': { decor: MIRROR } } }, undefined).join(), /shaker front cannot be made in/);
  assert.match(frontsProblems(platformStudio(), { leaves: { '0.0': { decor: 'nope' } } }, undefined).join(), /not a front decor/);
});

test('6 mm glass hinge clamp stays behind the glass front face', () => {
  const cfg = buildHingeConfig({
    kind: 'glass', doorThicknessCm: 0.6, revealCm: 0.3,
    uprightFaceX: -118.2, carcassFrontZ: 30, hingeEdgeX: -119.85, doorBackZ: 30.9,
    dir: 1, cupFromEdgeMm: null, plateSetbackMm: 37, maxAngleRad: 95 * Math.PI / 180,
  });
  const mat = new MeshBasicMaterial();
  const asm = createHingeAssembly3D(cfg, 1, 120, mat, mat);
  asm.group.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(asm.movingGroup);
  const doorFrontZ = cfg.doorBackZ + cfg.doorThicknessMm / 10;
  assert.ok(bounds.max.z <= doorFrontZ + 0.01, `glass clamp max.z (${bounds.max.z}) must not poke past door front (${doorFrontZ})`);
});
