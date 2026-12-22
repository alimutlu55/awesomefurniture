// Each insert over every size of drawer the app offers, on each runner in the drawer walls it carries: its compartments keep
// to what the insert asks, the grid lifts out, and the piece is proved shut, open and shut again with it.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/application/projects/editor-state';
import { withMethod } from '../../src/domain/construction/piece-methods';
import { fitDefects } from '../../src/domain/fit/fit-proof';
import { furnitureModule } from '../../src/domain/furniture/furniture';
import { RUNNER_ENTRY } from '../../src/domain/hardware/hardware-registry';
import { withHardwareVariant } from '../../src/domain/hardware/piece-variants';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { drawerInside } from '../../src/domain/make/insert-fit';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { INSERT_BOARD } from '../../src/domain/materials/decor-library';
import { DRAWER_INSERTS, INSERT_FIT, insertGrid, type DrawerInsertDef } from '../../src/domain/wardrobe/drawer-inserts';
import { fittingHeightsOf } from '../../src/domain/wardrobe/fitting-size-values';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { alone } from './rule-fixtures';

const AT = { bay: 0, item: 0 }, S = PLATFORM_STUDIO;
/** The runner a drawer runs on and its walls: the usual one carries 18 mm, the hidden one 12 and 15. */
const RUNS = [['bottom-mount', 18], ['hidden-mount', 12], ['hidden-mount', 15]] as const;
const PLY = { 12: 'riga-wood-riga-lacquer-board-12', 15: 'riga-wood-riga-lacquer' } as const;
const KINDS = ['wardrobe', 'kitchen'] as const;
type Size = Pick<EditorDesign, 'w' | 'h' | 'd'>;

/** A piece with one drawer, `high`, in it: on a runner and in walls. */
function piece(kind: typeof KINDS[number], [runner, wall]: typeof RUNS[number], size: Partial<Size>, high: number): EditorDesign {
  const from = kind === 'kitchen' ? createKitchenDesign(S, 'base', 'drawers') : { ...createEditorState(S), n: 1, wt: [1] };
  const design = { ...structuredClone(from), doors: 'none', ...size, dividers: [], secs: [[{ k: 'drawer', h: high }], [], [], [], [], []] } as EditorDesign;
  if (wall === 18) return design;
  const walls = { ...design, construction: { ...design.construction, stockBacked: ['drawer'] as const }, materials: { ...design.materials, drawerDecorId: PLY[wall] } } as EditorDesign;
  return withMethod(withHardwareVariant(S, walls, RUNNER_ENTRY.key, runner), 'drawer-box', 'dowelled');
}
/** The sizes a kind is offered in, from the smallest to the largest: `steps` of each, closer together where drawers are small. */
function sizesOf(kind: typeof KINDS[number], steps: number): { size: Partial<Size>; high: number }[] {
  const usual = piece(kind, RUNS[0], {}, 20), { w, d } = furnitureModule(usual).sizes(S, usual), { min, max } = fittingHeightsOf(usual, 'drawer');
  const span = ([lo, hi]: readonly [number, number]) => Array.from({ length: steps }, (_, k) => Math.round((lo + (hi - lo) * (k / (steps - 1)) ** 2) * 10) / 10);
  return span(w).flatMap(wide => span(d).flatMap(deep => span([min, max]).map(high => ({ size: { w: wide, d: deep }, high }))));
}
const sum = (parts: readonly number[]) => parts.reduce((a, b) => a + b, 0) + (parts.length - 1) * INSERT_BOARD.thicknessMm;

test('from the smallest drawer offered to the largest, on each runner and in its walls, every compartment keeps to its insert, or the reason is given', () => {
  const taken = new Map<string, number>(), refused = new Map<string, number>();
  let drawers = 0;
  for (const kind of KINDS) for (const run of RUNS) for (const { size, high } of sizesOf(kind, 8)) {
    const inside = drawerInside(S, piece(kind, run, size, high), AT), where = `${kind} ${run.join(' ')} ${JSON.stringify({ ...size, high })}`;
    // Too small a piece for a drawer at all: none is offered there.
    if (!inside) continue;
    drawers++;
    for (const def of DRAWER_INSERTS as readonly DrawerInsertDef[]) {
      const fit = insertGrid(def, inside);
      if (!fit.ok) { assert.match(fit.reason, /^Needs a drawer [\d.]+ cm (wider|deeper|higher)$/, where); refused.set(def.key, (refused.get(def.key) ?? 0) + 1); continue; }
      taken.set(def.key, (taken.get(def.key) ?? 0) + 1);
      const { wide, deep, high: up, across, rows } = fit.grid, main = def.front ? rows.slice(0, -1) : rows;
      assert.ok(across.length > 1 && rows.length > 1, `${def.key} ${where}: dividers each way hold each other up`);
      assert.ok([...across, ...rows, up].every(Number.isInteger), `${def.key} ${where}: whole millimetres`);
      assert.ok(across.every(mm => mm >= def.across.least) && main.every(mm => mm >= def.deep.least) && (!def.front || rows.at(-1)! >= def.front.least) && up >= def.height.least, `${def.key} ${where}: ${JSON.stringify(fit.grid)}`);
      assert.ok(Math.max(...across) - Math.min(...across) <= 1 && Math.max(...main) - Math.min(...main) <= 1, `${def.key} ${where}: equal compartments`);
      assert.ok(sum(across) === wide && sum(rows) === deep, `${def.key} ${where}: they add up`);
      assert.ok(inside.wide - wide >= 2 * INSERT_FIT.sideMm - 1e-6 && inside.deep - deep >= INSERT_FIT.backMm + INSERT_FIT.frontMm - 1e-6 && inside.high - up >= INSERT_FIT.underTopMm - 1e-6, `${def.key} ${where}: it lifts out`);
    }
  }
  assert.ok(drawers > 2000, `${drawers} drawers`);
  for (const { key } of DRAWER_INSERTS) assert.ok(taken.get(key)! > 100 && refused.get(key)! > 0, `${key}: ${taken.get(key)} taken, ${refused.get(key)} refused`);
});

test('each insert in the smallest and the largest drawer that take it is proved with its piece, shut and open', () => {
  let proved = 0;
  for (const kind of KINDS) for (const run of RUNS) {
    // A drawer the app cannot build empty is none it offers.
    const drawers = sizesOf(kind, 8).map(at => ({ ...at, inside: drawerInside(S, piece(kind, run, at.size, at.high), AT)! })).filter(at => at.inside).sort((a, b) => a.inside.wide * a.inside.deep * a.inside.high - b.inside.wide * b.inside.deep * b.inside.high);
    const sound = (at: typeof drawers[number]) => { const mp = makePiece(S, alone(piece(kind, run, at.size, at.high)), 1)!; return !verifyPiece(S, mp).length && !fitDefects(S, mp).length; };
    for (const def of DRAWER_INSERTS as readonly DrawerInsertDef[]) {
      const takes = drawers.filter(at => insertGrid(def, at.inside).ok), ends = [takes.find(sound), [...takes].reverse().find(sound)].filter(at => !!at);
      assert.equal(ends.length, 2, `${def.key} ${kind} ${run.join(' ')}`);
      for (const { size, high } of ends) {
        const design = piece(kind, run, size, high), where = `${def.key} ${kind} ${run.join(' ')} ${JSON.stringify({ ...size, high })}`;
        design.secs[0]![0]!.insert = def.key;
        const mp = makePiece(S, alone(design), 1)!;
        assert.ok(mp.boards.filter(b => b.stock === 'insert').length >= 2, where);
        assert.deepEqual(verifyPiece(S, mp), [], where);
        assert.deepEqual(fitDefects(S, mp), [], where);
        proved++;
      }
    }
  }
  assert.equal(proved, KINDS.length * RUNS.length * DRAWER_INSERTS.length * 2);
});
