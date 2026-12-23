import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { startingScene } from '../../src/saving/application/editor-mapper';
import type { EditorState } from '../../src/editing/application/projects/editor-scene';
import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
import { buildModel } from '../../src/checks/domain/build-model';
import { presetChoice } from '../../src/furniture/domain/piece-presets';
import { RUNNER_ENTRY } from '../../src/catalogue/domain/hardware/hardware-registry';
import { NARROWEST_DRAWER_MM } from '../../src/catalogue/domain/hardware/own-runner';
import { runnerGeometry } from '../../src/catalogue/domain/hardware/piece-runner';
import { withHardwareVariant } from '../../src/catalogue/domain/hardware/piece-variants';
import { assemblyPlan } from '../../src/build/domain/assembly-plan';
import { isDrawerBoxFitting } from '../../src/catalogue/domain/make/board-values';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { backFaceOf } from '../../src/furniture/domain/wardrobe/carcass';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { FITTINGS } from '../../src/design/domain/wardrobe/fittings';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { createAssemblyPlanText } from '../../src/documents/presentation/make/assembly-plan-text';
import { instructionFor } from '../../src/documents/presentation/make/assembly-step-words';
import { createMakePanelTabs } from '../../src/documents/presentation/make/make-panel-tabs';
import { completeProfile } from '../helpers/complete-profile';
import { alone } from './rule-fixtures';

const sources = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? sources(join(dir, e.name)) : /\.(ts|js)$/.test(e.name) ? [join(dir, e.name)] : []);

test('only the hardware registry reads the runner entry\'s numbers: everything else asks the piece\'s runner (pieceRunner)', () => {
  // What a list says of any runner is not a number a drawer is built to.
  const said = /^\.(key|name|display\.listLine)\b/;
  const found = sources('src').filter(file => !file.startsWith(join('src', 'domain', 'hardware'))).flatMap(file => {
    const code = readFileSync(file, 'utf8').replace(/^import[^;]*;/gm, '').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    return [...[...code.matchAll(/\bRUNNER_ENTRY\b/g)].filter(m => !said.test(code.slice(m.index + m[0].length))).map(() => `${file}: RUNNER_ENTRY`),
      ...[...code.matchAll(/\b(?:requireH|h)ardware\(['"]runner['"]\)|\bRUNNER_[A-Z]+\b/g)].filter(m => m[0] !== 'RUNNER_ENTRY' && m[0] !== 'RUNNER_MOUNTINGS').map(m => `${file}: ${m[0]}`)];
  });
  assert.deepEqual(found, []);
});

test('every platform runner states its geometry, its lengths from the shortest', () => {
  for (const product of RUNNER_ENTRY.variants!) {
    const { lengths } = runnerGeometry(product);
    assert.ok(lengths.length > 0, product.key);
    assert.deepEqual(lengths.map(l => l.lengthMm), lengths.map(l => l.lengthMm).sort((p, q) => p - q), product.key);
  }
});

/** The joinery test studio, and its own runner as its sheet gives it (tests/fixtures/businesses/joinery.json). */
const file = readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8');
const source = { business: 'joinery', profile: deserializeBusinessProfile(file), assets: '/businesses/joinery/' };
const JOINERY = studioContext(catalogFromSource(source), source);
type Row = Readonly<Record<'lengthMm' | 'boxMm' | 'firstScrewMm' | 'secondScrewMm' | 'pegMm', number>>;
const SHEET = (JSON.parse(file) as { collections: { 'drawer-runners': { own: [Readonly<Record<string, number>> & { readonly lengths: readonly Row[]; readonly [text: string]: unknown }] } } }).collections['drawer-runners'].own[0];
const n = (key: string) => SHEET[key] as number;
const OWN = 'b:joinery:test-runner';
const onOwn = <D extends EditorDesign>(design: D): D => withHardwareVariant(JOINERY, design, RUNNER_ENTRY.key, OWN);
const room = () => createSceneCommands(() => scene, { studioCtx: JOINERY, report: () => {} }), scene = startingScene();
const storage = (id: string) => structuredClone(room().addCabinet(false, 'regular', undefined, presetChoice(JOINERY, id))!.state) as EditorState;
const wardrobeWith = (...items: { k: string; h: number }[]): EditorDesign => {
  const design = structuredClone(room().addCabinet(false, 'regular')!.state) as EditorState;
  return { ...design, w: 60, h: 220, n: 1, wt: [1], doors: 'none', secs: [items] as EditorDesign['secs'] };
};
const kitchen = () => structuredClone(room().addKitchenUnit('drawers')!.state) as EditorState;
const PIECES: readonly (readonly [string, () => EditorDesign])[] = [
  ['a chest of drawers', () => storage('chest')],
  ['a wardrobe\'s drawers', () => wardrobeWith({ k: 'drawer', h: 22 }, { k: 'drawer', h: 22 }, { k: 'long', h: 150 })],
  ['a kitchen\'s drawers', kitchen],
  ['a shoe pull-out', () => wardrobeWith({ k: 'shoepull', h: 22 }, { k: 'long', h: 150 })],
];
const mm = (cm: number) => Math.round(cm * 1000) / 100;

for (const [name, design] of PIECES) test(`own runner · ${name} on it: box, runner and every hole by its sheet`, () => {
  const mp = makePiece(JOINERY, alone(onOwn(design())), 1)!;
  assert.ok(mp.drawers.length > 0, 'it has drawers');
  assert.deepEqual(verifyPiece(JOINERY, mp).map(v => v.what), []);
  const runners = mp.fittings.filter(f => f.runner);
  assert.equal(runners.length, mp.drawers.length);
  for (const d of mp.drawers) {
    const [left, right] = d.sides.map(i => mp.boards[i]!) as [typeof mp.boards[0], typeof mp.boards[0]], back = mp.boards[d.back]!, bottom = mp.boards[d.bottom]!;
    const index = mp.fittings.findIndex(f => f.runner?.moving.includes(d.sides[0])), f = mp.fittings[index]!, [a, b] = f.runner!.fixed.map(i => mp.boards[i]!) as [typeof left, typeof left];
    assert.equal(f.item, OWN);
    // The box: how wide, how deep, how high up, and how thick a wall it was cut from.
    assert.equal(mm(right.x1 - left.x0), mm(b.x0 - a.x1) - n('widthLessMm'), 'as wide as the opening less what the sheet says');
    assert.equal(mm(left.x0 - a.x1), n('widthLessMm') / 2, 'half of it each side');
    const face = d.applied === null ? left.z1 : mp.boards[d.front]!.z1, row = SHEET.lengths.find(l => l.lengthMm === Number(f.size))!;
    assert.ok(row, `${f.size} mm is one of its lengths`);
    assert.equal(mm(face - back.z0), row.boxMm, 'the box that goes with its length');
    const room = mm(face - backFaceOf(JOINERY, mp.piece.design)) - n('depthBeyondMm');
    assert.equal(row, SHEET.lengths.filter(l => l.lengthMm <= room).at(-1), 'the longest the piece is deep enough for');
    if (d.applied !== null && mp.boards[d.applied]!.z0 < mp.piece.design.d + .01) assert.equal(mm(Math.min(a.z1, b.z1) - face), n('setbackMm'), 'set back from the cabinet\'s edge');
    // The lowest stands this far over the board under it, or over its own front's edge where that is inside the opening.
    if (left.y0 === Math.min(...mp.drawers.map(o => mp.boards[o.sides[0]]!.y0))) {
      const under = mp.boards.filter(q => q.y1 <= left.y0 && q.x0 < right.x1 && q.x1 > left.x0 && q.y1 - q.y0 < 5 && q.stock === 'carcass').map(q => q.y1);
      assert.equal(mm(left.y0 - Math.max(...under, ...d.applied === null ? [mp.boards[d.front]!.y0] : [])), n('underMm'));
    }
    assert.equal(mm(bottom.y0 - left.y0), n('bottomUpMm'), 'its bottom');
    const wall = mm(left.x1 - left.x0);
    assert.ok(wall >= n('wallMinMm') && wall <= n('wallMaxMm'), `a ${wall} mm wall`);
    // In the cabinet: two screws and the rear peg, each on the line, on the runner's own steps where one gives way.
    for (const [post, i] of [[a, f.runner!.fixed[0]!], [b, f.runner!.fixed[1]!]] as const) {
      const holes = mp.holes.filter(h => h.board === i && h.kind === 'runner' && Math.abs(h.at[1] - f.at[1]) < 1e-6 && (h.of === index || mp.fittings[h.of!]?.purpose === 'runner-mount' && h.sign === (post === a ? -1 : 1)));
      assert.equal(holes.length, 3);
      for (const h of holes) assert.equal(mm(left.y0 - h.at[1]), n('underMm') - n('holesUpMm'), 'on its line');
      const screws = holes.filter(h => h.of !== index), peg = holes.find(h => h.of === index)!;
      assert.deepEqual(screws.map(h => [h.d, h.depth]), [1, 2].map(() => [n('screwHoleDiameterMm'), n('screwHoleDepthMm')]));
      assert.deepEqual([peg.d, peg.depth], [n('pegHoleDiameterMm'), n('pegHoleDepthMm')]);
      const edge = Math.max(a.z1, b.z1), at = (h: typeof peg) => mm(edge - h.at[2]), onStep = (from: number, h: typeof peg) => Math.abs((at(h) - from) / n('slotMm') % 1) < 1e-6;
      for (const h of screws) assert.ok(onStep(row.firstScrewMm, h), `a screw ${at(h)} mm in`);
      assert.ok(onStep(row.pegMm, peg), `the rear hole ${at(peg)} mm in`);
    }
    const screws = mp.fittings.filter(s => s.purpose === 'runner-mount' && Math.abs(s.at[1] - f.at[1]) < 1e-6);
    assert.ok(screws.length >= 4 && screws.every(s => s.size === `${n('screwDiameterMm')} × ${n('screwLengthMm')}`), screws.map(s => s.size).join());
    // In the box: the hook's hole up into the back, the pin's through the bottom.
    for (const side of [left, right]) {
      const hook = mp.holes.find(h => h.board === d.back && h.kind === 'runner' && h.at[0] > side.x0 && h.at[0] < side.x1)!;
      assert.deepEqual([mm(hook.at[2] - back.z0), hook.d, hook.depth], [n('hookInMm'), n('hookHoleDiameterMm'), n('hookHoleDepthMm')]);
      const x = side === left ? side.x1 + n('pinInsideMm') / 10 : side.x0 - n('pinInsideMm') / 10;
      const pin = mp.holes.find(h => h.board === d.bottom && h.kind === 'runner' && Math.abs(h.at[0] - x) < 1e-6)!;
      assert.deepEqual([mm(side.z1 - pin.at[2]), pin.d, pin.depth], [n('pinBehindMm'), n('pinHoleDiameterMm'), 0]);
    }
  }
  const loads = buildModel(JOINERY, alone(mp.piece.design)).pieces[0]!.loads.filter(l => l.kind === 'runner-load');
  assert.equal(loads.length, mp.drawers.length);
  for (const l of loads) assert.equal(l.limit, n('loadKg'));
});

test('own runner · a hole with nothing in its way is where the sheet has it', () => {
  // A chest's sides have nothing else in them at its lowest drawer but the runner.
  const mp = makePiece(JOINERY, alone(onOwn(storage('chest'))), 1)!, index = mp.fittings.findIndex(f => f.runner), f = mp.fittings[index]!, post = mp.boards[f.runner!.fixed[0]!]!;
  const row = SHEET.lengths.find(l => l.lengthMm === Number(f.size))!;
  const ins = mp.holes.filter(h => h.board === f.runner!.fixed[0] && h.kind === 'runner' && Math.abs(h.at[1] - f.at[1]) < 1e-6).map(h => mm(post.z1 - h.at[2])).sort((p, q) => p - q);
  assert.deepEqual(ins, [row.firstScrewMm, row.secondScrewMm, row.pegMm]);
});

test('own runner · a piece on the app\'s runner in the same studio is built as before', () => {
  const chest = storage('chest'), mp = makePiece(JOINERY, alone(chest), 1)!;
  assert.ok(mp.fittings.filter(f => f.runner).every(f => f.item === undefined && f.size === '400'));
});

const { id: _id, ...good } = SHEET as Record<string, unknown>;
const resolve = (values: Record<string, unknown>) => resolveCatalog(completeProfile({ collections: { 'drawer-runners': { own: [{ id: 'r', ...good, ...values }] } } }) as never, { business: 'fixture' });

test('own runner · every number a cut or a hole follows from is asked for by name, none borrowed', () => {
  assert.ok(resolve({}).ok, JSON.stringify(resolve({})).slice(0, 300));
  for (const field of RUNNER_ENTRY.ownVariant!.fields.filter(f => !f.when || f.when.values.includes('under-sides'))) {
    const result = resolve({ [field.key]: undefined });
    assert.ok(!result.ok, `${field.key} left out`);
    assert.ok(result.problems.some(p => p.path.endsWith(`own[0].${field.key}`)), `${field.key}: ${result.problems.map(p => p.path).join()}`);
  }
});

test('own runner · a sheet that cannot be built to is refused at the field', () => {
  const rows = SHEET.lengths;
  for (const [values, field, says] of [
    [{ lengths: [] }, 'lengths', /at least 1 row/],
    [{ wallMinMm: 20, wallMaxMm: 16 }, 'wallMaxMm', /thinnest/],
    [{ boardMinMm: 22, boardMaxMm: 16 }, 'boardMaxMm', /thinnest/],
    [{ lengths: [{ ...rows[0]!, pegMm: 260 }] }, 'lengths', /260 mm runner: its rear hole, 260 mm in, is past its end/],
    [{ lengths: [{ ...rows[0]!, pegMm: 80 }] }, 'lengths', /behind its screws/],
    [{ lengths: [{ ...rows[0]!, secondScrewMm: 30 }] }, 'lengths', /behind the first/],
    [{ lengths: [{ ...rows[0]!, boxMm: 290 }] }, 'lengths', /deeper than the runner/],
    [{ widthLessMm: 180 }, 'widthLessMm', /250 mm opening/],
    [{ screwHoleDepthMm: 15 }, 'screwHoleDepthMm', /through/],
    [{ pegHoleDepthMm: 15 }, 'pegHoleDepthMm', /through/],
    [{ holesUpMm: 40 }, 'holesUpMm', /behind the rail/],
    [{ hookInMm: 14 }, 'hookInMm', /inside the back/],
  ] as const) {
    const result = resolve(values as Record<string, unknown>);
    assert.ok(!result.ok, JSON.stringify(values));
    assert.ok(result.problems.some(p => p.path.includes(`own[0].${field}`) && says.test(p.message)), JSON.stringify(result.problems));
  }
});

test('own runner · the narrowest opening it must leave a drawer in is the drawer fittings\' own', () => {
  assert.equal(Math.min(...FITTINGS.filter(f => isDrawerBoxFitting(f.key)).map(f => f.fits.minWidth)) * 10, NARROWEST_DRAWER_MM);
});

test('own runner · Make, its written plan and the hardware list name it, its screw, its hole and its sheet', () => {
  const mp = makePiece(JOINERY, alone(onOwn(storage('chest'))), 1)!, name = `${SHEET.name} · ${SHEET.code}`, sheet = String(SHEET.sheet);
  const { hardwareTab } = createMakePanelTabs({ studioCtx: JOINERY }), tab = hardwareTab(mp);
  assert.match(tab, new RegExp(`${name}.*410 mm pair`));
  assert.ok(tab.includes(sheet), 'the sheet its numbers are from');
  const step = assemblyPlan(mp).steps.find(s => s.stage === 'drawer-runners')!, plan = createAssemblyPlanText({ studioCtx: JOINERY }).stepMarkup(step);
  assert.ok(plan.includes(name));
  for (const text of [step.summary, instructionFor('drawer-runners', false, mp)]) assert.match(text, /its 6 mm hole/);
  for (const text of [step.fixes.find(f => f.kind === 'runner')!.how, instructionFor('drawer-runners', false, mp)]) assert.match(text, /two 3\.5 × 14 mm/);
  const [list] = hardwareList(JOINERY, [mp.piece]), row = list!.rows.find(r => r[0]!.includes(name))!;
  assert.deepEqual([row[1], row[2]], ['410 mm', String(mp.drawers.length)]);
  assert.ok(list!.notes!.some(note => note.includes(sheet)));
});

test('the app\'s runner says no sheet: Make and the lists read as before', () => {
  const mp = makePiece(JOINERY, alone(storage('chest')), 1)!;
  assert.doesNotMatch(createMakePanelTabs({ studioCtx: JOINERY }).hardwareTab(mp), /maker's sheet/);
  assert.equal(hardwareList(JOINERY, [mp.piece])[0]!.notes!.length, 2);
});
