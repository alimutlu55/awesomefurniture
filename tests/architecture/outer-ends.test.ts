import type { Hole } from '../../src/catalogue/domain/hardware/placed-hardware';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCornerChanges } from '../../src/furniture/application/commands/corner-commands';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { METHODS } from '../../src/furniture/domain/construction/methods';
import { methodRefusal, withMethod } from '../../src/furniture/domain/construction/piece-methods';
import { cabinetBoards, type Board } from '../../src/furniture/domain/boards/cabinet-boards';
import { cuttingList } from '../../src/build/domain/drawings/cutting-list';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { compileFactoryJob } from '../../src/documents/domain/factory/compile-factory-job';
import { bandingFromCode } from '../../src/furniture/domain/boards/part-edges';
import { compilePartProgram } from '../../src/build/domain/factory/part-program';
import { PIECE_PRESETS } from '../../src/furniture/domain/piece-presets';
import { carriesWorktop, hangsOnWall } from '../../src/design/domain/furniture/piece-stand';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { assemblyPlan } from '../../src/build/domain/assembly-plan';
import { drillingSignature } from '../../src/build/domain/make-assembly';
import { cutLayout } from '../../src/build/domain/make-cut-layout';
import { cutWithBand, makeParts, makePiece, type MakePart, type MakePiece } from '../../src/build/domain/make-parts';
import { stockSheetOf } from '../../src/furniture/domain/make/stock-sheet';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { createMakeSheet, partDrilling } from '../../src/documents/presentation/make/make-sheet';
import { constructionCases } from './construction-cases';
import { alone, wardrobe } from './rule-fixtures';

const near = (a: number, b: number) => Math.abs(a - b) < .05;
const boardsOf = (design: EditorDesign) => cabinetBoards(PLATFORM_STUDIO, design);
const made = (design: EditorDesign) => makePiece(PLATFORM_STUDIO, alone(design), 1)!;
const part = (piece: MakePiece, name: string) => piece.parts.find(p => p.name === name)!;
/** Which ends of a board running across the piece are banded, left then right. */
const ends = (b: Board) => (b.banding?.u0 ? 'left ' : '') + (b.banding?.u1 ? 'right' : '');
/** Which ends of an upright are banded, foot then head: its front edge is on the other pair of sides. */
const uprightEnds = (b: Board) => {
  const [foot, head] = b.banding?.u1 && !b.banding.v1 ? [b.banding.v0, b.banding.v1] : [b.banding?.u0, b.banding?.u1];
  return (foot ? 'foot ' : '') + (head ? 'head' : '');
};
const presets = PIECE_PRESETS.map(p => [p.id, createEditorState(PLATFORM_STUDIO, p.id)] as [string, EditorDesign]);
const attic = wardrobe({ w: 120, h: 220, d: 60, n: 2, wt: [1, 1], secs: [[], []], shape: { template: 'attic', top: [{ x: 0, y: 220 }, { x: 120, y: 220 }], back: [160, 160] } });
/** A wardrobe wider than a sheet is long: its top is two boards with a partition running up between them. */
const wide = wardrobe({ w: 400, h: 240, n: 4, wt: [1, 1, 1, 1], secs: [[], [], [], []] });
const corner = createCornerChanges({ studioCtx: PLATFORM_STUDIO }).cornerChange(createInitialDesign(), { topLeft: true, curve: 'arc', r: 20 });
assert.ok('design' in corner);
const rounded: EditorDesign = corner.design;

test('outer ends · a top over the sides is banded at both ends, one that something covers is not: every preset, kind and shape, with every carcass method', () => {
  const cases = [...presets, ...constructionCases, ['attic', attic], ['wide', wide], ['rounded corner', rounded]] as [string, EditorDesign][];
  const tried = new Map<string, number>();
  for (const [name, start] of cases) for (const method of METHODS.methodsOf('carcass')) {
    const design = withMethod(start, 'carcass', method.key), boards = boardsOf(design), at = `${name}, ${method.key}`;
    if (methodRefusal(design, 'carcass')) continue;
    const tops = boards.filter(b => b.role === 'top' && !b.form), sides = boards.filter(b => b.role === 'side');
    if (!tops.length) continue;
    tried.set(method.key, (tried.get(method.key) ?? 0) + 1);
    for (const top of tops) {
      assert.ok(top.banding?.v1 || top.edges === '—', `${at}: a top keeps its front edge as it was`);
      // The piece's own faces: open unless a worktop lies over the board.
      if (near(top.x0, 0)) assert.equal(!!top.banding?.u0, !carriesWorktop(design), `${at}: the left end of the top`);
      if (near(top.x1, design.w)) assert.equal(!!top.banding?.u1, !carriesWorktop(design), `${at}: the right end of the top`);
      // An end against a side, a partition, a riser, a rounded corner or the next top.
      const against = (x: number, face: 'x0' | 'x1') => boards.some(o => o !== top && near(o[face], x) && !o.outline && o.y0 < top.y0 + .1 && o.y1 > top.y1 - .1 && o.z0 < 10);
      if (against(top.x0, 'x1')) assert.ok(!top.banding?.u0, `${at}: a left end another board stands against stays raw`);
      if (against(top.x1, 'x0')) assert.ok(!top.banding?.u1, `${at}: a right end another board stands against stays raw`);
    }
    // With the top between them, the sides' own upper ends are what is seen.
    for (const side of sides) {
      const open = !carriesWorktop(design) && !boards.some(b => b.role === 'top' && b.x0 < side.x1 - .1 && b.x1 > side.x0 + .1);
      assert.equal(uprightEnds(side), (hangsOnWall(design) ? 'foot ' : '') + (open ? 'head' : ''), `${at}: the ends of a side`);
    }
    for (const b of boards.filter(q => q.form)) assert.equal(b.edges, 'L1', `${at}: a corner bent between the top and the side is banded on its front only`);
  }
  assert.deepEqual([...tried.keys()].sort(), METHODS.methodsOf('carcass').map(m => m.key).sort(), 'every carcass method was built');
  assert.ok([...tried.values()].every(count => count >= 5), JSON.stringify([...tried]));
});

test('outer ends · a split, a stepped and a rounded top: the ends that meet another board stay raw', () => {
  const tops = (design: EditorDesign) => boardsOf(design).filter(b => b.name === 'Top').sort((a, b) => a.x0 - b.x0).map(ends);
  assert.deepEqual(tops(wide), ['left ', 'right'], 'two boards with a partition between them');
  const stepped = constructionCases.find(([name]) => name === 'shape-stepped-none')![1];
  assert.deepEqual(tops(stepped), ['left right', 'right', 'right'], 'each higher board runs over its step, the next stops at it');
  const sloped = constructionCases.find(([name]) => name === 'shape-sloped-none')![1];
  assert.deepEqual(tops(sloped), ['left right'], 'cut to the slope');
  const stairs = constructionCases.find(([name]) => name === 'shape-under-stairs-none')![1];
  assert.deepEqual(tops(stairs), ['left ', 'right'], 'a slope and a level meet: that joint stays raw');
  assert.deepEqual(tops(attic), ['left right'], 'sloped front to back');
  assert.deepEqual(tops(rounded), ['right'], 'the end that meets the rounded corner');
});

test('outer ends · the cutting list and Make: every storage preset and a wardrobe has its top banded on the front and both ends', () => {
  for (const [name, design] of [...presets, ['wardrobe', createInitialDesign()] as [string, EditorDesign]]) {
    const pages = cuttingList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, alone(design))), column = pages[0]!.columns.indexOf('Edges');
    const rows = pages.flatMap(p => p.rows).filter(r => r[1] === 'Top');
    assert.deepEqual(rows.map(r => r[column]), ['L1 W2'], name);
    // The finished top is as wide as the piece; the tape at each end comes off what is cut, as it does at the front.
    const top = part(made(design), 'Top'), cut = cutWithBand(PLATFORM_STUDIO, top, 1);
    assert.equal(top.cut.length, design.w, `${name}: finished width`);
    assert.ok(Math.abs(cut.length - (design.w - .2)) < 1e-9 && Math.abs(cut.width - (design.d - .1)) < 1e-9, `${name}: cut ${cut.length} × ${cut.width}`);
  }
});

test('outer ends · a hung piece: the lower ends of its sides are seen from below and banded; standing, they are not', () => {
  const hung = createEditorState(PLATFORM_STUDIO, 'wall-shelves'), side = (design: EditorDesign) => boardsOf(design).filter(b => b.name === 'Side').map(b => b.edges);
  assert.deepEqual(side(hung), ['L1 W1', 'L1 W1']);
  assert.deepEqual(side({ ...hung, stands: 'floor' }), ['L1', 'L1']);
  assert.deepEqual(side(createKitchenDesign(PLATFORM_STUDIO, 'upper')), ['L1 W1', 'L1 W1'], 'a kitchen wall cabinet');
  assert.deepEqual(side(createKitchenDesign(PLATFORM_STUDIO, 'base')), ['L1', 'L1'], 'a base cabinet on its legs');
});

test('outer ends · a shelf made shorter than its bay is banded at the end that stands on nothing', () => {
  const shelf = (over: { x0?: number; x1?: number }) => boardsOf(wardrobe({ w: 120, n: 1, wt: [1], secs: [[]], dividers: [{ i: 0, orientation: 'horizontal', x0: 0, x1: 116.4, y: 100, ...over }] }))
    .filter(b => b.name === 'Shelf').map(b => [ends(b), b.openEnds ?? []]);
  assert.deepEqual(shelf({}), [['', []]]);
  assert.deepEqual(shelf({ x1: 60 }), [['right', ['right']]]);
  assert.deepEqual(shelf({ x0: 60 }), [['left ', ['left']]]);
});

test('outer ends · the edging a piece needs grows by its top\'s two ends, and the factory job tapes them', () => {
  const design = createEditorState(PLATFORM_STUDIO, 'chest'), piece = made(design), top = part(piece, 'Top');
  const metres = (parts: readonly MakePart[]) => cutLayout(PLATFORM_STUDIO, parts, stockSheetOf(design)).band.reduce((sum, b) => sum + b.metres, 0);
  const without = piece.parts.map(p => p === top ? { ...p, edges: 'L1', banding: { v1: p.banding!.v1! } } : p);
  // Two ends as deep as the piece, each with the 2 cm over either side the layout counts for every taped edge.
  assert.ok(Math.abs(metres(piece.parts) - metres(without) - 2 * (design.d + 4) / 100) < .11);
  const job = compileFactoryJob(PLATFORM_STUDIO, alone(design), { bandOverrideMm: 1 }), cut = job.tree.allParts.find(p => p.name === 'Top')!;
  assert.equal(cut.edgeMap, '1 / - / 1 / 1');
  assert.deepEqual([cut.finishedMm.length, cut.cutMm.length], [design.w * 10, design.w * 10 - 2]);
  // Bored before it is edged: every hole moves by the tape at the left end, so it lands where the finished board has it.
  const program = (datum: 'pre-edge' | 'finished') => compilePartProgram(PLATFORM_STUDIO, piece, top, { datum, bandOverrideMm: 1 }).operations.flatMap(o => o.kind === 'drill' ? [o.uMm] : []);
  const before = program('pre-edge'), after = program('finished');
  assert.ok(after.length && after.every((u, i) => Math.abs(u - before[i]! - 1) < .05), JSON.stringify([before, after]));
});

test('outer ends · two boards banded at opposite ends are one part only when a turn makes them alike', () => {
  const board = (end: 'u0' | 'u1'): Board => ({ name: 'Top', stock: 'carcass', x0: 0, x1: 100, y0: 0, y1: 1.8, z0: 0, z1: 40, cut: { length: 100, width: 40, thickness: 1.8 },
    edges: 'L1 W1', banding: { v1: bandingFromCode('L1').v1!, [end]: bandingFromCode('L1').v1! } });
  const hole = (x: number, sign: 1 | -1): Hole => ({ board: 0, kind: 'cam', d: 15, depth: 12, at: [x, sign > 0 ? 0 : 1.8, 20], axis: 1, sign });
  const left = board('u0'), right = board('u1');
  assert.equal(drillingSignature(left, []), drillingSignature(right, []), 'undrilled: turned over, one is the other');
  assert.notEqual(drillingSignature(left, [hole(5, 1)]), drillingSignature(right, [hole(5, 1)]), 'bored at the taped end of one and the raw end of the other');
  assert.equal(drillingSignature(left, [hole(5, 1)]), drillingSignature(right, [hole(95, -1)]), 'the same board turned over');
  const design = createInitialDesign(), parts = (boards: Board[], holes: Hole[]) => makeParts(PLATFORM_STUDIO, boards, design, holes).length;
  assert.equal(parts([left, right], [hole(5, 1), { ...hole(5, 1), board: 1 }]), 2);
});

test('outer ends · a part drawn turned over has its band and its holes turned together', () => {
  // A wall cupboard's sides are banded at the foot, where the base is screwed on 9 mm up. The one whose hinge plates are on
  // the face lying down is drawn turned over.
  const piece = made(createEditorState(PLATFORM_STUDIO, 'wall-cupboard')), { partSheetSvg } = createMakeSheet({ studioCtx: PLATFORM_STUDIO });
  const sides = piece.parts.filter(p => p.name === 'Side');
  assert.deepEqual(sides.map(side => partDrilling(piece, side).turned).sort(), [false, true]);
  for (const side of sides) {
    const drilling = partDrilling(piece, side), svg = partSheetSvg(side, v => String(v), 'White', 1, false, drilling), L = side.cut.length * 10;
    const face = /class="mk-ps-face" points="([^"]+)"/.exec(svg)![1]!.split(' ').map(p => Number(p.split(',')[0])), at = [Math.min(...face), Math.max(...face)];
    const ends = [...svg.matchAll(/class="mk-ps-band" x1="([\d.]+)" y1="[\d.]+" x2="([\d.]+)"/g)].filter(m => m[1] === m[2]).map(m => at.indexOf(Number(m[1])));
    assert.equal(ends.length, 1, 'one end banded');
    assert.equal([...svg.matchAll(/class="mk-ps-edge( banded)?"/g)][1]![1] !== undefined, ends[0] === 1, 'the end seen beside the face is the right one');
    assert.equal(Math.min(...drilling.holes.map(h => ends[0] ? L - h.u : h.u)), 9, 'the base is screwed on at the banded end');
  }
});

test('outer ends · the assembly plan turns a top by the edge left raw, now that three are banded', () => {
  const places = assemblyPlan(made(createEditorState(PLATFORM_STUDIO, 'sideboard'))).steps.flatMap(s => s.places.map(p => p.text)), line = (name: string) => places.find(t => t.includes(` ${name} `) || t.includes(` ${name}:`))!;
  assert.match(line('Top'), /unbanded edge to the back\.$/);
  assert.match(line('Base'), /, banded edge to the front\.$/);
});
