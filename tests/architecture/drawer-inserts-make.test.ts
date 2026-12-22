import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { startingScene } from '../../src/application/projects/editor-mapper';
import { cuttingList } from '../../src/domain/drawings/cutting-list';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import { quote } from '../../src/domain/engine/catalog/quote';
import { buildModel } from '../../src/domain/engine/build-model';
import { BUILDER_PROFILES } from '../../src/domain/engine/catalog/builder-profiles';
import { compilePartProgram } from '../../src/domain/factory/part-program';
import { partProgramToDxf } from '../../src/domain/factory/cam/dxf-post';
import { fitDefects } from '../../src/domain/fit/fit-proof';
import { presetChoice } from '../../src/domain/furniture/piece-presets';
import { boxInside } from '../../src/domain/make/drawer-insert-boards';
import { assemblyPlan } from '../../src/domain/make/assembly-plan';
import { drawerBoardOffset } from '../../src/domain/make/drawer-installation';
import { assemblyTimeline, playhead } from '../../src/domain/make/make-timeline';
import { makePiece, type MakePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { INSERT_BOARD } from '../../src/domain/materials/decor-library';
import { DRAWER_INSERTS, INSERT_FIT, type DrawerInsertKey } from '../../src/domain/wardrobe/drawer-inserts';
import { createMakeSheet, partDrilling } from '../../src/presentation/make/make-sheet';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { alone } from './rule-fixtures';

const chest = (): EditorState => {
  const scene = startingScene();
  return structuredClone(createSceneCommands(() => scene, { studioCtx: PLATFORM_STUDIO, report: () => {} }).addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, 'chest'))!.state) as EditorState;
};
/** The design with `insert` in one of its drawers. */
const holding = (design: EditorState, insert: DrawerInsertKey | undefined, bay = 0, index = 0): EditorState => {
  const next = structuredClone(design), item = next.secs[bay]![index]!;
  if (insert) item.insert = insert; else delete item.insert;
  return next;
};
const input = alone;
const made = (design: EditorState): MakePiece => makePiece(PLATFORM_STUDIO, input(design), 1)!;
const dividers = (piece: MakePiece) => piece.boards.map((board, i) => ({ board, i })).filter(({ board }) => board.stock === 'insert');

test('a drawer with no insert is made as it always was, and an insert adds its dividers and changes no other part', () => {
  const plain = made(chest()), with_ = made(holding(chest(), 'socks'));
  assert.equal(dividers(plain).length, 0);
  assert.ok(!plain.steps.some(s => s.stage === 'drawer-inserts'));
  const { insert: _held, ...front } = with_.boards.find(b => b.insert)!;
  assert.deepEqual(with_.boards.filter(b => b.stock !== 'insert').map(b => b.insert ? front : b), plain.boards);
  assert.deepEqual(with_.holes, plain.holes);
  assert.deepEqual(with_.fittings, plain.fittings);
  assert.deepEqual(with_.buy, plain.buy);
  assert.deepEqual(with_.parts.slice(0, plain.parts.length).map(p => [p.n, p.name, p.cut, p.boards.length]), plain.parts.map(p => [p.n, p.name, p.cut, p.boards.length]));
});

test('every insert stands loose in its drawer, comes out with it, and is proved with the piece', () => {
  for (const { key } of DRAWER_INSERTS) {
    // A chest is deep enough for each; its drawers are high enough for socks.
    const piece = made(holding(chest(), key)), own = dividers(piece), drawer = piece.drawers.find(d => piece.boards[d.applied ?? d.front]!.insert)!, inside = boxInside(piece.boards, drawer);
    assert.ok(own.length >= 2, key);
    assert.deepEqual([...drawer.insert].sort((a, b) => a - b), own.map(o => o.i));
    for (const { board: b, i } of own) {
      assert.equal(b.decorId, INSERT_BOARD.id);
      assert.ok(Math.abs(b.cut.thickness - .9) < 1e-9);
      assert.ok(b.x0 >= inside.x0 + .1 - 1e-6 && b.x1 <= inside.x1 - .1 + 1e-6 && b.z0 >= inside.z0 + .1 - 1e-6 && b.z1 <= inside.z1 - .4 + 1e-6, `${key}: ${b.name}`);
      assert.ok(Math.abs(b.y0 - inside.y0) < 1e-9 && b.y1 <= inside.y1 - INSERT_FIT.underTopMm / 10 + 1e-9);
      assert.equal(piece.motions[i], piece.motions[drawer.applied ?? drawer.front], 'it comes out with its drawer');
      assert.ok(b.machining!.length && b.machining!.every(m => m.kind === 'slot'));
    }
    assert.deepEqual(verifyPiece(PLATFORM_STUDIO, piece), [], key);
    assert.deepEqual(fitDefects(PLATFORM_STUDIO, piece), [], key);
  }
});

test('the check of a piece names an insert that would not lift out, not stand down, or not cross', () => {
  const piece = made(holding(chest(), 'cutlery')), [first] = dividers(piece);
  const with_ = (change: object) => ({ ...piece, boards: piece.boards.map((b, i) => i === first!.i ? { ...b, ...change } : b) }) as MakePiece;
  const said = (p: MakePiece) => verifyPiece(PLATFORM_STUDIO, p).filter(d => d.kind === 'insert').map(d => d.what);
  assert.deepEqual(said(piece), []);
  assert.match(said(with_({ x1: first!.board.x1 + .3 })).join(), /lift/);
  assert.match(said(with_({ y0: first!.board.y0 + .2 })).join(), /bottom/);
  assert.match(said(with_({ machining: [] })).join(), /slot/);
});

test('each kind of divider is one part: its size, how many, its board, its slots on its drawing and in its file', () => {
  const piece = made(holding(chest(), 'cutlery')), parts = piece.parts.filter(p => p.stock === 'insert');
  assert.equal(parts.length, 2, 'across, and front to back');
  assert.equal(parts.reduce((n, p) => n + p.boards.length, 0), dividers(piece).length);
  for (const part of parts) {
    const slots = part.boards[0]!.machining!, program = compilePartProgram(PLATFORM_STUDIO, piece, part);
    // Its cut outline goes round every slot: four corners of its blank and four of each slot, on the CNC.
    assert.equal(program.outlineCutMm.length, 4 + 4 * slots.length, part.name);
    assert.equal(program.route, 'cnc');
    const cut = partProgramToDxf(program).entities.find(e => e.kind === 'polyline')!;
    assert.ok(cut.kind === 'polyline' && cut.points.length === 4 + 4 * slots.length);
    for (const s of slots) assert.ok(program.outlineCutMm.some(p => Math.abs(p.v - (part.cut.width * 10 / 2 + INSERT_FIT.lapMm)) < .01 || Math.abs(p.v - (part.cut.width * 10 / 2 - INSERT_FIT.lapMm)) < .01), JSON.stringify(s));
    const sheet = createMakeSheet({ studioCtx: PLATFORM_STUDIO }).partSheetSvg(part, mm => String(Math.round(mm * 10) / 10), 'Birch plywood', 'catalog', false, partDrilling(piece, part));
    assert.match(sheet, /25\.5/, 'how deep its slots are');
  }
  const list = cuttingList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, input(holding(chest(), 'cutlery')))).flatMap(t => t.rows).filter(r => r[1]!.startsWith('Insert divider'));
  assert.equal(list.length, 2);
});

test('it goes in last of the drawers, in one step', () => {
  const piece = made(holding(chest(), 'jewellery')), steps = piece.steps.filter(s => s.stage === 'drawer-inserts');
  assert.equal(steps.length, 1);
  assert.deepEqual([...steps[0]!.boards].sort((a, b) => a - b), dividers(piece).map(d => d.i));
  assert.ok(piece.steps.findIndex(s => s.stage === 'drawer-inserts') > piece.steps.findIndex(s => s.stage === 'drawer-test'));
  const step = assemblyPlan(piece).steps.find(s => s.stage === 'drawer-inserts')!;
  assert.match(step.title, /insert/i);
  assert.match(step.summary, /one another/);
});

test('in the film its drawer stands out while the dividers go in, and goes home with them', () => {
  const piece = made(holding(chest(), 'cutlery')), tl = assemblyTimeline(piece), k = piece.steps.findIndex(s => s.stage === 'drawer-inserts'), s = tl.steps[k]!;
  const drawer = piece.drawers.find(d => d.insert.length)!, other = piece.drawers.find(d => !d.insert.length)!, out = (board: number, t: number) => drawerBoardOffset(piece, tl, playhead(tl, t), board)[2];
  const middle = (s.place[0] + s.place[1]) / 2, by = piece.motions[drawer.applied ?? drawer.front]!;
  assert.ok(s.place[0] > s.start, 'pulled out first');
  for (const b of [drawer.front, drawer.bottom, ...drawer.insert]) assert.equal(out(b, middle), by.kind === 'slide' ? by.by : NaN);
  assert.equal(out(other.front, middle), 0, 'the others stay shut');
  assert.ok(out(drawer.insert[0]!, s.end - .01) < .1);
});

test('the estimate counts its plywood by area', () => {
  const price = (design: EditorState) => quote(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, input(design)), BUILDER_PROFILES[0]!, 'eur');
  const plain = price(chest()), with_ = price(holding(chest(), 'cutlery'));
  assert.ok(with_.total > plain.total, `${plain.total} to ${with_.total}`);
});
