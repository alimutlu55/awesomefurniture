import { pieceBoards } from '../../src/furniture/domain/boards/piece-boards';
import { constructionOf } from '../../src/catalogue/domain/make/saved-construction';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { glassDecors } from '../../src/catalogue/domain/materials/decor-library';
import { innerFrontThickness } from '../../src/furniture/domain/wardrobe/front-values';
import { drawersBehindDoors, innerFrontThicknesses } from './inner-front-probe';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { alone } from './rule-fixtures';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const platform = studioContext(platformCatalog());

/** B49: a drawer's own front behind the doors has one thickness in the drawings, Make and the 3D view
 * (front-values.ts innerFrontThickness), and is never cut from glass. The joinery row is in stamp-joinery.test.ts. */

test('inner fronts · the public wardrobe: 1.8 everywhere, at z 57.9–59.7 as before', () => {
  const state = drawersBehindDoors(createEditorState(platform));
  assert.deepEqual(innerFrontThicknesses(state), { drawings: [1.8, 1.8, 1.8], make: [1.8, 1.8, 1.8], view: [1.8, 1.8, 1.8], z: [57.9, 59.7] });
});

test('inner fronts · glass doors over a glass front material on a stock-backed carcass: 1.8, not 0.6 glass', () => {
  const state = drawersBehindDoors(createEditorState(platform));
  state.construction = { joints: 'confirmat', back: 'nailed', stockBacked: ['carcass'] };
  state.doors = 'glass';
  state.materials = { ...state.materials!, frontDecorId: glassDecors[0]!.id };
  assert.equal(innerFrontThickness(PLATFORM_STUDIO, state), 1.8);
  assert.deepEqual(innerFrontThicknesses(state), { drawings: [1.8, 1.8, 1.8], make: [1.8, 1.8, 1.8], view: [1.8, 1.8, 1.8], z: [57.9, 59.7] });
});

test('inner fronts · the piece\'s fit moves the cut fronts: gap behind the carcass front, reveal between them, side gaps', () => {
  const fronts = (over: object) => {
    const state = drawersBehindDoors(createEditorState(platform));
    state.construction = { ...constructionOf(state), ...over };
    const placed = placePieces(PLATFORM_STUDIO, alone(state));
    return pieceBoards(PLATFORM_STUDIO, placed[0]!, placed).filter(b => b.name === 'Drawer front').sort((a, b) => a.y0 - b.y0);
  };
  const was = fronts({}), now = fronts({ innerFrontGapMm: 10, innerFrontRevealMm: 6, innerFrontSideGapMm: 5 });
  const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} is not ${b}`);
  near(was[0]!.z1, 59.7, 'a 3 mm gap');
  near(now[0]!.z1, 59, 'a 10 mm gap');
  near(was[1]!.y0 - was[0]!.y1, .3, 'a 3 mm reveal between stacked fronts');
  near(now[1]!.y0 - now[0]!.y1, .6, 'a 6 mm reveal');
  near((was[0]!.x1 - was[0]!.x0) - (now[0]!.x1 - now[0]!.x0), .6, '5 mm side gaps take 3 mm more each side');
});
