import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ZodError } from 'zod';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { createProject } from '../../src/design/domain/project/project';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { createFromTemplate } from '../../src/furniture/domain/wardrobe/shape/shape-templates';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';

/**
 * A saved piece whose parts disagree with each other is refused with everything that is wrong with it, always in the same
 * order: its size and unit, its unit type, its stocks, its parts' stocks, its fronts, its bays, its shape, then each
 * fitting and board where it stands. Each file here has several faults at once, so a rule that spoke out of turn shows.
 */
const { sceneToProject } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const { validateProject, serializeProject } = createProjectCodec({ studioCtx: PLATFORM_STUDIO });

// A saved file is plain JSON; a test damages it by path.
type Saved = Record<string, any>;
/** The pieces saved together, as their file holds them. */
function saved(...designs: Partial<EditorDesign>[]): Saved {
  const wardrobes = designs.map((design, i) => ({ id: i + 1, name: 'P' + (i + 1), x: i * 400, y: 0, z: 0, angle: 0,
    state: { ...createEditorState(PLATFORM_STUDIO), ...structuredClone(design) } as EditorDesign, chosen: nothingChosen() }));
  return JSON.parse(serializeProject(sceneToProject(createProject('p', 'P'), { wardrobes, activeWardrobe: 1, nextWardrobeId: designs.length + 1 })));
}
/** Everything a saved file is refused with, in order: `path: message`; none when it opens. */
function refusals(document: Saved): string[] {
  try { validateProject(document); return []; } catch (error) {
    if (!(error instanceof ZodError)) throw error;
    return error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`);
  }
}
/** Two bays: a drawer and a shelf in the first with a loose shelf board over them, a rail in the second. */
const wardrobe = (): Partial<EditorDesign> => ({ w: 160, h: 220, n: 2, wt: [100, 100, 100, 100, 100, 100], doors: 'none',
  secs: [[{ id: 'drawer', k: 'drawer', h: 20, purpose: 'folded', y: 0 }, { id: 'shelf', k: 'shelf', h: 30, purpose: 'folded', y: 20 }], [{ id: 'rail', k: 'long', h: 160, purpose: 'long' }],
    [], [], [], []], dividers: [{ id: 'board', i: 0, orientation: 'horizontal', x0: 0, x1: 40, y: 60 }] } as Partial<EditorDesign>);

/** What a design's file is refused with once `damage` has been done to its piece, each line without the piece's own path. */
const faults = (design: Partial<EditorDesign>, damage: (piece: Saved) => void) => {
  const document = saved(design);
  assert.deepEqual(refusals(document), [], 'it opens as it was saved');
  damage(document.wardrobes[0]);
  return refusals(document).map(line => line.replace(/^wardrobes\.0(: )?/, ''));
};

test('a wardrobe with a fault of every kind is refused with all of them, in their order', () => {
  // Damaged from the last rule's fault to the first's, so the order is the rules' own.
  const said = faults(wardrobe(), piece => {
    piece.sections[1].items[0].height = 150;
    piece.sections[0].dividers[0].length = 39;
    piece.sections[0].items[1].x = 3;
    piece.sections[0].items[0].editorItem.decorId = 'egger-w1100-st9';
    piece.sections[1].width += 1;
    piece.fronts = { leaves: { '7.0': { style: 'shaker' }, '8.0': { style: 'shaker' } } };
    piece.construction = { joints: 'confirmat', back: 'nailed', stockBacked: ['drawer', 'shelf', 'carcass', 'front', 'back'],
      panelThicknessMm: 25, shelfThicknessMm: 25, drawerThicknessMm: 25, backThicknessMm: 8 };
    piece.materials.worktopDecorId = 'egger-f812-st9-worktop-38';
    piece.unitType = 'base';
    piece.unit = 'base';
    piece.position.x = 1e6;
  });
  assert.deepEqual(said, [
    'A piece must be 0.1–600 cm wide, 2–300 cm tall and 2–90 cm deep, and stand within 50 m of the room.',
    'A kitchen cabinet names its unit, and only a kitchen cabinet has one.',
    '.unitType: Only a kitchen cabinet has a unit type.',
    'Only kitchen furniture has a worktop decor.',
    'Back stock must be a backing material that matches the saved back thickness.',
    'Front stock must be a front material that matches the saved front thickness.',
    'Carcass stock thickness must match the saved carcass thickness.',
    'Shelf stock thickness must match the saved shelf thickness.',
    'Drawer stock must be drawer-eligible and match the saved drawer thickness.',
    'Part stock must belong to the carcass material family.',
    '"7.0": the cabinet has no bay 7; its bays are 0 to 1.',
    '"8.0": the cabinet has no bay 8; its bays are 0 to 1.',
    // Its 25 mm sides leave both bays another width.
    'Section weights disagree with the canonical widths.',
    'Section weights disagree with the canonical widths.',
    'Item layout intent disagrees with the canonical item.',
    'Divider layout intent disagrees with the canonical divider.',
    'Item layout intent disagrees with the canonical item.',
  ]);
});

test('a kitchen unit is refused for its context and its unit type together, and for a drawer cut from a board not made for drawers', () => {
  const unit = createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers');
  const said = faults(unit, piece => {
    piece.sections[0].items[0].editorItem.decorId = piece.materials.carcassDecorId;
    piece.construction = { joints: 'confirmat', back: 'nailed', stockBacked: ['carcass'] };
    piece.materials = { ...piece.materials, carcassDecorId: 'egger-h1318-st10-board-25', frontDecorId: 'egger-h1318-st10', linkedDecors: false };
    delete piece.materials.drawerDecorId;
    delete piece.materials.shelfDecorId;
    piece.unitType = 'upper';
    piece.piecePreset = 'chest';
  });
  assert.deepEqual(said, [
    'A kitchen cabinet uses its unit for its fitting context.',
    '.unitType: A platform unit is saved as unit alone; unitType names a business\'s own unit type.',
    'Drawer stock must be eligible for drawers.',
    'Part stock must belong to the carcass material family.',
    // Its board is 25 mm now, so its bay is narrower than it was saved.
    'Section weights disagree with the canonical widths.',
  ]);
});

test('a unit nothing builds is refused by its path alone: no rule reads the piece further', () => {
  const said = faults(createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers'), piece => {
    piece.unit = 'nope';
    piece.piecePreset = 'chest';
    piece.position.x = 1e6;
    piece.sections[0].width += 1;
  });
  assert.deepEqual(said, ['.unit: Unknown kitchen-units id', '.unit: A kitchen cabinet\'s unit is a platform unit.']);
});

test('a shaped wardrobe: its bays, every fault of its shape, its height, then its fittings', () => {
  const { shape, n, wt } = createFromTemplate('sloped', { w: 240, h: 240, maxN: 6, studioCtx: PLATFORM_STUDIO });
  const said = faults({ ...wardrobe(), w: 240, h: 240, shape, n, wt, secs: [[{ k: 'drawer', h: 20, purpose: 'folded' }], [], [], [], [], []], dividers: [] } as Partial<EditorDesign>, piece => {
    piece.sections[0].items[0].boxes = 3;
    piece.dimensions.height = 230;
    piece.shape.top[0].y = 10;
    piece.sections[0].width += 1;
  });
  assert.deepEqual(said, [
    'Section weights disagree with the canonical widths.',
    'Invalid wardrobe shape: Every part must be at least 40 cm tall.',
    'Wardrobe height disagrees with its shape.',
    'Item layout intent disagrees with the canonical item.',
  ]);
});

test('a piece of seven bays is refused for their number, before their widths', () => {
  const said = faults(wardrobe(), piece => {
    piece.sections = Array.from({ length: 7 }, (_, i) => ({ id: 'bay-' + i, width: 10, items: [], dividers: [] }));
  });
  assert.equal(said[0], 'An editor wardrobe must have between one and six sections.');
  assert.deepEqual([...new Set(said.slice(1))], ['Section weights disagree with the canonical widths.']);
});

test('two damaged pieces are refused piece by piece', () => {
  const document = saved(wardrobe(), createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers'));
  document.wardrobes[1].sections[0].items.at(-1).editorItem.boxes = 2;
  document.wardrobes[1].piecePreset = 'chest';
  document.wardrobes[0].sections[0].items[0].purpose = 'small';
  document.wardrobes[0].product = 'kitchen';
  assert.deepEqual(refusals(document), [
    'wardrobes.0: A kitchen cabinet names its unit, and only a kitchen cabinet has one.',
    'wardrobes.0: Item layout intent disagrees with the canonical item.',
    'wardrobes.1: A kitchen cabinet uses its unit for its fitting context.',
    'wardrobes.1: Item layout intent disagrees with the canonical item.',
  ]);
});

test('a fitting is refused where any one thing of it disagrees with its editor record, and not where that record is silent', () => {
  const other: Saved = { id: 'another', kind: 'shelf', height: 21, purpose: 'small', frontFacing: true, boxes: 2, tiers: 3, basketStyle: 'solid', cargoMount: 'left', width: 60, x: 2, y: 1 };
  for (const [field, value] of Object.entries(other)) {
    assert.deepEqual(faults(wardrobe(), piece => { piece.sections[0].items[0][field] = value; }), ['Item layout intent disagrees with the canonical item.'], field);
    assert.deepEqual(faults(wardrobe(), piece => {
      const item = piece.sections[0].items[0];
      item[field] = value;
      delete item.editorItem;
    }), [], field + ', with no record of it');
  }
  assert.deepEqual(faults(wardrobe(), piece => {
    const item = piece.sections[0].items[0];
    Object.assign(item, { id: 'another', purpose: 'small', boxes: null, tiers: null, basketStyle: null, cargoMount: null });
    for (const said of ['id', 'purpose', 'boxes', 'front']) delete item.editorItem[said];
  }), [], 'a record that does not say them');
});

test('a board is refused where any one thing of it disagrees with its editor record', () => {
  const upright = { ...wardrobe(), secs: [[], [], [], [], [], []], dividers: [{ id: 'upright', i: 0, orientation: 'vertical', x: 30, y0: 10, y1: 90 }] } as Partial<EditorDesign>;
  for (const [design, turned] of [[wardrobe(), 'vertical'], [upright, 'horizontal']] as const) {
    const other: Saved = { id: 'another', orientation: turned, x: 5, y: 5, length: 12, thickness: 3 };
    for (const [field, value] of Object.entries(other)) assert.deepEqual(faults(design, piece => { piece.sections[0].dividers[0][field] = value; }),
      ['Divider layout intent disagrees with the canonical divider.'], `${turned}, ${field}`);
    assert.deepEqual(faults(design, piece => { piece.sections[0].dividers[0].editorDivider.i = 1; }), ['Divider layout intent disagrees with the canonical divider.'], 'its bay');
    assert.deepEqual(faults(design, piece => { delete piece.sections[0].dividers[0].editorDivider; piece.sections[0].dividers[0].length = 12; }), [], 'no record of it');
    assert.deepEqual(faults(design, piece => { delete piece.sections[0].dividers[0].editorDivider.id; piece.sections[0].dividers[0].id = 'another'; }), [], 'a record without a name');
  }
});
