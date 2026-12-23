import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { pieceRunner } from '../../src/catalogue/domain/hardware/piece-runner';
import { parameter, parameterRange } from '../../src/furniture/domain/construction/parameters';
import { pieceConstruction } from '../../src/setup/domain/construction/piece-construction';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import {
  backFaceOf, baseDepthOf, interiorDepth, partitionDepthOf, wardrobeBackThickness,
} from '../../src/furniture/domain/wardrobe/carcass';
import { fittingDepthOf } from '../../src/furniture/domain/wardrobe/door-fit';
import { drawerExtension } from '../../src/furniture/domain/wardrobe/drawer-runners';
import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';
import { constructionDetails } from '../../src/documents/domain/construction-details';
import { cuttingList } from '../../src/build/domain/drawings/cutting-list';
import { placePieces } from '../../src/layout/domain/room-pieces';
import type { Dimensions, View } from '../../src/basics/domain/drawings/drawing';
import { resolveMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createProject } from '../../src/design/domain/project/project';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { alone } from './rule-fixtures';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';
const { projectToScene, sceneToProject } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });

/** B12: the back's thickness, the groove lip and the two setbacks are the piece's own (back-values.ts), saved in mm. */

const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} is not ${b}`);
const assign = (key: Parameters<typeof parameter>[0], design: EditorDesign, value: number) => {
  const next = parameter(key).assign!(design, value, PLATFORM_STUDIO);
  assert.ok(next, `${key} ${value}`);
  return next as EditorDesign;
};
/** Two bays, so the piece has a partition; a drawer in the second. A piece keeps six bay weights and spaces. */
const twoBays = (over: Partial<EditorDesign> = {}): EditorDesign => ({
  ...createInitialDesign(), w: 160, h: 220, n: 2, secs: [[{ k: 'shelf', h: 40 }], [{ k: 'drawer', h: 20 }], [], [], [], []], ...over,
} as EditorDesign);
const grooved = (design: EditorDesign): EditorDesign => ({ ...design, construction: { joints: 'confirmat', back: 'grooved' } });
const nailed = (design: EditorDesign): EditorDesign => ({ ...design, construction: { joints: 'confirmat', back: 'nailed' } });
const make = (design: EditorDesign) => {
  const mp = makePiece(PLATFORM_STUDIO, alone(design), 1);
  assert.ok(mp, 'Make builds the piece');
  return mp;
};
const stateOf = (design: EditorDesign) => ({ ...design });
const roundTrip = (design: EditorDesign) => {
  const scene = { activeWardrobe: 1, nextWardrobeId: 2, wardrobes: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, state: stateOf(design), chosen: nothingChosen() }] };
  return projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('p', 'Backs'), scene))))!.wardrobes[0]!.state;
};
const dimsOf = (view: View) => view.items.filter((i): i is Dimensions => i.kind === 'dims');

test('backs · defaults: a 6 mm back, a 6 mm lip, 5 mm partition and 14 mm fitting setbacks', () => {
  const wardrobe = pieceConstruction(PLATFORM_STUDIO, createInitialDesign());
  assert.deepEqual([wardrobe.backThickness, wardrobe.backGrooveLip, wardrobe.partitionSetback, wardrobe.fittingSetback], [6, 6, 5, 14]);
  const kitchen = pieceConstruction(PLATFORM_STUDIO, createKitchenDesign(PLATFORM_STUDIO, 'base'));
  assert.deepEqual([kitchen.backThickness, kitchen.backGrooveLip, kitchen.partitionSetback], [6, 6, 5]);
  assert.equal(kitchen.fittingSetback, undefined, 'kitchen shelves keep their own setback');
  const legacy = { ...createInitialDesign(), construction: { joints: 'confirmat', back: 'nailed', panelThicknessMm: 19 } } as EditorDesign;
  assert.equal(pieceConstruction(PLATFORM_STUDIO, legacy).backThickness, undefined, 'an old whole-piece stock: the setting does not apply');
  near(wardrobeBackThickness(PLATFORM_STUDIO, legacy), 1.9, 'its back still follows the carcass');
  assert.equal(parameter('backThickness').assign!(legacy, 6, PLATFORM_STUDIO), null, 'nor can it be set there');
});

test('backs · an 8 mm grooved back with a 6 mm lip on a 60 cm wardrobe', () => {
  const design = assign('backThickness', grooved(twoBays()), 8);
  assert.equal(design.construction?.backThicknessMm, 8);
  near(wardrobeBackThickness(PLATFORM_STUDIO, design), .8, 'back');
  near(backFaceOf(PLATFORM_STUDIO, design), 1.4, 'the back stands 6 mm in and is 8 mm thick');
  near(fittingDepthOf(PLATFORM_STUDIO, design).depth, 57.2, 'fitting depth 60 − 1.4 − 1.4');
  near(interiorDepth(PLATFORM_STUDIO, design), 58.6, 'interior depth');
  assert.equal(drawerExtension(pieceRunner(PLATFORM_STUDIO, {}), 60, backFaceOf(PLATFORM_STUDIO, design)), 55, '57.6 cm left: still a 55 cm runner');
  near(partitionDepthOf(PLATFORM_STUDIO, design).z0, 1.4, 'a partition stops in front of the back');
  near(baseDepthOf(PLATFORM_STUDIO, design).z0, .8, 'the base envelope starts at the back’s thickness, as cabinetBoards cuts it');

  const mp = make(design), back = mp.boards.find(b => b.name === 'Back')!;
  near(back.z0, .6, 'back rear'); near(back.z1, 1.4, 'back face'); near(back.cut.thickness, .8, 'back thickness');
  const base = mp.boards.findIndex(b => b.name === 'Base'), partition = mp.boards.findIndex(b => b.name === 'Partition');
  near(mp.boards[base]!.z0, 0, 'the base runs to the rear');
  const groove = mp.grooves.find(g => g.board === base);
  assert.ok(groove, 'and is grooved');
  near(groove.hi[2]! - groove.lo[2]!, .8, 'the groove is 8 mm wide');
  near(groove.lo[2]!, .6, 'and stands its lip in');
  near(mp.boards[partition]!.z0, 1.4, 'the back runs behind the partition');
  assert.ok(!mp.grooves.some(g => g.board === partition), 'which is not grooved for it');
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp).map(f => f.what), []);

  const rows = cuttingList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, alone(design))).flatMap(t => t.rows).filter(r => r[1] === 'Back');
  assert.equal(rows.length, 1);
  assert.ok(rows[0]!.some(cell => cell === 'Back panel 8'), `the back is cut 8 mm, named by its cut: ${rows[0]!.join(' | ')}`);

  assert.deepEqual(roundTrip(design).construction, design.construction, 'save and reload');
});

test('backs · a thicker back leaves a shallow drawer a shorter runner, and Make’s box agrees', () => {
  // A kitchen drawer unit: its fronts are applied, so Make sizes the box from the carcass front as drawerExtension does.
  // (A wardrobe's inner drawer is sized from its own front, set further in.)
  const shallow = { ...createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers'), d: 57 } as EditorDesign;
  const thin = nailed(shallow), thick = assign('backThickness', grooved(shallow), 8);
  assert.equal(drawerExtension(pieceRunner(PLATFORM_STUDIO, {}), 57, backFaceOf(PLATFORM_STUDIO, thin)), 55, 'nailed 6 mm: 55.4 cm left');
  assert.equal(drawerExtension(pieceRunner(PLATFORM_STUDIO, {}), 57, backFaceOf(PLATFORM_STUDIO, thick)), 50, 'grooved 8 mm with a 6 mm lip: 54.6 cm left');
  for (const [design, runner] of [[thin, 55], [thick, 50]] as const) {
    const mp = make(design), box = mp.drawers[0]!;
    assert.ok(box, 'the drawer has a box');
    near(mp.boards[box.front]!.z1 - mp.boards[box.back]!.z0, runner, 'the box stands on the runner drawerExtension picks');
  }
});

test('backs · a nailed back stops at the nail; a grooved one takes a thicker back', () => {
  const plain = nailed(twoBays());
  assert.deepEqual(parameterRange(PLATFORM_STUDIO, plain, 'backThickness'), { min: 3, max: 8, limitedBy: { max: 'nail' } });
  let reason = '';
  assert.equal(parameter('backThickness').assign!(plain, 10, PLATFORM_STUDIO, { onReject: (_why, message) => { reason = message; } }), null);
  assert.match(reason, /10 mm is outside 3–8 mm/);
  const thick = assign('backThickness', grooved(twoBays()), 10);
  assert.equal(thick.construction?.backThicknessMm, 10);
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, make(thick)).map(f => f.what), []);
});

test('backs · a 10 mm partition setback and a 20 mm fitting setback', () => {
  const open = assign('partitionSetback', twoBays(), 10);
  for (const name of ['Base', 'Partition']) near(cabinetBoards(PLATFORM_STUDIO, open).find(b => b.name === name)!.z1, 59, `${name} stops 10 mm behind the front`);
  const hinged = assign('partitionSetback', twoBays({ doors: 'hinged' } as Partial<EditorDesign>), 10);
  near(cabinetBoards(PLATFORM_STUDIO, hinged).find(b => b.name === 'Partition')!.z1, 60, 'behind hinged doors the partition runs flush');
  near(cabinetBoards(PLATFORM_STUDIO, hinged).find(b => b.name === 'Base')!.z1, 59, 'the base still stops 10 mm behind');
  const shelves = assign('fittingSetback', nailed(twoBays()), 20);
  near(fittingDepthOf(PLATFORM_STUDIO, shelves).depth, 57.4, 'fitting depth 60 − 0.6 − 2.0');

  const details = (design: EditorDesign, title: string) => {
    const view = constructionDetails(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, alone(design))).flat().find(v => v.title.startsWith(title));
    assert.ok(view, title);
    return dimsOf(view);
  };
  const kitchen = assign('partitionSetback', createKitchenDesign(PLATFORM_STUDIO, 'base'), 10);
  assert.ok(details(kitchen, 'D2').some(d => d.stops.length === 2 && d.stops[1]! - d.stops[0]! === 10), 'D2 draws the base 10 mm back');
  const doors = assign('fittingSetback', assign('partitionSetback', twoBays({ doors: 'hinged' } as Partial<EditorDesign>), 10), 20);
  const [shelf] = details(doors, 'D4');
  assert.ok(shelf, 'D4 dimensions the shelf');
  // Measured from the shelf's front edge: the carcass front 20 mm on (the partition flush with it, no stop of its own).
  assert.deepEqual(shelf.stops.slice(0, 2), [0, 20], `D4: the shelf stops 20 mm behind the front (${shelf.stops.join()})`);
  assert.ok(!shelf.stops.includes(10), 'D4: the partition behind hinged doors is flush, not set back');
});

test('backs · the codec refuses a back stock that does not match the saved back', () => {
  const backed = { ...twoBays(), materials: { ...resolveMaterials(twoBays()), backingDecorId: 'egger-h3170-st12-backing-6' },
    construction: { joints: 'confirmat', back: 'nailed', stockBacked: ['back'], backThicknessMm: 6 } } as EditorDesign;
  assert.deepEqual(roundTrip(backed).construction, backed.construction, 'a matching back stock loads');
  const wrong = { ...backed, construction: { ...backed.construction!, backThicknessMm: 8 } } as EditorDesign;
  assert.throws(() => roundTrip(wrong), /Back stock must be a backing material that matches the saved back thickness/);
});
