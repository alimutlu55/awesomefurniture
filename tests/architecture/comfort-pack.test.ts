import assert from 'node:assert/strict';
import test from 'node:test';
import { PLATFORM_STUDIO as studioCtx } from '../helpers/platform-catalog';
import { asAgent, comfortOf, editing, tap } from '../helpers/comfort';
import { designInput } from '../../src/application/engine/engine-service';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { boardSlot } from '../../src/domain/drawings/manufacturing-rules/board-slot';
import { placedOnce } from '../../src/domain/drawings/room-pieces';
import { modelRevision } from '../../src/domain/drawings/manufacturing-validation';
import { COMFORT_RULES } from '../../src/domain/engine/rules/comfort-pack';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { railHeight } from '../../src/domain/geometry/wardrobe-rules/lowered-fitting';
import { interiorFloorOf } from '../../src/domain/wardrobe/carcass';
import { frontStacks } from '../../src/domain/wardrobe/drawer-stacks';
import { PIECE_PRESETS } from '../../src/domain/furniture/piece-presets';
import { KITCHEN_PRESETS } from '../../src/domain/kitchen/kitchen-design';
import { make } from './buildability-cases';
import { verifyPiece } from '../../src/domain/make/make-verify';

/** Comfort (domain/engine/rules/comfort-pack.ts): what is out of reach or at a height that strains, each with the button
 * that puts it right. Heights over the room's floor, centimetres. */
type Item = { k: string; h: number; y?: number; purpose?: string };
/** A wardrobe `h` high with these fittings in its bays, each at its underside over the room's floor. */
function wardrobe(h: number, bays: readonly (readonly (readonly [string, number, number])[])[]) {
  const room = editing(), piece = room.scenes.addCabinet(false, 'regular', undefined, { w: bays.length * 80 + 10, h })!;
  piece.state.n = bays.length;
  piece.state.wt = piece.state.wt.map((_, i) => i < bays.length ? 80 : 100);
  const floor = interiorFloorOf(studioCtx, piece.state);
  piece.state.secs = piece.state.secs.map((_, i) => (bays[i] ?? []).map(([k, from, to]) => ({ k, h: to - from, y: from - floor, purpose: k === 'drawer' ? 'folded' : 'short' }) as Item)) as never;
  return { ...room, piece, scene: room.held.scene };
}
const tops = (scene: EditorScene, bay = 0) => {
  const { state } = scene.wardrobes[0]!;
  return (createWardrobeGeometry(studioCtx, () => state).computeLayout(bay) as { y1: number }[]).map(q => Math.round(q.y1 * 10) / 10);
};
const only = (scene: EditorScene) => { const findings = comfortOf(scene); assert.equal(findings.length, 1, findings.map(f => f.title).join(' | ')); return findings[0]!; };
const labels = (scene: EditorScene) => only(scene).fixes.map(fix => fix.label);

/** Every button of every finding, taken by a tap and by an agent: the finding is gone, in one undo step, no other comes
 * instead, and the piece builds as well as before. */
function walk(scene: EditorScene, expect: readonly string[]) {
  const findings = comfortOf(scene), ids = findings.map(f => f.id), taken: string[] = [];
  const faults = (now: EditorScene) => now.wardrobes.flatMap(piece => verifyPiece(studioCtx, make(piece.state as never)!)).length;
  for (const finding of findings) {
    assert.equal(finding.severity, 'advice');
    for (const { label, action } of finding.fixes.filter(fix => fix.action.kind !== 'select-piece')) {
      taken.push(label);
      const tapped = tap(scene, action), agent = asAgent(scene, action);
      assert.deepEqual([tapped.done, tapped.said, tapped.undo], [true, [], 1], label);
      assert.deepEqual(agent.problems, [], label);
      for (const [way, now] of [['tap', tapped.scene], ['agent', agent.scene!]] as const) {
        const left = comfortOf(now).map(f => f.id);
        assert.ok(!left.includes(finding.id), `${label} by ${way} leaves ${finding.title}`);
        assert.deepEqual(left.filter(id => !ids.includes(id)), [], `${label} by ${way} brings another`);
        assert.ok(faults(now) <= faults(scene), `${label} by ${way} still builds`);
      }
    }
  }
  assert.deepEqual(taken, expect);
}

test('a drawer too high to see into is lowered into the free room under the garments, and the rail stays', () => {
  const { scene } = wardrobe(250, [[['short', 100, 216], ['drawer', 216, 238]]]);
  const drawer = comfortOf(scene).find(f => /drawer/.test(f.title))!;
  assert.equal(drawer.title, 'W1: the drawer at 238 cm is too high to see into.');
  assert.match(drawer.why, /130 cm/);
  const { scene: now } = tap(scene, drawer.fixes[0]!.action);
  assert.deepEqual(tops(now), [216, 100], 'into the free room under the garments, as high as it goes there');
});

test('a drawer changes places with what is under it where there is no free room', () => {
  const { scene } = wardrobe(250, [[['folded', 10, 55], ['folded', 55, 105], ['folded', 105, 160], ['drawer', 160, 182]]]);
  walk(scene, ['Lower the drawer']);
  const { scene: now } = tap(scene, only(scene).fixes[0]!.action);
  assert.deepEqual(tops(now), [55, 105, 182, 127], 'what was under it is over it now, the rest stays');
});

test('garments are shortened for a drawer only where there is no other place, and never under what they need', () => {
  const under = (hang: number) => wardrobe(250, [[['short', 10, hang], ['folded', hang, 170], ['drawer', 170, 192]]]).scene;
  walk(under(125), ['Lower the drawer']);
  assert.deepEqual(tops(tap(under(125), only(under(125)).fixes[0]!.action).scene), [125, 192, 32], 'under the garments, whose rail stays');
  assert.deepEqual(labels(under(116)), ['Show'], 'they would hang on 84 cm');
});

test('two drawers too high in one section are one finding with one button', () => {
  const { scene } = wardrobe(250, [[['drawer', 170, 192], ['drawer', 192, 214]]]);
  const finding = only(scene);
  assert.equal(finding.title, 'W1: 2 drawers, up to 214 cm, are too high to see into.');
  walk(scene, ['Lower the drawers']);
  const [a, b] = tops(tap(scene, finding.fixes[0]!.action).scene);
  assert.ok(a! <= 130 && b! <= 130, `${a} ${b}`);
});

test('a drawer with no lower place there is said, with nothing to tap but Show', () => {
  const { scene } = wardrobe(250, [[['drawer', 20, 42], ['drawer', 42, 64], ['drawer', 64, 86], ['drawer', 86, 108], ['drawer', 108, 130], ['drawer', 130, 152]]]);
  assert.deepEqual(labels(scene), ['Show']);
});

test('a rail over the reach is lowered with its garments, or changed for one that pulls down', () => {
  const { scene } = wardrobe(250, [[['short', 130, 236]]]);
  assert.equal(only(scene).title, 'W1: the rail at 230 cm is out of reach.');
  assert.deepEqual(labels(scene), ['Lower the rail', 'Pull-down rail', 'Show']);
  walk(scene, ['Lower the rail', 'Pull-down rail']);
  const { scene: now } = tap(scene, only(scene).fixes[0]!.action), { state } = now.wardrobes[0]!;
  assert.deepEqual([railHeight(studioCtx, state, 0, 0), state.secs[0]![0]!.h], [185, 106], 'the rail at the reach, the garments as long as before');
  assert.deepEqual(comfortOf(tap(scene, only(scene).fixes[1]!.action).scene), [], 'a rail that pulls down is never too high');
});

test('a rail comes down clear of the board over it: never a slot nothing goes in, whoever it is lowered for', () => {
  const slots = (scene: EditorScene) => { const input = designInput(scene); return boardSlot(studioCtx, input, placedOnce(studioCtx, input)).map(f => f.message); };
  let lowered = 0;
  for (const tall of [160, 163, 165, 166, 168, 172]) {
    const { held, scenes } = editing();
    scenes.setPersonHeight(tall);
    scenes.addCabinet(false, 'regular', undefined, { preset: 'dressing-hanging' });
    let { scene } = held;
    assert.deepEqual(slots(scene), []);
    // One rail after the other, as a person taps them.
    for (let guard = 0; guard < 4; guard++) {
      const fix = comfortOf(scene).flatMap(f => f.fixes).find(({ label }) => label === 'Lower the rail');
      if (!fix) break;
      ({ scene } = tap(scene, fix.action));
      lowered++;
      assert.deepEqual(slots(scene), [], `for ${tall} cm`);
    }
  }
  assert.ok(lowered >= 4, `${lowered} rails lowered`);
});

test('over another rail it comes down as far as its garments let it, and a couple of centimetres are let be', () => {
  const over = wardrobe(250, [[['short', 10, 100], ['short', 100, 206]]]);
  walk(over.scene, ['Lower the rail', 'Pull-down rail']);
  const { state } = tap(over.scene, only(over.scene).fixes[0]!.action).scene.wardrobes[0]!;
  assert.deepEqual([railHeight(studioCtx, state, 0, 1), state.secs[0]![1]!.h], [185, 91]);
  assert.deepEqual(comfortOf(wardrobe(250, [[['short', 86, 192.9]]]).scene), [], 'a rail at 186.9');
  assert.equal(only(wardrobe(250, [[['short', 87, 193.2]]]).scene).measured!.value, 1872);
});

test('what is put away for the season may hang high, and high shelves are never named', () => {
  const { scene, piece } = wardrobe(250, [[['short', 130, 236]], [['folded', 200, 238]]]);
  piece.state.secs[0]![0]!.purpose = 'seasonal';
  assert.deepEqual(comfortOf(scene), []);
});

test('a cabinet on the wall out of reach is hung where it usually hangs', () => {
  const { held, scenes } = editing(), upper = scenes.addKitchenUnit('upper', { beside: false })!, usual = upper.y;
  assert.deepEqual(comfortOf(held.scene), []);
  upper.y = 190;
  assert.match(only(held.scene).title, /hung at 190 cm, even its lowest shelf is out of reach/);
  walk(held.scene, ['Hang it lower']);
  assert.equal(tap(held.scene, only(held.scene).fixes[0]!.action).scene.wardrobes[0]!.y, usual);
});

test('a kitchen, a desk and a bench at a height that suits few are set to the person\'s', () => {
  const { held, scenes } = editing(), { scene } = held;
  for (const unit of ['base', 'drawers']) scenes.addKitchenUnit(unit as never);
  scenes.addKitchenUnit('upper');
  assert.deepEqual(comfortOf(scene), [], 'the usual kitchen suits people from 155 to 190');
  for (const piece of scene.wardrobes.filter(p => p.y === 0)) scenes.setCabinetSize('h', 70, true, piece);
  assert.match(only(scene).title, /K1: the worktop at 7[34](\.\d)? cm is too low for most people/);
  assert.deepEqual(labels(scene), ['Set it to 97 cm', 'Show']);
  walk(scene, ['Set it to 97 cm']);
  for (const [preset, h, to] of [['desk', 105, 75], ['desk', 60, 75], ['storage-bench', 70, 45]] as const) {
    const room = editing(), piece = room.scenes.addCabinet(false, 'regular', undefined, { preset })!;
    assert.deepEqual(comfortOf(room.held.scene), []);
    room.scenes.setCabinetSize('h', h, true, piece);
    assert.equal(piece.state.h, h);
    walk(room.held.scene, [`Set it to ${to} cm`]);
  }
});

test('with the person\'s height set, each height is held to theirs, and the worktop goes as near as its cabinets do', () => {
  const { held, scenes } = editing(), { scene } = held;
  scenes.addKitchenUnit('base', { beside: false }); scenes.addKitchenUnit('dishwasher');
  scenes.setPersonHeight(150);
  assert.deepEqual(comfortOf(scene), [], 'made for them: as near as the dishwasher goes');
  scenes.setPersonHeight(200);
  const finding = only(scene);
  assert.match(finding.title, /too low for a person 200 cm tall/);
  assert.match(finding.why, /Best at 116 cm.* 104 cm is as near as this one goes/);
  walk(scene, ['Set it to 104 cm']);
});

test('a microwave over the shoulder comes down with the oven under it, the drawers sharing what they give up', () => {
  const tower = (person?: number) => { const room = editing(); room.scenes.addKitchenUnit('oven-tower', { beside: false }); if (person) room.scenes.setPersonHeight(person); return room.held.scene; };
  for (const person of [undefined, 160, 170, 190]) assert.deepEqual(comfortOf(tower(person)), [], `${person}`);
  const scene = tower(150), finding = only(scene), before = tops(scene);
  assert.equal(finding.title, 'K1: the microwave at 127.8 cm is over the shoulder.');
  assert.match(finding.why, /That is up to 123 cm for a person 150 cm tall/);
  walk(scene, ['Lower the microwave']);
  const { scene: now } = tap(scene, finding.fixes[0]!.action), after = tops(now), { state } = now.wardrobes[0]!;
  assert.deepEqual(state.secs[0]!.map(item => item.k), ['drawer', 'drawer', 'oven', 'microwave'], 'in the same order');
  assert.deepEqual([2, 3].map(j => Math.round((before[j]! - after[j]!) * 10) / 10), [4.8, 4.8]);
  const { fronts } = frontStacks(studioCtx, state)[0]!;
  assert.equal(fronts[0], fronts[1], 'the drawers\' fronts stay as high as each other');
});

test('an appliance comes down into the free room under it, with the board it stands on and the board over it', () => {
  const room = editing(), { state } = room.scenes.addKitchenUnit('oven-tower', { beside: false })!, wide = createWardrobeGeometry(studioCtx, () => state).widths()[0]!;
  state.secs[0] = state.secs[0]!.slice(2).map((item, i) => ({ ...item, y: i ? 118 : 58 }));
  state.dividers = [57, 157].map(y => ({ i: 0, orientation: 'horizontal' as const, x0: 0, x1: wide, y }));
  room.scenes.setPersonHeight(150);
  walk(room.held.scene, ['Lower the microwave']);
  assert.deepEqual(tap(room.held.scene, only(room.held.scene).fixes[0]!.action).scene.wardrobes[0]!.state.dividers.map(board => board.y), [52.2, 152.2]);
});

test('a new microwave on the wall hangs under the shoulder of who the home is for; one already there gets a note', () => {
  const hung = (person?: number) => { const room = editing(); if (person) room.scenes.setPersonHeight(person); return { ...room, unit: room.scenes.addKitchenUnit('microwave', { beside: false })! }; };
  assert.deepEqual([undefined, 150, 170].map(person => { const { held, unit } = hung(person); assert.deepEqual(comfortOf(held.scene), []); return unit.y; }), [137.2, 121.2, 137.2]);
  const { held, unit } = hung();
  unit.y = 142;
  assert.equal(only(held.scene).title, 'K1: the microwave at 143.8 cm is over the shoulder.');
  walk(held.scene, ['Hang it lower']);
});

test('a desk one cannot sit at has a knee space opened, or its knee space made wide enough', () => {
  const desk = () => { const room = editing(), piece = room.scenes.addCabinet(false, 'regular', undefined, { preset: 'desk' })!; return { ...room, piece, scene: room.held.scene }; };
  const shut = desk(), open = shut.piece.state.openFloors![0]!;
  delete shut.piece.state.openFloors;
  assert.match(only(shut.scene).title, /no room for the knees/);
  walk(shut.scene, ['Open a knee space']);
  const narrow = desk(), geometry = createWardrobeGeometry(studioCtx, () => narrow.piece.state), widths = [...geometry.widths()] as number[];
  widths[open]! -= 15; widths[open ? 0 : 1]! += 15;
  narrow.piece.state.wt = [...widths, ...narrow.piece.state.wt.slice(widths.length)];
  assert.match(only(narrow.scene).title, /knee space is 45 cm wide, too narrow to sit at/);
  walk(narrow.scene, ['Make it 60 cm wide']);
});

test('who the home is for is read by the check and changes nothing of the drawings\' revision', () => {
  const { held, scenes } = editing();
  scenes.addKitchenUnit('base', { beside: false });
  const before = designInput(held.scene);
  assert.equal('person' in before, false);
  assert.equal(modelRevision({ ...before, person: { height: 190, reach: 200 } }), modelRevision(before));
  scenes.setPersonHeight(190);
  assert.deepEqual(designInput(held.scene).person, { height: 190, reach: 207 });
});

test('nothing the app offers is uncomfortable for the usual person: every storage piece and every kitchen unit at its own size', () => {
  const found = [...PIECE_PRESETS.map(({ id }) => [id, (scenes: ReturnType<typeof editing>['scenes']) => scenes.addCabinet(false, 'regular', undefined, { preset: id })] as const),
    ...KITCHEN_PRESETS.map(({ key }) => [key, (scenes: ReturnType<typeof editing>['scenes']) => scenes.addKitchenUnit(key as never, { beside: false })] as const)].flatMap(([id, add]) => {
    const { held, scenes } = editing();
    add(scenes);
    return comfortOf(held.scene).map(finding => `${id}: ${finding.title}`);
  });
  assert.deepEqual(found, []);
});

test('every rule says what it measures, once', () => {
  assert.deepEqual(COMFORT_RULES.map(rule => rule.key), ['drawer-high', 'rail-high', 'cabinet-high', 'appliance-high', 'worktop-height', 'desk-height', 'seat-height', 'knee-room']);
  for (const rule of COMFORT_RULES) assert.ok(rule.measures.length > 20, rule.key);
});
