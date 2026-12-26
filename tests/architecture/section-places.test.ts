import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';
import { sourceFiles } from '../../scripts/architecture/source.mjs';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { wardrobePanelThickness } from '../../src/furniture/domain/wardrobe/carcass';
import { insidesOf, partitionPositions, sectionInsides, sectionOrigins, sectionWidths } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { DOOR_LIMITS, hangsByBothSides, leafTooTall, leafTooWide, leafWidth, tooWideForDoors } from '../../src/furniture/domain/wardrobe/door-leaf';
import { overPartitions, partitionLines } from '../../src/furniture/domain/boards/split-boards';
import type { MountedBoard } from '../../src/furniture/domain/boards/cabinet-boards';
import { stockSheetOf } from '../../src/furniture/domain/make/stock-sheet';
import { backFixing, connectorStations } from '../../src/build/domain/make-joints';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';

/** Where a section starts and when a door leaf is too large are each said once; the rest of the app asks. */
const piece = (over: Partial<EditorDesign> = {}): EditorDesign => ({ ...createEditorState(S), w: 300, h: 240, d: 60, n: 4, wt: [1, 2, 1, 1.5], dividers: [], secs: [[], [], [], []], doors: 'none', ...over });

test('the insides of a piece\'s sections fill its width with one board before, between and after them', () => {
  assert.deepEqual(insidesOf([50, 30], 2), [{ x0: 2, x1: 52 }, { x0: 54, x1: 84 }]);
  for (const design of [piece(), piece({ w: 217.3, n: 3, wt: [1, 1, 1] }), piece({ construction: { joints: 'confirmat', back: 'nailed', panelThicknessMm: 25 } })]) {
    const stock = wardrobePanelThickness(S, design), insides = sectionInsides(S, design), widths = sectionWidths(S, design);
    assert.equal(insides.length, design.n);
    assert.equal(insides[0]!.x0, stock);
    insides.forEach(({ x0, x1 }, i) => {
      assert.ok(Math.abs(x1 - x0 - widths[i]!) < 1e-9);
      assert.ok(Math.abs((insides[i + 1]?.x0 ?? design.w) - x1 - stock) < 1e-9);
    });
    assert.deepEqual(sectionOrigins(S, design), insides.map(i => i.x0));
    assert.deepEqual(partitionPositions(S, design), insides.slice(0, -1).map(i => i.x1));
    assert.deepEqual(createWardrobeGeometry(S, () => design).origins(), sectionOrigins(S, design));
  }
});

test('nothing else adds section widths and boards up, or measures a leaf against the door limits', () => {
  const board = '(?:stock|panel|thickness|t|board)\\b(?!\\.)', section = '(?:w|sw|b|y|width|\\w+\\.width|widths\\[\\w+\\]!?)';
  const sum = new RegExp(`(?:=>[^;]*\\+ ?|\\+= ?)${section} ?\\+ ?${board}`), limit = /DOOR_LIMITS\.(?:width|height) ?\+/;
  const home: Record<string, RegExp> = { 'src/furniture/domain/wardrobe/shape/wardrobe-shape.ts': sum, 'src/furniture/domain/wardrobe/door-leaf.ts': limit };
  const found: string[] = [];
  for (const file of sourceFiles('src')) {
    readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      for (const rule of [sum, limit]) if (rule.test(line)) (home[file] === rule ? [] : found).push(`${file}:${i + 1} ${line.trim()}`);
    });
  }
  assert.deepEqual(found, [], 'ask sectionInsides or sectionOrigins (wardrobe-shape.ts), leafTooWide or leafTooTall (door-leaf.ts)');
});

test('a leaf is too large past the limit, not at it, however the sum before it was rounded', () => {
  for (const [tooLarge, most] of [[leafTooWide, DOOR_LIMITS.width], [leafTooTall, DOOR_LIMITS.height]] as const) {
    assert.equal(tooLarge(most), false);
    assert.equal(tooLarge(most + 1e-12), false);
    assert.equal(tooLarge(most + .1), true);
  }
  assert.equal(leafWidth(100.3, 2, .3), 50);
  assert.equal(tooWideForDoors(2 * DOOR_LIMITS.width + .3, .3), false);
  assert.equal(tooWideForDoors(2 * DOOR_LIMITS.width + .5, .3), true);
  assert.equal(hangsByBothSides(DOOR_LIMITS.width, .3), false);
});

test('a board too long for a sheet is parted over the left one of two partitions as near its middle', () => {
  const design = piece({ w: 340.8, n: 5, wt: [1, 1, 1, 1, 1], secs: [[], [], [], [], []] }), lines = partitionLines(S, design);
  const board = (x0: number, x1: number) => ({ x0, x1, cut: { length: x1 - x0, width: 60, thickness: 1.8 } }) as MountedBoard;
  const parted = (at: readonly number[]) => overPartitions(S, 0, design.w, at, 'egger-h1318-st10', stockSheetOf(design), board);
  const [, left, right] = lines as [number, number, number];
  assert.ok(Math.abs(left + right - design.w) < 1e-9, 'the two are as far from the middle');
  for (const noise of [0, 1e-12, -1e-12]) assert.equal(parted(lines.map(x => x === right ? x + noise : x))[0]!.x1, left);
});

test('a stretch that is a whole number of steps takes that many, whatever its last digits are', () => {
  for (const noise of [0, 1e-12, -1e-12]) assert.equal(connectorStations(70 + noise).length, 3);
  const upright = { stock: 'carcass', role: 'side', x0: 0, x1: 1.8, z0: .6, z1: 60 }, back = { stock: 'back', role: 'back', x0: 0, x1: 100, z0: 0, z1: .6 };
  for (const noise of [0, 1e-12, -1e-12]) {
    const boards = [{ ...upright, y0: 10, y1: 70 + noise }, { ...back, y0: 0, y1: 100 }] as unknown as MountedBoard[];
    assert.equal(backFixing(boards, { joints: 'confirmat', back: 'nailed' } as Parameters<typeof backFixing>[1]).fittings.length, 4, 'four nails, 15 cm apart');
  }
});
