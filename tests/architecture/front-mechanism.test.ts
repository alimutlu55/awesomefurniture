import type { Fitting } from '../../src/furniture/domain/boards/joinery';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { constructionCases } from './construction-cases';
import { alone, goldenWardrobes, welcomeSpaces } from './rule-fixtures';
import { makePiece, type MakePiece } from '../../src/build/domain/make-parts';
import { MECHANISMS, frontMechanism, workingMotions } from '../../src/build/domain/front-mechanism';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { buildModel } from '../../src/checks/domain/build-model';
import { buildabilityPack } from '../../src/checks/domain/rules/buildability-pack';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';

/**
 * A front opens only on its mechanism (make/front-mechanism.ts), as in a workshop: hinges on an upright, a lift fitting,
 * an appliance's kit, runners, a track. One with none does not open, and the engine blocks the piece.
 */

const make = (design: EditorDesign) => makePiece(PLATFORM_STUDIO, alone(design), 1)!;
const isFront = (mp: MakePiece, i: number) => mp.boards[i]!.stock === 'door' || mp.boards[i]!.stock === 'front';
/** The piece with the fittings `drop` picks unhooked from every board, as if Make had not set them out (the list keeps
 * its places: the steps and holes name fittings by place). */
const without = (mp: MakePiece, drop: (f: Fitting) => boolean): MakePiece => {
  const fittings = mp.fittings.map(f => { if (!drop(f)) return f; const { runner: _r, cargo: _c, ...rest } = f; return { ...rest, boards: [] }; });
  return { ...mp, fittings, motions: workingMotions(mp.boards, mp.opens, fittings, mp.drawers).motions };
};

test('what moves each kind of front is read from the front types, not listed', () => {
  assert.deepEqual([...MECHANISMS.swing].sort(), ['applianceKit', 'hinge']);
  assert.deepEqual(MECHANISMS['tilt-top'], ['liftFitting']);
  assert.deepEqual(MECHANISMS['tilt-bottom'], ['applianceKit']);
  assert.deepEqual(MECHANISMS.slide, ['runner']);
  assert.deepEqual(MECHANISMS.glide, ['slidingTrack']);
});

test('every front that opens, on every kitchen unit, preset, storage piece, shape, golden and welcome design, opens on its mechanism', () => {
  const pieces: [string, MakePiece][] = [
    ...constructionCases.flatMap(([name, d]) => { const mp = makePiece(PLATFORM_STUDIO, alone(d), 1); return mp ? [[name, mp] as [string, MakePiece]] : []; }),
    ...goldenWardrobes().map(([name, d]) => [name, make({ ...d, doors: 'hinged' })] as [string, MakePiece]),
    ...welcomeSpaces().flatMap(([name, input]) => placePieces(PLATFORM_STUDIO, input).flatMap(p => { const mp = makePiece(PLATFORM_STUDIO, input, p.id); return mp ? [[name + ' ' + p.mark, mp] as [string, MakePiece]] : []; })),
  ];
  let opening = 0;
  for (const [name, mp] of pieces) mp.opens.forEach((m, i) => {
    if (!m || !isFront(mp, i)) return;
    opening++;
    assert.ok(mp.motions[i], `${name}: ${mp.boards[i]!.name} opens on nothing`);
    assert.ok(frontMechanism(mp.fittings, mp.drawers, i, m).length, `${name}: ${mp.boards[i]!.name}`);
  });
  assert.ok(opening > 150, 'the cases open many fronts');
});

test('a door with its hinges taken away does not open, and the engine blocks the piece', () => {
  const mp = make({ ...createInitialDesign(), doors: 'hinged' }), door = mp.boards.findIndex(b => b.name === 'Door');
  assert.ok(door >= 0 && mp.motions[door]?.kind === 'swing');
  const bare = without(mp, f => f.kind === 'hinge' && f.boards[0] === door);
  assert.equal(bare.motions[door], null, 'it stays shut');
  assert.ok(verifyPiece(PLATFORM_STUDIO, bare).some(d => d.kind === 'mechanism' && d.board === door && /swings open but hangs on no hinges/.test(d.what)));
  // The engine turns it into a blocking finding: the piece is not issued.
  const model = buildModel(PLATFORM_STUDIO, alone({ ...createInitialDesign(), doors: 'hinged' }));
  const findings = buildabilityPack.evaluate({ ...model, pieces: model.pieces.map(p => ({ ...p, make: bare })) }, PLATFORM_STUDIO);
  assert.ok(findings.some(f => f.severity === 'blocking' && /hangs on no hinges/.test(f.title)));
});

test('screws are not a mechanism: a door screwed on but meant to swing still does not open', () => {
  const mp = make({ ...createInitialDesign(), doors: 'hinged' }), door = mp.boards.findIndex(b => b.name === 'Door');
  const screwed = without(mp, f => f.kind === 'hinge' && f.boards[0] === door);
  const shut = { ...screwed, fittings: [...screwed.fittings, ...[0, 1].map(k => ({ kind: 'screw', at: [0, k, 0], axis: 2, boards: [door], purpose: 'front-fixing' }) as Fitting)] };
  assert.equal(workingMotions(shut.boards, shut.opens, shut.fittings, shut.drawers).motions[door], null);
  assert.ok(verifyPiece(PLATFORM_STUDIO, shut).some(d => d.kind === 'mechanism' && d.board === door));
});

test('a hinge screwed to no upright holds nothing', () => {
  const mp = make({ ...createInitialDesign(), doors: 'hinged' }), door = mp.boards.findIndex(b => b.name === 'Door');
  const loose = { ...mp, fittings: mp.fittings.map(f => f.kind === 'hinge' && f.boards[0] === door ? { ...f, boards: [door] } : f) };
  assert.equal(workingMotions(loose.boards, loose.opens, loose.fittings, loose.drawers).motions[door], null);
});

test('a flap, a drawer and an appliance door each stop opening without their own mechanism', () => {
  const flap = make(createKitchenDesign(PLATFORM_STUDIO, 'upper', 'lift')), f = flap.boards.findIndex(b => b.name === 'Flap front');
  assert.equal(without(flap, x => x.kind === 'liftFitting').motions[f], null);
  const drawers = make(createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers')), d = drawers.drawers[0]!, front = d.applied ?? d.front;
  const noRunners = without(drawers, x => !!x.runner?.moving.some(s => d.sides.includes(s)));
  assert.equal(noRunners.motions[front], null);
  for (const k of [d.front, ...d.sides, d.back, d.bottom]) assert.equal(noRunners.motions[k], null, 'its box stays in with it');
  const dish = make(createKitchenDesign(PLATFORM_STUDIO, 'base', 'dishwasher')), door = dish.boards.findIndex(b => b.name === 'Dishwasher front');
  assert.equal(dish.motions[door]?.kind, 'tilt');
  assert.equal(without(dish, x => x.kind === 'applianceKit').motions[door], null);
});

test('a blind corner door hinged against its blind panel hangs on a hinge post set there', () => {
  const mp = make(createKitchenDesign(PLATFORM_STUDIO, 'base', 'corner'));
  const door = mp.boards.findIndex(b => b.name === 'Corner pull-out door'), post = mp.boards.findIndex(b => b.name === 'Hinge post');
  assert.ok(post >= 0, 'a hinge post is cut');
  const p = mp.boards[post]!, d = mp.boards[door]!;
  assert.ok(Math.abs((p.x0 + p.x1) / 2 - d.x1) < 1, 'at the door\'s hinge edge');
  const hinges = mp.fittings.filter(f => f.kind === 'hinge' && f.boards[0] === door);
  assert.ok(hinges.length >= 2 && hinges.every(f => f.boards[1] === post), 'its hinges are screwed to the post, not to the far side');
  assert.equal(mp.motions[door]?.kind, 'swing');
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp).map(x => x.what), [], 'the post is joined and drilled like any upright');
});
