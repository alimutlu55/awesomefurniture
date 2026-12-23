import { pieceBoards } from '../../src/furniture/domain/boards/piece-boards';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KITCHEN_PRESETS } from '../../src/furniture/domain/kitchen/kitchen-design';
import { closedKitchen } from '../helpers/closed-kitchen';
import { hingedLeaves } from '../../src/furniture/domain/kitchen/kitchen-fronts';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
import { makePiece } from '../../src/build/domain/make-parts';
import { frontsProblems, madeStyle, resolveFronts } from '../../src/furniture/domain/wardrobe/front-styles';
import { frontRevealFallbackMm, frontRevealOf, isFrontRevealIn } from '../../src/furniture/domain/wardrobe/front-values';
import { HINGE_ENTRY } from '../../src/catalogue/domain/hardware/hardware-registry';
import { DOOR_LIMITS } from '../../src/furniture/domain/wardrobe/door-leaf';
import { hinge } from '../../src/furniture/domain/wardrobe/hinge-rules';
import type { EditorState } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { resolveMaterials } from '../../src/catalogue/domain/materials/configured-materials';
const platform = studioContext(platformCatalog());

/** Kitchen fronts read the front registries (P1-17): the one leaf rule, the reveal, the hinges and handles, and styles. */

/** A kitchen unit with its doors put on (a unit starts open): what these tests of its fronts start from. */
const kitchen = (unit: string, preset?: string) => Object.assign(createEditorState(platform), closedKitchen(unit as never, PLATFORM_STUDIO, preset)) as EditorState;
const input = (design: EditorState) => ({ pieces: [{ id: 1, name: 'K', x: 0, y: 0, z: 0, angle: 0, design }] });

test('kitchen doors split by the one leaf rule (D1/D8)', () => {
  assert.equal(hingedLeaves(0, DOOR_LIMITS.width).length, 1, 'a 60 cm front is one leaf, as before');
  assert.equal(hingedLeaves(0, 80).length, 2, 'an 80 cm front is a pair, as before');
  assert.deepEqual(hingedLeaves(0, 80).map(l => l.hinge), ['left', 'right'], 'hinged outward');
  assert.equal(hingedLeaves(0, 61).length, 2, 'wider than the hinged leaf limit: a pair (was one up to 62 cm)');
});

test('the kitchen reveal is the registry\'s 3 mm, and the fronts can set another', () => {
  const plain = kitchen('base'), wide = kitchen('base');
  assert.equal(frontRevealFallbackMm(plain), HINGE_ENTRY.rules.clearanceMm.reveal);
  assert.ok(isFrontRevealIn(frontRevealFallbackMm(plain)));
  wide.fronts = { reveal: 4 };
  assert.equal(frontRevealOf(plain), .3);
  assert.equal(frontRevealOf(wide), .4);
  const width = (s: EditorState) => { const pieces = placePieces(PLATFORM_STUDIO, input(s)); const b = pieceBoards(PLATFORM_STUDIO, pieces[0]!, pieces).find(x => x.stock === 'front' || x.stock === 'door')!; return b.x1 - b.x0; };
  assert.ok(Math.abs(width(plain) - width(wide) - .1) < 1e-9, 'a 4 mm reveal cuts the front 1 mm narrower');
});

test('a corner pull-out door hangs on blind-corner hinges; other kitchen doors as before', () => {
  for (const p of KITCHEN_PRESETS) {
    const design = kitchen(p.unit, p.key), rows = hardwareList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, input(design))).flatMap(t => t.rows).filter(r => /hinge/i.test(r[0]!));
    const corner = design.secs.flat().some(it => it.k === 'corner');
    for (const r of rows) assert.equal(r[0], corner ? hinge(PLATFORM_STUDIO, 'corner').name : hinge(PLATFORM_STUDIO, 'standard').name, `${p.key}: ${r[0]}`);
    const bought = makePiece(PLATFORM_STUDIO, input(design), 1)?.buy.filter(b => b.kind === 'hinge') ?? [];
    for (const b of bought) assert.equal(b.size, corner ? hinge(PLATFORM_STUDIO, 'corner').size : hinge(PLATFORM_STUDIO, 'standard').size, `${p.key}: Make buys ${b.size}`);
  }
});

test('a kitchen unit can take Shaker fronts', () => {
  const unit = kitchen('base', 'base');
  unit.fronts = { style: 'shaker' };
  assert.deepEqual(frontsProblems(platformStudio(), unit.fronts, unit.n), []);
  assert.equal(resolveFronts(PLATFORM_STUDIO, unit).style, 'shaker');
  assert.equal(madeStyle(PLATFORM_STUDIO, unit).key, 'shaker', 'its fronts are made (and drawn) as Shaker');
  assert.equal(madeStyle(PLATFORM_STUDIO, kitchen('base', 'base')).key, 'slab');
  // In a decor Shaker is not made in (a wood melamine), the fronts are made as slabs, as Make and the hardware list have them.
  assert.equal(madeStyle(PLATFORM_STUDIO, { ...unit, materials: { ...resolveMaterials(unit), frontDecorId: 'egger-h1318-st10' } }).key, 'slab');
});
