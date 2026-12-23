// What a chosen fitting's front can do in the editor (itemFrontTools, kitchenFrontSwings), walked over every fitting in
// the registry in every piece it goes in, against what is built: its own decor only where the cutting list cuts its front
// (and then the cutting list cuts it from that decor), a side to choose only where it hangs or is pulled from one side, and
// the doors the editor swings open the ones Make swings.
import { pieceBoards } from '../../src/furniture/domain/boards/piece-boards';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { closedKitchen } from '../helpers/closed-kitchen';
import { fittingFit } from '../../src/furniture/domain/fitting-fit';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FITTINGS, hasTrait } from '../../src/design/domain/wardrobe/fittings';
import { kitchenInside } from '../../src/furniture/domain/kitchen/kitchen-design';
import type { KitchenUnitKey } from '../../src/design/domain/kitchen/kitchen-units';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { itemDoorLeaves, itemFrontTools, kitchenFrontSwings, piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { frontMotions } from '../../src/build/domain/front-motions';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { alone } from './rule-fixtures';
import { cabinetDoorLeaves } from '../../src/furniture/domain/wardrobe/door-layout';
import { sectionWidths } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';

const DECOR = 'kronospan-5981-bs';
const platform = studioContext(platformCatalog());

/** What `holding` reads of a fitting entry (not every entry declares each of these). */
type FittingShape = { kitchen?: object; fits: { maxWidth?: number; minWidth?: number }; height: number };

/** One piece holding one fitting of `kind`, filling it: a kitchen unit it names, else a wardrobe bay. */
function holding(kind: string, decor?: string): EditorDesign {
  const def = FITTINGS.find(f => f.key === kind) as unknown as FittingShape, w = Math.min(def.fits.maxWidth ?? 60, Math.max(60, def.fits.minWidth ?? 0));
  // The first kitchen unit it fits (fitting-fit.ts), a tall one before a wall one.
  const unit = def.kitchen ? (['base', 'tall', 'upper'] as const).find(u => fittingFit(PLATFORM_STUDIO, closedKitchen(u, PLATFORM_STUDIO), kind, 0, def.fits.minWidth ?? 0).ok) as KitchenUnitKey | undefined : undefined;
  const base = unit ? { ...closedKitchen(unit, PLATFORM_STUDIO), w } : { ...createEditorState(platform), n: 1, w: 100, h: 230, d: 60, doors: 'none' as const, wt: [1] };
  const h = unit ? kitchenInside(base.h, unit) : def.height;
  return { ...base, item: -1, dividers: [], secs: [[{ k: kind, h, ...(decor ? { decor } : {}) }]] } as unknown as EditorDesign;
}

// `holding` puts a fitting in the first kitchen unit it names, else in a wardrobe: one case per fitting.
const cases = FITTINGS.map(f => ({ kind: f.key, product: (f as unknown as FittingShape).kitchen ? 'kitchen' : 'wardrobe' }));

test('every fitting is walked in the pieces it goes in', () => {
  assert.ok(cases.some(c => c.product === 'kitchen') && cases.some(c => c.product === 'wardrobe'));
});

for (const { kind, product } of cases) {
  test(`${kind} (${product}): its own decor where its front is cut, and the cutting list cuts it from that decor`, () => {
    const design = holding(kind, DECOR);
    const tools = itemFrontTools(design, design.secs[0]![0]!);
    const fronts = cabinetBoards(PLATFORM_STUDIO, design).filter(b => b.stock === 'front' && (b.name !== 'Corner installation strip'));
    if (product === 'kitchen') {
      // A kitchen front the cutting list cuts takes the fitting's own decor; an appliance's own front or an open shelf is not cut.
      assert.equal(tools.ownDecor, fronts.length > 0, `${kind}: Material is offered exactly where a front is cut`);
      for (const b of fronts) assert.equal(b.decorId, DECOR, `${kind}: ${b.name} is cut from the fitting's own decor`);
      assert.ok(piecefronts(PLATFORM_STUDIO, design).fronts.filter(f => f.item).every(f => !tools.ownDecor || f.decorId === DECOR), `${kind}: its fronts carry the decor`);
    } else {
      // A wardrobe fitting's own front is its drawer's inner front.
      const drawerFronts = fronts.filter(b => b.name === 'Drawer front');
      assert.equal(tools.ownDecor, drawerFronts.length > 0, `${kind}: Material is offered exactly where a drawer front is cut`);
    }
  });

  test(`${kind} (${product}): a side to choose only where it hangs or is pulled from one side`, () => {
    const design = holding(kind), tools = itemFrontTools(design, design.secs[0]![0]!);
    // A door of the unit is a leaf, with the leaf's tools: only a pull-out's own side is the fitting's.
    assert.equal(!!tools.side, hasTrait(kind, 'sideHandle') && hasTrait(kind, 'pullout'), `${kind}: side`);
    if (tools.side === 'door') assert.ok(itemDoorLeaves(PLATFORM_STUDIO, design, 0, 0) >= 1, `${kind}: a side-hung fitting has a door`);
  });
}

test('the kitchen doors the editor swings open are the ones Make swings', () => {
  for (const { kind } of cases.filter(c => c.product === 'kitchen')) {
    const design = holding(kind), placed = placePieces(PLATFORM_STUDIO, alone(design)), boards = pieceBoards(PLATFORM_STUDIO, placed[0]!, placed);
    const motions = frontMotions(PLATFORM_STUDIO, placed[0]!, placed, boards);
    const swings = boards.some((b, i) => b.stock === 'front' && motions[i]?.kind === 'swing');
    assert.equal(kitchenFrontSwings(kind), swings, `${kind}: swings in the editor as Make swings it`);
  }
});

test('a kitchen front with no decor of its own is cut from the unit\'s fronts, as before', () => {
  // A drawer's own front, and the unit's door over a sink.
  for (const kind of ['drawer', 'sink']) {
    const fronts = cabinetBoards(PLATFORM_STUDIO, holding(kind)).filter(b => b.stock === 'front' || b.stock === 'door');
    assert.ok(fronts.length > 0, `${kind}: a front is cut`);
    assert.ok(fronts.every(b => b.decorId === undefined), `${kind}: from the unit's fronts`);
  }
});

test("a sink has no front tools: the unit's door over it is a leaf, one on a narrow unit, a pair on a wide one", () => {
  const narrow = holding('sink'), wide = { ...narrow, w: 100 }, tools = itemFrontTools(narrow, narrow.secs[0]![0]!);
  assert.deepEqual(tools, { ownDecor: false });
  assert.equal(itemDoorLeaves(PLATFORM_STUDIO, narrow, 0, 0), 0, 'no door of its own');
  assert.equal(cabinetDoorLeaves(PLATFORM_STUDIO, narrow, sectionWidths(PLATFORM_STUDIO, narrow)).length, 1);
  assert.equal(cabinetDoorLeaves(PLATFORM_STUDIO, wide, sectionWidths(PLATFORM_STUDIO, wide)).length, 2);
});
