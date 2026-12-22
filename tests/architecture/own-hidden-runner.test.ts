// A business's own runner under the drawer's bottom, by the numbers of its maker's sheet: asked for with that mounting only,
// refused where nothing can be built to them, and a piece on it built by them. The numbers are made up, none of them the
// app's own hidden runner's, so one borrowed from there fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { startingScene } from '../../src/application/projects/editor-mapper';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { hardwareList } from '../../src/domain/drawings/hardware-list';
import { buildModel } from '../../src/domain/engine/build-model';
import { fitDefects } from '../../src/domain/fit/fit-proof';
import { presetChoice } from '../../src/domain/furniture/piece-presets';
import { RUNNER_ENTRY } from '../../src/domain/hardware/hardware-registry';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { backFaceOf } from '../../src/domain/wardrobe/carcass';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { createMakePanelTabs } from '../../src/presentation/make/make-panel-tabs';
import { completeProfile } from '../helpers/complete-profile';
import { alone } from './rule-fixtures';

const row = (lengthMm: number, ...more: readonly number[]) => ({ lengthMm, boxMm: lengthMm - 12, firstScrewMm: 35, secondScrewMm: 67, thirdScrewMm: 195, ...more.length ? { fourthScrewMm: more[0] } : {} });
const SHEET = {
  name: 'Test hidden runner', code: 'TEST-H35', supplier: 'Test maker', priceEur: 33.4, sheet: 'Test hidden sheet, edition 2: made-up numbers for tests',
  mounting: 'under-bottom', loadKg: 35, softClose: 'yes', opensPercent: 95,
  hiddenLengths: [row(260), row(310), row(360, 291), row(410, 291), row(460, 291), row(510, 291)],
  insideLessMm: 49, depthBeyondMm: 5, underMm: 14, overMm: 6, setbackMm: 1, wallMinMm: 13, wallMaxMm: 19, bottomUpMm: 12, boardMinMm: 16, boardMaxMm: 25,
  railMm: 44, holesUpMm: 34, slotMm: 8, screwDiameterMm: 4, screwLengthMm: 14, screwHoleDiameterMm: 3, screwHoleDepthMm: 11,
  hookInsideMm: 9, hookUpMm: 12, hookHoleDiameterMm: 5, hookHoleDepthMm: 9, innerScrewMm: 20,
};
const { hiddenLengths: ROWS } = SHEET, mm = (cm: number) => Math.round(cm * 1000) / 100;

/** The joinery test studio with this runner of its own beside the one it has. */
const file = JSON.parse(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8')) as { collections: { 'drawer-runners': { own: unknown[] } } };
file.collections['drawer-runners'].own.push({ id: 'test-hidden', ...SHEET });
const source = { business: 'joinery', profile: deserializeBusinessProfile(JSON.stringify(file)), assets: '/businesses/joinery/' };
const ctx = studioContext(catalogFromSource(source), source), OWN = 'b:joinery:test-hidden';

const resolve = (values: Record<string, unknown>) => resolveCatalog(completeProfile({ collections: { 'drawer-runners': { own: [{ id: 'r', ...SHEET, ...values }] } } }) as never, { business: 'fixture' });
const refused = (values: Record<string, unknown>, field: string, says: RegExp) => {
  const result = resolve(values);
  assert.ok(!result.ok, JSON.stringify(values));
  assert.ok(result.problems.some(p => p.path.includes(`own[0].${field}`) && says.test(p.message)), JSON.stringify(result.problems));
};

test('own hidden runner · every number a cut or a hole follows from is asked for by name, none borrowed', () => {
  assert.ok(resolve({}).ok, JSON.stringify(resolve({})).slice(0, 400));
  const asked = RUNNER_ENTRY.ownVariant!.fields.filter(f => !f.when || f.when.values.includes('under-bottom'));
  assert.deepEqual(asked.map(f => f.key).filter(key => !(key in SHEET)), [], 'a field this sheet does not state');
  for (const { key } of asked) refused({ [key]: undefined }, key, /required/);
  for (const key of ['boxMm', 'firstScrewMm', 'secondScrewMm', 'thirdScrewMm']) refused({ hiddenLengths: [{ ...ROWS[0]!, [key]: undefined }] }, `hiddenLengths[0].${key}`, /required/);
});

test('own hidden runner · what only a rail under the sides has is not asked of it, and is refused', () => {
  for (const [key, value] of Object.entries({ lengths: [{ lengthMm: 260, boxMm: 248, firstScrewMm: 35, secondScrewMm: 83, pegMm: 227 }], widthLessMm: 25, pegHoleDiameterMm: 5, pegHoleDepthMm: 12, hookInMm: 8, pinInsideMm: 14, pinBehindMm: 28, pinHoleDiameterMm: 9 }))
    refused({ [key]: value }, key, /not a field of an under-bottom mounting/);
});

test('own hidden runner · a sheet that cannot be built to is refused at the field', () => {
  const one = (values: object) => ({ hiddenLengths: [{ ...ROWS[0]!, ...values }] });
  for (const [values, field, says] of [
    [{ hiddenLengths: [] }, 'hiddenLengths', /at least 1 row/],
    [one({ secondScrewMm: 30 }), 'hiddenLengths', /second screw must be behind the first/],
    [one({ thirdScrewMm: 60 }), 'hiddenLengths', /third screw must be behind the second/],
    [one({ fourthScrewMm: 190 }), 'hiddenLengths', /fourth screw must be behind the third/],
    [one({ thirdScrewMm: 260 }), 'hiddenLengths', /260 mm runner: its last screw, 260 mm in, is past its end/],
    [one({ boxMm: 290 }), 'hiddenLengths', /deeper than the runner/],
    [{ insideLessMm: 190 }, 'insideLessMm', /250 mm opening/],
    // 20.5 each side less a 19 mm wall leaves the rail, 1.5 mm thick, no room beside the box.
    [{ insideLessMm: 41 }, 'insideLessMm', /rail beside a drawer with the thickest wall/],
    [{ screwHoleDepthMm: 16 }, 'screwHoleDepthMm', /through/],
    [{ holesUpMm: 45 }, 'holesUpMm', /behind the rail/],
    [{ hookInsideMm: 2 }, 'hookInsideMm', /inside the back/],
    [{ hookUpMm: 10 }, 'hookUpMm', /over the drawer's bottom/],
    [{ innerScrewMm: 100 }, 'innerScrewMm', /260 mm runner: .*past its end/],
  ] as const) refused(values as Record<string, unknown>, field, says);
});

/** A piece in a room of a studio, put on its own hidden runner in one tap. */
function onIt(id: 'chest' | 'drawers' | 'wardrobe', studioCtx = ctx, runner = OWN) {
  const ctx = studioCtx;
  const scene = startingScene(), said: string[] = [], scenes = createSceneCommands(() => scene, { studioCtx: ctx, report: m => said.push(m) });
  const state = structuredClone((id === 'drawers' ? scenes.addKitchenUnit(id) : scenes.addCabinet(false, 'regular', undefined, id === 'chest' ? presetChoice(ctx, id) : undefined))!.state) as EditorState;
  if (id === 'wardrobe') Object.assign(state, { w: 60, h: 220, n: 1, wt: [1], doors: 'none', secs: [[{ k: 'drawer', h: 22 }, { k: 'drawer', h: 22 }, { k: 'long', h: 150 }]] });
  const design = createDesignCommands(ctx, () => state, { report: m => said.push(m), checkpoint: () => {} }, { fittings: undefined, items: ctx, limits: ctx.limits });
  assert.equal(design.setDrawerRunner(runner), true, said.join());
  return makePiece(ctx, alone(state), 1)!;
}

for (const id of ['chest', 'drawers', 'wardrobe'] as const) test(`own hidden runner · ${id} on it: box, runner and every hole by its sheet`, () => {
  const mp = onIt(id);
  assert.ok(mp.drawers.length > 0);
  assert.deepEqual(verifyPiece(ctx, mp).map(v => v.what), []);
  assert.deepEqual(fitDefects(ctx, mp).map(v => v.what), []);
  for (const d of mp.drawers) {
    const [left, right] = d.sides.map(i => mp.boards[i]!) as [typeof mp.boards[0], typeof mp.boards[0]], back = mp.boards[d.back]!, bottom = mp.boards[d.bottom]!, front = mp.boards[d.front]!;
    const pair = mp.fittings.find(f => f.runner?.moving.includes(d.sides[0]))!, [a, b] = pair.runner!.fixed.map(i => mp.boards[i]!) as [typeof left, typeof left];
    const inner = d.applied === null, face = inner ? left.z1 : front.z1, edge = Math.min(a.z1, b.z1), end = Math.min(face, edge), sheet = ROWS.find(r => r.lengthMm === Number(pair.size))!;
    assert.equal(pair.item, OWN);
    assert.equal(mm(b.x0 - a.x1 - (right.x0 - left.x1)), SHEET.insideLessMm, 'narrower inside than its opening');
    assert.equal(sheet, ROWS.filter(r => r.lengthMm + SHEET.depthBeyondMm <= mm(end - backFaceOf(ctx, mp.piece.design)) + 1e-6).at(-1), 'the longest there is room for');
    assert.equal(mm(face - back.z0), sheet.boxMm);
    if (!inner && mp.boards[d.applied!]!.z0 < mp.piece.design.d + .01) assert.equal(mm(edge - face), SHEET.setbackMm);
    assert.equal(mm(bottom.y0 - left.y0), SHEET.bottomUpMm);
    assert.equal(mm(back.y0), mm(bottom.y0), 'the back ends over the runner');
    const wall = mm(left.x1 - left.x0);
    assert.ok(wall >= SHEET.wallMinMm && wall <= SHEET.wallMaxMm, `${wall} mm walls`);
    const hooks = mp.holes.filter(h => h.board === d.back && h.kind === 'runner').sort((p, q) => p.at[0] - q.at[0]);
    assert.deepEqual(hooks.map(h => [mm(h.at[0]), mm(h.at[1] - bottom.y0), h.axis, h.d, h.depth]),
      [left.x1 + .9, right.x0 - .9].map(x => [mm(x), SHEET.hookUpMm, 2, SHEET.hookHoleDiameterMm, SHEET.hookHoleDepthMm]));
    const wants = [sheet.firstScrewMm, sheet.secondScrewMm, sheet.thirdScrewMm, ...'fourthScrewMm' in sheet ? [sheet.fourthScrewMm!] : []];
    pair.runner!.fixed.forEach((i, k) => {
      const holes = mp.holes.filter(h => h.board === i && h.kind === 'runner' && h.sign === (k ? 1 : -1) && Math.abs(h.at[1] - pair.at[1]) < 1e-6).sort((p, q) => q.at[2] - p.at[2]);
      assert.equal(holes.length, wants.length);
      holes.forEach((h, at) => {
        assert.deepEqual([mm(h.at[1] - left.y0), h.d, h.depth, mp.fittings[h.of!]!.size], [SHEET.holesUpMm - SHEET.underMm, 3, 11, '4 × 14']);
        const steps = (mm(end - h.at[2]) - (inner ? wants[at]! - 35 + SHEET.innerScrewMm : wants[at]!)) / (inner ? SHEET.slotMm : -SHEET.slotMm);
        assert.ok([0, 1, 2].some(step => Math.abs(steps - step) < 1e-6), `a screw ${mm(end - h.at[2])} mm in, ${wants[at]} on the sheet`);
      });
    });
  }
  const loads = buildModel(ctx, alone(mp.piece.design)).pieces[0]!.loads.filter(l => l.kind === 'runner-load');
  assert.ok(loads.length === mp.drawers.length && loads.every(l => l.limit === SHEET.loadKg));
});

test('own hidden runner · Make and the hardware list name it, its sheet and its two locking devices a drawer', () => {
  const mp = onIt('chest'), name = `${SHEET.name} · ${SHEET.code}`, tab = createMakePanelTabs({ studioCtx: ctx }).hardwareTab(mp), rows = hardwareList(ctx, [mp.piece])[0]!.rows;
  assert.ok(tab.includes(name) && tab.includes(SHEET.sheet));
  assert.equal(rows.find(r => r[0]!.includes(name))![2], String(mp.drawers.length));
  for (const side of ['left', 'right']) assert.ok(rows.some(r => r[0]!.startsWith('Drawer locking device') && r[1] === side && r[2] === String(mp.drawers.length)), JSON.stringify(rows));
  assert.ok(!mp.fittings.some(f => f.kind === 'drawerLock'));
});

test('own hidden runner · one for thin walls alone brings the boxes it carries, as the app\'s does', () => {
  const profile = JSON.parse(readFileSync(new URL('../../businesses/furnidraw/profile.json', import.meta.url), 'utf8')) as { collections: { 'drawer-runners': { own?: unknown[] } } };
  profile.collections['drawer-runners'].own = [{ id: 'thin', ...SHEET, wallMaxMm: 15 }];
  const source = { business: 'furnidraw', profile: deserializeBusinessProfile(JSON.stringify(profile)), assets: '/' };
  const studio = studioContext(catalogFromSource(source), source), mp = onIt('chest', studio, 'b:furnidraw:thin');
  assert.deepEqual([...new Set(mp.boards.filter(b => /^Box (side|back|front)$/.test(b.name)).map(b => b.decorId))], ['riga-wood-riga-lacquer']);
  assert.deepEqual(verifyPiece(studio, mp).map(v => v.what), []);
});
