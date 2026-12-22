// The thicker tape on the edges hands reach: every edge of a door and a drawer front, and the edges of a top within reach that
// no front covers. The finished size stays, the board is cut that much less; whatever cannot take it keeps its material's own.
import { PLATFORM_STUDIO as ctx } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { startingScene } from '../../src/application/projects/editor-mapper';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { withMethod } from '../../src/domain/construction/piece-methods';
import { parameter } from '../../src/domain/construction/parameters';
import { buildModel } from '../../src/domain/engine/build-model';
import { BUILDER_PROFILES } from '../../src/domain/engine/catalog/builder-profiles';
import { edgeBandEurM } from '../../src/domain/engine/catalog/price-list';
import { quote } from '../../src/domain/engine/catalog/quote';
import { compileFactoryJob } from '../../src/domain/factory/compile-factory-job';
import { resolveBanding } from '../../src/domain/factory/part-edges';
import { presetChoice } from '../../src/domain/furniture/piece-presets';
import { pieceCutLayout } from '../../src/domain/make/make-cut-layout';
import { cutWithBand, makePiece, type MakePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { alone } from './rule-fixtures';

/** A piece as it is added: a storage preset, or a kitchen unit. */
function piece(id: string, change: (design: ReturnType<typeof createDesignCommands>, state: EditorState) => unknown = () => {}): EditorState {
  const scene = startingScene(), scenes = createSceneCommands(() => scene, { studioCtx: ctx, report: () => {} });
  const added = id.startsWith('kitchen:') ? scenes.addKitchenUnit(id.slice(8)) : scenes.addCabinet(false, 'regular', undefined, presetChoice(ctx, id));
  const { state } = added!;
  change(createDesignCommands(ctx, () => state, { report: message => assert.fail(message), announce: () => {} }, { fittings: undefined, items: ctx, limits: ctx.limits }), state);
  return state;
}
const taped = <D extends EditorDesign>(design: D, mm = 2): D => parameter('edgeTape').assign!(design, mm, ctx) as D;
const made = (design: EditorDesign) => makePiece(ctx, alone(design), 1)!;
/** The tape on each edge of the piece's boards, by the board's name: the thicknesses found, thinnest first. */
const tapes = (mp: MakePiece) => Object.fromEntries([...new Set(mp.parts.map(p => p.name))].map(name =>
  [name, [...new Set(mp.parts.filter(p => p.name === name).flatMap(p => Object.values(p.banding ?? {}).map(s => s.thicknessMm)))].sort()]).filter(([, mm]) => mm!.length));

test('a chest: its drawer fronts and the ends of its top, never the boards behind them', () => {
  const was = made(piece('chest')), mp = made(taped(piece('chest')));
  assert.ok(Object.values(tapes(was)).every(mm => String(mm) === '1'), JSON.stringify(tapes(was)));
  assert.deepEqual(tapes(mp), { ...tapes(was), Top: [1, 2], 'Drawer front': [2] });
  // The top's front edge is behind the drawer fronts; its ends are where a hand goes.
  const top = mp.parts.find(p => p.name === 'Top')!;
  assert.deepEqual([top.banding!.v1!.thicknessMm, top.banding!.u0!.thicknessMm, top.banding!.u1!.thicknessMm], [1, 2, 2]);
});

test('the finished sizes stay, and the board is cut less by the tape on its edges', () => {
  const was = made(piece('chest')), mp = made(taped(piece('chest')));
  assert.deepEqual(mp.parts.map(p => p.cut), was.parts.map(p => p.cut));
  const cut = (of: MakePiece, name: string) => { const p = of.parts.find(q => q.name === name)!, c = cutWithBand(ctx, p, 'catalog'); return [(p.cut.length - c.length) * 10, (p.cut.width - c.width) * 10].map(v => Math.round(v * 100) / 100); };
  assert.deepEqual([cut(was, 'Drawer front'), cut(mp, 'Drawer front')], [[2, 2], [4, 4]]);
  assert.deepEqual([cut(was, 'Top'), cut(mp, 'Top')], [[2, 1], [4, 1]]);
  assert.deepEqual([cut(was, 'Side'), cut(mp, 'Side')], [[0, 1], [0, 1]]);
  assert.deepEqual(verifyPiece(ctx, mp), []);
  assert.deepEqual([mp.holes, mp.fittings], [was.holes, was.fittings]);
});

test('a piece that sets none, and one set to its materials\' own, builds as before', () => {
  for (const id of ['chest', 'sideboard', 'bookcase', 'kitchen:drawers']) {
    const plain = JSON.stringify(made(piece(id)).parts);
    assert.equal(JSON.stringify(made(taped(piece(id), 1)).parts), plain, id);
  }
});

test('what cannot take a plastic tape keeps its own: glass, veneer, plywood, a framed or routed front, a rounded or shaped edge', () => {
  const fronts = (design: EditorDesign) => [...new Set(made(taped(design)).parts.filter(p => p.stock === 'door' || p.stock === 'front').flatMap(p => Object.values(p.banding ?? {}).map(s => s.thicknessMm)))];
  assert.deepEqual(fronts(piece('sideboard')), [2]);
  assert.deepEqual(fronts(piece('display-cabinet')), [0], 'glass');
  const veneer = ctx.offered('materials').map(e => e.item).find(d => d.construction === 'veneered_mdf' && d.allowedZones.includes('fronts'))!;
  assert.deepEqual(fronts(piece('sideboard', d => d.setOwnDecor('fronts', veneer.id))), [veneer.edgeBand.thicknessMm], 'veneer');
  for (const style of ['shaker', 'rounded']) {
    // A board that is milled: its material has a tape of its own, and its style leaves no plain edge for a thicker one.
    const milled = ctx.offered('materials').map(e => e.item).find(d => d.construction === 'lacquered_mdf' && d.edgeBand.thicknessMm === 1 && d.allowedZones.includes('fronts'))!;
    const design = piece('sideboard', d => d.setOwnDecor('fronts', milled.id));
    assert.deepEqual(fronts(design), [2], 'plain');
    const styled = piece('sideboard', d => { d.setOwnDecor('fronts', milled.id); d.setFrontStyle(style as Parameters<typeof d.setFrontStyle>[0]); });
    assert.deepEqual(fronts(styled), [1], style);
  }
  // Plywood drawer boxes show their layers: no tape on them, whatever the fronts have.
  const boxes = made(taped(piece('chest', d => d.setDrawerRunner('hidden-mount'))));
  assert.ok(boxes.parts.filter(p => p.name === 'Box side').every(p => Object.values(p.banding ?? {}).every(s => s.thicknessMm === 0)));
  const rounded = made(taped(withMethod(parameter('topThickness').assign!(piece('toy-storage'), 25, ctx)!, 'top-edge', 'rounded')));
  assert.ok(rounded.parts.filter(p => p.name.startsWith('Top')).every(p => Object.values(p.banding!).every(s => s.thicknessMm === 1)), 'a shaped top');
});

test('a top nobody reaches, one under a worktop and one hung on a wall keep their own tape', () => {
  for (const id of ['dressing-hanging', 'bookcase', 'wall-shelves', 'wall-cupboard', 'kitchen:drawers']) {
    const tops = made(taped(piece(id))).parts.filter(p => p.boards.some(b => (b as { role?: string }).role === 'top'));
    assert.ok(tops.length > 0 && tops.every(p => Object.values(p.banding ?? {}).every(s => s.thicknessMm === 1)), id);
  }
  // A desk's front edge stands free over the knee space, if not over its drawers: an arm rests there.
  for (const id of ['desk', 'toy-storage']) assert.deepEqual(tapes(made(taped(piece(id))))['Top'], [2], id);
});

test('the lists name the thicker tape apart, by the metre and by the part, and it has its price', () => {
  const design = taped(piece('chest')), mp = made(design), layout = pieceCutLayout(ctx, mp), was = pieceCutLayout(ctx, made(piece('chest')));
  assert.deepEqual(layout.band.map(b => b.mm).sort(), [2, undefined]);
  assert.ok(Math.abs(layout.band.reduce((s, b) => s + b.metres, 0) - was.band.reduce((s, b) => s + b.metres, 0)) < .15, 'as many metres as before');
  const lines = (of: EditorDesign) => quote(ctx, buildModel(ctx, alone(of)), BUILDER_PROFILES[2]!, 'eur').lines.filter(l => l.group === 'edging').map(l => [l.label, l.unitPrice]);
  assert.deepEqual(lines(piece('chest')), [['Edge banding 1 mm', edgeBandEurM(1)]]);
  assert.deepEqual(lines(design), [['Edge banding 1 mm', edgeBandEurM(1)], ['Edge banding 2 mm', edgeBandEurM(2)]]);
  assert.ok(edgeBandEurM(2) > edgeBandEurM(1));
});

test('in a workshop\'s job the piece\'s own tape stands over the job\'s usual one, and a job that tapes every edge alike has its way', () => {
  const front = made(taped(piece('chest'))).parts.find(p => p.name === 'Drawer front')!.boards[0]!, side = made(taped(piece('chest'))).parts.find(p => p.name === 'Side')!.boards[0]!;
  const mm = (board: typeof front, job: Parameters<typeof resolveBanding>[3]) => [...new Set(Object.values(resolveBanding(ctx, board, undefined, job)).map(s => s.thicknessMm))];
  assert.deepEqual([mm(front, { frontMm: 1, carcassMm: .8, preMillMm: .5 }), mm(side, { frontMm: 1, carcassMm: .8 }), mm(front, .4)], [[2], [.8], [.4]]);
  const job = compileFactoryJob(ctx, alone(taped(piece('chest'))) as Parameters<typeof compileFactoryJob>[1]);
  assert.ok(JSON.stringify(job).includes('2 / 2 / 2 / 2'), 'the labels say it');
});
