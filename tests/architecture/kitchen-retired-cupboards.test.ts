import { test } from 'node:test';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import assert from 'node:assert/strict';
import { cupboard, savedPiece, savedProject, type SavedItem, type SavedKitchen } from '../helpers/production-kitchens';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { readCupboards } from '../../src/saving/infrastructure/serialization/retired-shelves';
import { createProjectMigrations } from '../../src/saving/infrastructure/serialization/project-migrations';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { createProject, type ProjectDocument } from '../../src/design/domain/project/project';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { nothingChosen, type EditorScene, startingScene } from '../../src/editing/application/projects/editor-scene';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { makePlacedPiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { cabinetDoorLeaves, cabinetDoors } from '../../src/furniture/domain/wardrobe/door-layout';
import { sectionWidths } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { migrateKitchenDoors } from '../../src/furniture/domain/kitchen/kitchen-migration';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { horizontalDividerUnderside } from '../../src/furniture/domain/wardrobe/carcass';

/**
 * Kitchens saved by production (`main`): a unit saved `doors: 'none'`, its door a `cupboard` item's own, with the shelves
 * main drew inside it (never saved). Read now, each unit opens as main showed it: a door where each cupboard was (the hinge
 * side kept), its shelves as loose shelf boards on pins at main's heights, one door over them. The numbers main gives are
 * Make's for the same documents on origin/main (ab2a933a): its "Cupboard door" boards, its shelf boards (bottom, cm from
 * the floor) and its hinges, handles and shelf pins.
 */
const known = platformStudio();
const { projectToScene, sceneToProject } = createEditorMapper({ studioCtx: known });
const { parseProject, parseStoredProject } = createProjectCodec({ studioCtx: known });
const { migrateProject } = createProjectMigrations({ studioCtx: known });
const pan: SavedItem = { k: 'pan', h: 28, purpose: 'cookware' };
const oven: SavedItem = { k: 'oven', h: 60, purpose: 'appliance' };
const microwave: SavedItem = { k: 'microwave', h: 38, purpose: 'appliance' };

interface Main { /** Its door boards: each leaf. */ readonly doors: number; readonly shelves: readonly number[]; readonly hinge: number; readonly handle: number; readonly pin: number }
interface Case {
  readonly name: string; readonly saved: SavedKitchen; readonly main: Main;
  /** The doors hung now, and their leaves' hinge sides. */
  readonly hung: number; readonly leaves: readonly ('left' | 'right')[];
  /** Where main's differs, by the rule that one space takes one door. */
  readonly boards?: number;
}
const CASES: Case[] = [
  { name: 'a wall unit with one cupboard', hung: 1, saved: { unit: 'upper', w: 112, h: 50, d: 58, bays: [[cupboard(46.4)]] },
    main: { doors: 2, shelves: [24.1], hinge: 4, handle: 2, pin: 4 }, leaves: ['left', 'right'] },
  { name: 'a base unit with a cupboard in each of two bays', hung: 2, saved: { unit: 'base', w: 120, h: 90, d: 58, bays: [[cupboard(74.4)], [cupboard(74.4)]] },
    main: { doors: 2, shelves: [33.7, 58.5, 33.7, 58.5], hinge: 4, handle: 2, pin: 16 }, leaves: ['left', 'right'] },
  { name: 'a wall unit with a cupboard in one of two bays', hung: 1, saved: { unit: 'upper', w: 100, h: 72, d: 35, bays: [[cupboard(68.4)], []] },
    main: { doors: 1, shelves: [23.7, 46.5], hinge: 2, handle: 1, pin: 8 }, leaves: ['left'] },
  { name: 'an oven tower 50 × 215', hung: 2, saved: { unit: 'tall', w: 50, h: 215, d: 58, plinthHeight: 8, bays: [[pan, cupboard(52.4), oven, microwave, cupboard(25)]] },
    main: { doors: 2, shelves: [63.1], hinge: 4, handle: 3, pin: 4 }, leaves: ['left', 'left'] },
  { name: 'an oven tower 60 × 260.5', hung: 2, saved: { unit: 'tall', w: 60, h: 260.5, d: 58, bays: [[pan, cupboard(52.4), oven, microwave, cupboard(66.5)]] },
    main: { doors: 2, shelves: [63.1, 220.55], hinge: 4, handle: 3, pin: 8 }, leaves: ['left', 'left'] },
  { name: 'a pantry 60 × 270', hung: 1, saved: { unit: 'tall', w: 60, h: 270, d: 58, bays: [[{ k: 'pantry', h: 198.4, purpose: 'food' }, cupboard(56, { y: 198.4 })]] },
    main: { doors: 1, shelves: [235.3], hinge: 2, handle: 2, pin: 4 }, leaves: ['left'] },
  { name: 'a base unit whose cupboard hinged right', hung: 1, saved: { unit: 'base', w: 50, h: 90, d: 58, bays: [[cupboard(74.4, { hinge: 'right' })]] },
    main: { doors: 1, shelves: [33.7, 58.5], hinge: 2, handle: 1, pin: 8 }, leaves: ['right'] },
  // Main drew a door on each cupboard; with no board between them they are one space now, so one door (migrateKitchenDoors).
  { name: 'a tall unit with two cupboards stacked, no board between', hung: 1, boards: 1, saved: { unit: 'tall', w: 60, h: 219, d: 58, bays: [[cupboard(100), cupboard(103.4)]] },
    main: { doors: 2, shelves: [42.2333, 75.5667, 134.75, 160.6, 186.45], hinge: 6, handle: 2, pin: 20 }, leaves: ['left'] },
];

const opened = (doc: ProjectDocument) => projectToScene(doc)!;
function made(scene: EditorScene) {
  const pieces = placePieces(known, { pieces: scene.wardrobes.map(w => ({ id: w.id, name: w.name, x: w.x, y: w.y, z: w.z, angle: w.angle, design: w.state })) });
  return makePlacedPiece(known, pieces[0]!, pieces)!;
}
const count = (list: readonly { name?: string; kind?: string; count?: number }[], name: string) =>
  list.filter(f => (f.name ?? f.kind) === name).reduce((n, f) => n + (f.count ?? 1), 0);
const near = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]!) < 1e-3);

for (const c of CASES) test(`main's kitchens · ${c.name}: its doors and shelves as main showed them, read again unchanged`, () => {
  const doc = parseProject(savedProject(c.saved)), state = opened(doc).wardrobes[0]!.state, widths = sectionWidths(known, state);
  assert.ok(!JSON.stringify(doc).includes('"cupboard"'), 'no cupboard is left');
  const doors = cabinetDoors(known, state, widths).filter(d => d.of > 0);
  assert.equal(doors.length, c.hung, 'a door where each cupboard was');
  assert.deepEqual(cabinetDoorLeaves(known, state, widths).map(l => l.hinge), c.leaves, 'its leaves, hinged as the cupboard was');
  const boards = state.dividers.filter(d => d.orientation === 'horizontal');
  assert.ok(boards.every(d => d.held === 'pins'), 'each shelf a loose board on pins, as main\'s were adjustable');
  const make = made(opened(doc));
  assert.equal(make.boards.filter(b => b.name === 'Door').length, c.boards ?? c.main.doors, 'Make: the doors\' leaves');
  const shelves = make.boards.filter(b => b.name === 'Shelf' && b.note === 'adjustable').map(b => b.y0);
  assert.ok(near(shelves, c.main.shelves), `Make: the shelves at main's heights (${shelves.join(', ')})`);
  if (c.boards === undefined) for (const kind of ['hinge', 'handle', 'pin'] as const) assert.equal(count(make.fittings, kind), c.main[kind], `Make: the ${kind}s main set out`);
  assert.deepEqual(verifyPiece(known, make), [], 'Make finds nothing wrong');
  // Read again, saved and opened again: the same; nothing left to migrate.
  assert.deepEqual(parseProject(structuredClone(doc)), doc, 'read again: the same');
  assert.equal(migrateProject(doc), doc, 'nothing left to migrate');
  assert.deepEqual(parseProject(sceneToProject(doc, opened(doc))), doc, 'saved and opened again: the same');
});

test('main\'s kitchens · a stored project (the account\'s saved session) reads the same as the project', () => {
  const doc = savedProject(CASES[0]!.saved), stored = parseStoredProject({ document: doc, revision: 3, updatedAt: '2026-12-01T00:00:00.000Z' });
  assert.deepEqual(stored.document, parseProject(savedProject(CASES[0]!.saved)));
});

test('main\'s kitchens · several units in one project each keep their own doors and shelves', () => {
  const doc = parseProject(savedProject(CASES[0]!.saved, CASES[3]!.saved, CASES[6]!.saved)), scene = opened(doc);
  assert.deepEqual(scene.wardrobes.map(w => cabinetDoorLeaves(known, w.state, sectionWidths(known, w.state)).map(l => l.hinge)), [CASES[0]!.leaves, CASES[3]!.leaves, CASES[6]!.leaves]);
  assert.deepEqual(scene.wardrobes.map(w => w.state.dividers.length), [1, 1, 2], 'its own shelf boards');
});

/** A unit as develop saved it between C4 and 8c05c25e: its doors on the unit, the Shelves fitting (`cupboard`) inside with
 * its shelves saved, each one's centre above the fitting's bottom, on pins or fixed. */
const developSaved = (bays: SavedItem[][], fronts: object) => ({ ...createProject('k', 'K'),
  wardrobes: [{ ...savedPiece({ unit: 'base', w: 120, h: 90, d: 58, bays }), doors: 'solid', fronts }] }) as unknown as ProjectDocument;

test('develop\'s Shelves · saved shelves become boards where they were, a fixed one fixed; the door stays one door, hinged as it was', () => {
  const doc = parseProject(developSaved([[cupboard(74.4, { shelves: [20, { at: 45, held: 'fixed' }] })], [cupboard(74.4, { shelves: [] })]],
    { leaves: { '0.0': { hinge: 'right' }, '1.0': { leaves: 2 } } }));
  const state = opened(doc).wardrobes[0]!.state, widths = sectionWidths(known, state), thick = 1.8;
  assert.deepEqual(state.dividers.map(d => ({ i: d.i, centre: Math.round((horizontalDividerUnderside(d.y!) + thick / 2) * 1e4) / 1e4, held: d.held ?? 'fixed' })),
    [{ i: 0, centre: 20, held: 'pins' }, { i: 0, centre: 45, held: 'fixed' }], 'the saved shelves, and none from the empty list');
  const doors = cabinetDoors(known, state, widths).filter(d => d.of > 0);
  assert.deepEqual(doors.map(d => [d.bay, d.openings.length, d.of]), [[0, 3, 1], [1, 1, 2]], 'one door over the boards; the other as it was');
  assert.deepEqual(cabinetDoorLeaves(known, state, widths).map(l => l.hinge), ['right', 'left', 'right']);
  assert.deepEqual(verifyPiece(known, made(opened(doc))), []);
  assert.deepEqual(parseProject(structuredClone(doc)), doc, 'read again: the same');
});

test('read as now · a design with no cupboard, and a unit in develop\'s form, are not touched', () => {
  const scene = startingScene(), unit = { ...createKitchenDesign(known, 'base'), doors: 'hinged' as const };
  unit.dividers = [{ i: 0, orientation: 'horizontal', x0: 0, x1: 56.4, y: 37.2, held: 'pins' }];
  scene.wardrobes = [{ id: 1, name: 'K1', x: 0, y: 0, z: 0, angle: 0, state: { ...unit } as EditorDesign, chosen: nothingChosen() }];
  scene.activeWardrobe = 1; scene.nextWardrobeId = 2;
  const doc = sceneToProject(createProject('k', 'K'), scene as EditorScene), read = readCupboards(doc);
  assert.equal(read.document, doc, 'the document as it was');
  assert.deepEqual(read.cupboards, []);
  const parsed = parseProject(structuredClone(doc));
  assert.equal(migrateProject(parsed), parsed, 'nothing to migrate');
  assert.deepEqual(parsed.wardrobes[0]!.sections[0]!.dividers, doc.wardrobes[0]!.sections[0]!.dividers, 'its shelf board as saved');
});

test('the one door rule · migrateKitchenDoors with no cupboards is what it was', () => {
  const legacy = { ...createKitchenDesign(known, 'base'), secs: [[{ k: 'sink' as const, h: 74.4, hinge: 'right' as const }], [], [], [], [], []], doors: 'none' as const };
  assert.deepEqual(migrateKitchenDoors(known, legacy, []), migrateKitchenDoors(known, legacy));
});
