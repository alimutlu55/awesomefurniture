/**
 * A top that stands out past its piece, on paper and in Make (documents/domain/top-drawing.ts, overall-size.ts): the sizes
 * people measure and carry by are to the top's ends, the fronts are drawn ending under it, its shaped edge is drawn as it
 * is cut and named on its part, and a piece whose top is its carcass's says and draws none of it.
 */
import { decorOf } from '../../src/furniture/domain/boards/board-decor';
import type { PlacedPiece } from '../../src/furniture/domain/placed-piece';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import type { TopEdit } from '../../src/furniture/application/commands/top-commands';
import { type EditorScene, startingScene } from '../../src/editing/application/projects/editor-scene';
import type { Dimensions, Item, Line } from '../../src/basics/domain/drawings/drawing';
import { overallOf } from '../../src/build/domain/overall-of';
import { pieceFront } from '../../src/documents/domain/piece-front';
import { technicalDrawings } from '../../src/documents/domain/technical-drawings';
import { unitDetailViews } from '../../src/documents/domain/unit-detail';
import { presetChoice } from '../../src/furniture/domain/piece-presets';
import { assemblyPlan } from '../../src/build/domain/assembly-plan';
import { pieceCutLayout } from '../../src/build/domain/make-cut-layout';
import { pieceMeasures } from '../../src/build/domain/make-measures';
import { standUpHeight } from '../../src/furniture/domain/make/stand-up';
import { buildModel } from '../../src/checks/domain/build-model';
import { BUILDER_PROFILES } from '../../src/checks/domain/catalog/builder-profiles';
import { boardEurM2 } from '../../src/catalogue/domain/engine/catalog/price-list';
import { quote } from '../../src/checks/domain/catalog/quote';
import { weightOf } from '../../src/checks/domain/physics/structure';
import { makePiece } from '../../src/build/domain/make-parts';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { createMakeExport } from '../../src/documents/presentation/make/make-export';
import { profiledBoardGeometry } from '../../src/view-3d/presentation/profiled-board-3d';
import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';

/** A sideboard on the wall of a room, its top as it is asked for: the drawings' input, and the piece taken apart. */
function sideboard(top?: TopEdit) {
  const scene = startingScene() as EditorScene, said: string[] = [];
  const commands = createSceneCommands(() => scene, { studioCtx: S, report: m => { said.push(m); } });
  scene.wardrobes = []; scene.studio = rectangleStudio(500, 400);
  const piece = commands.addCabinet(false, undefined, undefined, { ...presetChoice(S, 'sideboard'), placementWall: 'w1' })!;
  if (top) assert.equal(commands.setTop(top), true, said.join());
  const placed = { ...piece, design: piece.state, mark: 'A1' } as unknown as PlacedPiece, input = { studio: scene.studio, pieces: [placed] };
  return { d: piece.state, placed, input: input as never, made: makePiece(S, input as never, piece.id)! };
}
const OUT = { thicknessMm: 38, frontMm: 20, sideMm: 20, edge: 'slanted' } as const;
/** The lengths each dimension string gives, end to end, in order. */
const chains = (items: readonly Item[]) => items.filter((i): i is Dimensions => i.kind === 'dims').map(i => i.stops.slice(1).map((v, k) => Math.round(v - i.stops[k]!)));
const outlines = (items: readonly Item[]) => items.filter((i): i is Line => i.kind === 'line' && i.closed === true && i.stroke !== 'thin');
const view = (p: PlacedPiece, title: RegExp) => unitDetailViews(S, p).find(v => title.test(v.title))!.items;
const whole = (chain: readonly number[]) => chain.reduce((sum, v) => sum + v, 0);

test('the size over all takes the top\'s reach in, on the sheets, in Make and where the piece is stood up', () => {
  const plain = sideboard(), { d, made, input } = sideboard(OUT), over = overallOf(made);
  assert.deepEqual(overallOf(plain.made), plain.made.size);
  assert.ok(!('overall' in plain.made), 'a piece whose top is its carcass\'s is taken apart exactly as before');
  assert.equal(over.w, d.w + 4); assert.equal(over.h, d.h);
  assert.ok(Math.abs(over.d - Math.max(...made.boards.map(b => b.z1))) < 1e-9 && over.d > d.d + 2);
  const [w, h, depth] = pieceMeasures(made).map(m => Math.round(m.length * 10));
  assert.deepEqual([w, h, depth], [over.w, over.h, over.d].map(v => Math.round(v * 10)));
  const list = technicalDrawings(S, input, { preset: 'installation' }).flatMap(s => s.pieces).map(r => r.size);
  assert.ok(list.some(size => size.includes(String(Math.round(over.w * 10)))), 'the furniture list names the overall width');
  assert.equal(assemblyPlan(made).method.standUp, Math.round(standUpHeight(over.h, over.d) * 100) / 10);
  // The corners a carcass is measured across are its sides', not the top's.
  const diagonal = (m: typeof made) => assemblyPlan(m).steps.flatMap(s => s.checks).find(c => /diagonals/.test(c.text))!.value!;
  assert.equal(diagonal(made), diagonal(plain.made));
});

test('from the front the top\'s ends stand past the sides and every front ends under it', () => {
  const { d, placed } = sideboard(OUT), items = pieceFront(S, placed, 0), [outline] = outlines(items), xs = outline!.points.map(p => p.x);
  assert.deepEqual([Math.min(...xs), Math.max(...xs)], [-20, Math.round(d.w * 10) + 20]);
  // Slanted ends: at its underside the top is no wider than the sides it stands on.
  const under = outline!.points.filter(p => Math.abs(p.y - (d.h * 10 - 38)) < .6).map(p => p.x);
  assert.deepEqual([Math.min(...under), Math.max(...under)], [0, Math.round(d.w * 10)]);
  const fronts = items.filter((i): i is Line => i.kind === 'line' && i.fill !== undefined);
  assert.ok(fronts.length > 1);
  const ends = Math.max(...fronts.flatMap(f => f.points.map(p => p.y)));
  assert.ok(ends < d.h * 10 - 38 && ends > d.h * 10 - 38 - 10, `the highest front ends one gap under the top, at ${ends}`);
});

test('the shop sheet gives the carcass and the reach at both ends, and cuts the top as its edge is', () => {
  const { d, placed, made } = sideboard(OUT), w = Math.round(d.w * 10), over = Math.round(overallOf(made).d * 10);
  for (const title of [/front/i, /inside/i]) {
    const across = chains(view(placed, title));
    assert.ok(across.some(c => c.join() === [20, w, 20].join()), `${title}: carcass and reach`);
    assert.ok(across.some(c => c.length === 1 && c[0] === w + 40), `${title}: the width over all`);
  }
  const section = view(placed, /section/i), cut = section.filter((i): i is Line => i.kind === 'line' && i.stroke === 'cut' && i.points.some(p => p.x === over));
  assert.equal(cut.length, 1, 'only the top reaches that far');
  const under = cut[0]!.points.filter(p => Math.abs(p.y - (d.h * 10 - 38)) < .6).map(p => p.x), fronts = Math.max(...made.boards.filter(b => b.stock === 'front' || b.stock === 'door').map(b => b.z1)) * 10;
  assert.ok(Math.abs(Math.max(...under) - fronts) < 1, 'cut away underneath as far as it stands out: flush with the fronts');
  assert.ok(chains(section).some(c => whole(c) === over));
});

test('on the plan and the wall it stands on, what is set out beside the piece starts at the top\'s ends', () => {
  const strings = (top?: TopEdit) => technicalDrawings(S, sideboard(top).input, { preset: 'installation' }).slice(0, 2).map(sheet => chains(sheet.views[0]!.items)), w = Math.round(sideboard().d.w * 10);
  for (const items of strings(OUT)) assert.ok(items.some(c => c.join() === [1580, 20, w, 20, 1580].join()), JSON.stringify(items));
  for (const items of strings()) assert.ok(items.some(c => c.join() === [1600, w, 1600].join()), JSON.stringify(items));
});

test('a shaped edge is named on its part, and a slanted one takes a second tape along the cut', () => {
  const square = sideboard({ ...OUT, edge: 'square' }).made, rounded = sideboard({ ...OUT, edge: 'rounded' }).made, { made } = sideboard(OUT);
  const top = (m: typeof made) => m.parts.find(p => p.name === 'Top')!;
  assert.equal(top(square).note, undefined);
  for (const [piece, name] of [[made, 'Slanted edge'], [rounded, 'Rounded edge']] as const) {
    assert.ok(top(piece).note?.startsWith(name) && /front and both ends/.test(top(piece).note!), top(piece).note);
    assert.deepEqual(top(piece).cut, top(square).cut, 'the board is cut to the same size: the edge is shaped after');
  }
  const tape = (m: typeof made) => pieceCutLayout(S, m).band.reduce((sum, b) => sum + b.metres, 0), { cut } = top(made);
  assert.ok(Math.abs(tape(made) - tape(square) - (cut.length + 2 * cut.width + 3 * 4) / 100) < .11, `${tape(made)} against ${tape(square)}`);
  assert.equal(tape(rounded), tape(square));
  const { cutListCsv } = createMakeExport({ studioCtx: S }), list = (m: typeof made) => cutListCsv(m, id => id, 0).split('\r\n');
  assert.ok(list(made)[0]!.endsWith('Edge shape') && list(made).some(row => row.includes('Slanted edge')));
  assert.ok(!list(sideboard().made)[0]!.includes('Edge shape'), 'the list of a piece with no shaped edge is as it was');
});

test('a thick top weighs and costs as the board it is cut from', () => {
  const [plain, thick] = [sideboard(), sideboard(OUT)], top = (m: typeof thick.made) => m.boards.find(b => b.name === 'Top')!;
  const kg = (m: typeof thick) => weightOf(S, top(m.made), decorOf(S, top(m.made), m.d)), size = (m: typeof thick) => { const { cut } = top(m.made); return cut.length * cut.width * cut.thickness; };
  assert.ok(Math.abs(kg(thick) / kg(plain) - size(thick) / size(plain)) < 1e-6);
  const decor = decorOf(S, top(thick.made), thick.d);
  assert.ok(boardEurM2(S, decor, 3.8) >= 2 * boardEurM2(S, decor, 1.8), 'two boards\' worth of core');
  const boardsOf = (m: typeof thick) => quote(S, buildModel(S, m.input), BUILDER_PROFILES[0], 'eur').lines.filter(l => l.group === 'boards');
  assert.equal(boardsOf(thick).filter(l => l.label.includes(', 38 mm')).length, 1, 'bought as a sheet of its own');
  assert.ok(!boardsOf(plain).some(l => l.label.includes(', 38 mm')));
});

test('the 3D view draws the edge as it is cut: closed, no wider than its board, its faces turned outwards', () => {
  for (const edge of ['rounded', 'slanted'] as const) {
    const top = cabinetBoards(S, sideboard({ ...OUT, edge }).d).find(b => b.role === 'top')!, geometry = profiledBoardGeometry(top), at = geometry.getAttribute('position');
    geometry.computeBoundingBox();
    const size = geometry.boundingBox!.getSize(new THREE.Vector3());
    for (const [a, b] of [[size.x, top.x1 - top.x0], [size.y, top.y1 - top.y0], [size.z, top.z1 - top.z0]] as const) assert.ok(Math.abs(a - b) < 1e-4, `${edge}: ${a} against ${b}`);
    const p = (i: number) => new THREE.Vector3().fromBufferAttribute(at, i), normal = new THREE.Vector3(), open = new Map<string, number>();
    let volume = 0;
    for (let i = 0; i < at.count; i += 3) {
      const [a, b, c] = [p(i), p(i + 1), p(i + 2)] as const, face = b.clone().sub(a).cross(c.clone().sub(a));
      volume += a.dot(b.clone().cross(c)) / 6;
      if (face.length() > 1e-9) for (let k = 0; k < 3; k++) assert.ok(normal.fromBufferAttribute(geometry.getAttribute('normal'), i + k).dot(face) > 0, `${edge}: a face shaded from inside`);
      const name = (v: THREE.Vector3) => v.toArray().map(n => (Math.round(n * 1e4) / 1e4 + 0).toFixed(4)).join();
      for (const [m, n] of [[a, b], [b, c], [c, a]] as const) { const key = [name(m), name(n)].sort().join('|'); if (name(m) !== name(n)) open.set(key, (open.get(key) ?? 0) + 1); }
    }
    assert.ok([...open.values()].every(n => n % 2 === 0), `${edge}: a gap in the board`);
    // What the cut takes off, against the box: cut back 2 cm over 2.6 cm of its height, along the front and both ends.
    const box = size.x * size.y * size.z, off = box - volume;
    if (edge === 'slanted') assert.ok(Math.abs(off - 2 * 2.6 / 2 * (size.x + 2 * size.z)) / off < .05, `${off} cut away`);
    else assert.ok(off > 0 && off / box < .01, `${off} rounded off`);
  }
});
