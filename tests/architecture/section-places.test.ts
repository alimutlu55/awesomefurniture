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
import { designToSketch } from '../../src/furniture/domain/sketch/sketch-read';
import { isSplit, mm, type SketchNode } from '../../src/design/domain/sketch/sketch';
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

/** One statement that adds a width and a board to a running sum (`x += w + stock`, `x = x + stock + w`, a `reduce` over widths). */
const board = '(?<![.\\w])(?:(?:stock|panel|thickness|t|board)\\b(?![.(])|wardrobePanelThickness\\()', width = '[A-Za-z][\\w.]*(?:\\[\\w+\\])?!?', plus = ' ?\\+ ?';
const both = `(?:${width}${plus}${board}|${board}[^;]*?${plus}${width})`;
const sum = new RegExp(`\\+= ?${both}|\\b(\\w+) = \\1${plus}${both}|\\.reduce\\([^;]*(?:\\w${plus}${width}|\\w\\))${plus}${board}`);
/** A size held against the limits of a door leaf. */
const limit = /[<>]=? ?[\d* ]*DOOR_LIMITS\./;

test('the scan knows the usual ways to write such a sum or comparison, and leaves others alone', () => {
  for (const line of ['x += sw + stock;', 'x += ws[i]! + stock;', 'left += bay.width + t;', 'x = x + w + stock;', 'x += stock + w;', 'x += w + wardrobePanelThickness(S, d);',
    'widths.slice(0, i).reduce((a, b) => a + b + stock, 0)', 'ws.reduce((sum, v) => sum + v, 0) + stock * (i + 1)']) assert.match(line, sum);
  for (const line of ['wide > DOOR_LIMITS.width + 1e-9', 'over <= 2 * DOOR_LIMITS.width']) assert.match(line, limit);
  for (const line of ['shelves.map(y => floor + y + thickness)', 'height += thickness + .009;', 'area += a.t * b.y;', 'cells.reduce((m, c) => Math.min(m, c.y0), box.y0 + t)']) assert.doesNotMatch(line, sum);
  assert.doesNotMatch('const room = DOOR_LIMITS.width + 2 * reveal;', limit);
});
test('nothing else adds section widths and boards up, or holds a leaf against the door limits', () => {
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

test('a wardrobe drawn as a sketch has its uprights where its partitions stand, whatever its width and board', () => {
  const uprights = (node: SketchNode): number[] => isSplit(node) && node.axis === 'v' ? [node.at, ...uprights(node.b)] : [];
  for (const [w, panelThicknessMm] of [[305.25, 18], [124.85, 18], [67.5, 19], [78, 19], [300, 18]] as const) {
    const design = piece({ w, n: 3, wt: [1, 1.3, 1.1], secs: [[], [], []], construction: { joints: 'confirmat', back: 'nailed', panelThicknessMm } });
    const read = designToSketch(S, design, () => true), stock = panelThicknessMm / 10;
    assert.ok(read.ok);
    assert.deepEqual(uprights(read.sketch.root), partitionPositions(S, design).map(x => mm(x - stock + mm(stock / 2))), `${w} cm wide, ${panelThicknessMm} mm boards`);
  }
});
