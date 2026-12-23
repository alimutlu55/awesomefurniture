// A piece on furniture legs: where they stand, that it is built on them at every height, and that it goes back as it was.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startingScene } from '../../src/saving/application/editor-mapper';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import type { EditorCabinet, EditorScene } from '../../src/editing/application/projects/editor-scene';
import { presetChoice, PIECE_PRESETS } from '../../src/furniture/domain/piece-presets';
import { standChoiceOf, offeredLegs, onFurnitureLegs } from '../../src/furniture/domain/stand-choice';
import { standChoices } from '../../src/furniture/domain/stand-choices';
import { FURNITURE_LEG_ENTRY, legForm } from '../../src/catalogue/domain/hardware/furniture-legs-hardware';
import { legHeights } from '../../src/furniture/domain/wardrobe/legs-change';
import { footHalf, helpBetween, legFeet, legPlaces } from '../../src/furniture/domain/make/leg-places';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { plinthOf } from '../../src/furniture/domain/wardrobe/plinth-values';
import { assemblyPlan } from '../../src/build/domain/assembly-plan';
import { ridesOnBoard } from '../../src/documents/presentation/make/make-small-parts-3d';

const S = PLATFORM_STUDIO;
const inputOf = (scene: EditorScene) => ({ studio: scene.studio, pieces: scene.wardrobes.map(p => ({ id: p.id, name: p.name, x: p.x, y: p.y || 0, z: p.z, angle: p.angle, design: p.state })) });
function room(preset?: string, size: { w?: number; h?: number; d?: number } = {}) {
  const scene = startingScene(), said: string[] = [];
  let steps = 0;
  const commands = createSceneCommands(() => scene, { studioCtx: S, report: (m: string) => said.push(m), announce: (m: string) => said.push(m), checkpoint: () => { steps++; } } as never);
  const piece = (preset ? commands.addCabinet(false, 'regular', undefined, presetChoice(S, preset)) : commands.addCabinet(false, 'regular')) as EditorCabinet;
  Object.assign(piece.state, size);
  return { scene, said, commands, piece, steps: () => steps, make: () => makePiece(S, inputOf(scene), piece.id)! };
}

test('legs · help between two legs: under the fewest uprights that leave no stretch over the longest, most evenly; else spread', () => {
  assert.deepEqual(helpBetween(8, 52, [], 80), []);
  assert.deepEqual(helpBetween(8, 112, [], 80), [60]);
  assert.deepEqual(helpBetween(8, 112, [40, 70], 80), [70], 'the upright nearer the middle');
  assert.deepEqual(helpBetween(8, 172, [60, 120], 80), [60, 120]);
  assert.deepEqual(helpBetween(8, 172, [90], 80), [49, 90, 131], 'one upright leaves 82 cm: help between as well');
  assert.deepEqual(helpBetween(8, 232, [], 80), [82.67, 157.33]);
});

for (const w of [60, 120, 180, 240]) test(`legs · a wardrobe ${w} cm wide: a leg by each corner, no stretch between supports over 80 cm, every foot inside`, () => {
  const { commands, piece, said, make } = room(undefined, {});
  assert.ok(commands.setCabinetSize('w', w) !== null);
  assert.ok(commands.setPieceStand('legs'), said.join('; '));
  assert.equal(piece.state.w, w);
  const { boards } = make(), legs = legPlaces(S, piece.state, boards), feet = legs.flatMap(l => legFeet(l.x, l.z, l.leg)), half = footHalf(legs[0]!.leg.form);
  assert.ok(legs.length >= 4 && legs.slice(4).every(l => l.leg.form === legs[0]!.leg.form && l.leg.finish === legs[0]!.leg.finish && l.leg.lean.every(x => x === 0)), 'those between are the same leg, upright');
  for (const [x, z] of feet) assert.ok(x - half > 1 && x + half < w - 1 && z - half > 1 && z + half < piece.state.d - 1, `a foot at ${x}, ${z}`);
  const line = [...new Set(legs.map(l => l.x))].sort((a, b) => a - b);
  assert.ok(line.slice(1).every((x, i) => x - line[i]! <= 80.01), line.join(', '));
  // Each on a base board, its plate wholly under it.
  for (const l of legs) { const b = boards[l.base]!; assert.equal(b.name, 'Base'); assert.ok(l.x - 2 >= b.x0 - .01 && l.x + 2 <= b.x1 + .01, `${l.x} on ${b.x0}–${b.x1}`); }
});

const CASES = ['sideboard', 'chest-of-drawers', 'storage-bench', undefined] as const;
for (const preset of CASES) test(`legs · a ${preset ?? 'wardrobe'} on every leg at every height it is sold in: built with nothing wrong, its outer size kept, and back on its plinth it is as it was`, () => {
  const { commands, piece, said, steps, make } = room(preset), before = structuredClone(piece.state), { w, h, d } = piece.state;
  for (const leg of offeredLegs(S)) for (const heightMm of legHeights(S, piece.state, leg)) {
    // A bench is too low to give up more than its drawers can.
    if (preset === 'storage-bench' && heightMm > 100) { assert.equal(commands.setLegs({ style: leg.key, heightMm }), false); assert.match(said.at(-1)!, /Make it taller first, or choose shorter legs/); continue; }
    const at = `${leg.name} ${heightMm}`, was = steps(), done = commands.setLegs({ style: leg.key, heightMm });
    assert.ok(done, `${at}: ${said.join('; ')}`);
    assert.equal(steps(), was + 1, `${at}: one undo step`);
    assert.deepEqual([piece.state.w, piece.state.h, piece.state.d, plinthOf(piece.state) * 10], [w, h, d, heightMm], at);
    assert.equal(standChoiceOf(piece.state), 'legs');
    const mp = make(), on = mp.fittings.filter(f => f.kind === FURNITURE_LEG_ENTRY.key);
    // A frame is one part; legs stand at the corners and between them where the base is long.
    assert.ok(legForm(leg).tubeMm ? on.length === 1 : on.length >= 4, at);
    assert.ok(!mp.boards.some(b => b.stock === 'plinth'), `${at}: no plinth`);
    assert.deepEqual(verifyPiece(S, mp).map(x => x.kind + ' ' + JSON.stringify(x)), [], at);
    // Screwed on after the back, while it lies down; nothing of the inside goes in before.
    const stages = mp.steps.map(s => s.stage), legs = stages.indexOf('legs');
    assert.ok(legs === Math.max(stages.indexOf('top'), stages.indexOf('back')) + 1, `${at}: ${stages}`);
    const plan = assemblyPlan(mp);
    assert.match(plan.method.text, /legs/);
    assert.equal(plan.steps[legs]!.people, 2, at + ': two people stand it up on its legs');
    for (const f of plan.steps[legs]!.fixes) assert.match(f.how, /drive its screws up into the base/, at);
    // In the film they are screwed to the lying piece and stand up with it.
    assert.ok(mp.fittings.filter(f => f.kind === 'furnitureLeg').every(f => ridesOnBoard(mp, f)), at);
  }
  assert.ok(commands.setPieceStand('plinth'), said.join('; '));
  assert.deepEqual(structuredClone(piece.state), before);
});

test('legs · every storage piece that stands on a plinth takes legs, or says what to do', () => {
  for (const { id } of PIECE_PRESETS) {
    const { commands, piece, said, make } = room(id);
    if (!standChoices(S, piece.state).includes('legs')) continue;
    const before = JSON.stringify(piece.state);
    if (!commands.setPieceStand('legs')) { assert.match(said.at(-1) ?? '', /first/, `${id}: ${said.at(-1)}`); assert.equal(JSON.stringify(piece.state), before, id); continue; }
    assert.deepEqual(verifyPiece(S, make()).map(x => JSON.stringify(x)), [], id);
    assert.ok(onFurnitureLegs(piece.state), id);
  }
});

test('legs · the hardware list names them: the leg, its colour, height and count, and the screws', () => {
  const { commands, piece, scene } = room('sideboard');
  commands.setLegs({ style: 'turned-leg', heightMm: 200, finish: 'walnut' });
  const input = inputOf(scene), rows = hardwareList(S, placePieces(S, input).filter(p => p.id === piece.id)).flatMap(t => t.rows);
  const row = (name: string, size: string) => rows.find(r => r[0] === name && r[1] === size)?.[2];
  assert.equal(row('Turned leg, walnut', '200'), '6', 'one at each corner and two between');
  assert.equal(row('Adjustable leg', '200'), undefined);
  assert.ok(Number(row('Screw', '4 × 16')) >= 24, 'four screws to a leg');
});

test('legs · a filler strip beside a piece on legs ends where the piece does, so the floor is seen past the feet', () => {
  const { commands, piece, make } = room('sideboard');
  piece.state.wallStrips = { left: 5 };
  const strip = () => { const b = make().boards.find(b => b.strip?.part === 'face')!; return [b.y0, b.y1, b.cut.length]; };
  assert.deepEqual(strip(), [0, 75, 75]);
  assert.ok(commands.setLegs({ heightMm: 150 }));
  assert.deepEqual(strip(), [15, 75, 60]);
  assert.deepEqual(verifyPiece(S, make()), []);
});
