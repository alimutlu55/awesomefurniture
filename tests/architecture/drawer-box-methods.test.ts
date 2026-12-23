import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { startingScene } from '../../src/saving/application/editor-mapper';
import type { EditorState } from '../../src/editing/application/projects/editor-scene';
import { DRAWER_BOX, drawerBoxMakingOf } from '../../src/catalogue/domain/construction/drawer-box-methods';
import { choiceRefusal } from '../../src/furniture/domain/construction/method-choice';
import { METHODS } from '../../src/furniture/domain/construction/methods';
import { pieceMethods, withMethod } from '../../src/furniture/domain/construction/piece-methods';
import { presetChoice } from '../../src/furniture/domain/piece-presets';
import { CAM_ENTRY, DOWEL_ENTRY } from '../../src/catalogue/domain/hardware/hardware-registry';
import { assemblyPlan } from '../../src/build/domain/assembly-plan';
import { onTheBox } from '../../src/build/domain/drawer-film';
import { drawerWallRange } from '../../src/furniture/domain/make/drawer-stock';
import { entryOf } from '../../src/build/domain/make-fixing';
import { boxMaking, stepNotes } from '../../src/build/domain/make-instructions';
import { makePiece } from '../../src/build/domain/make-parts';
import { assemblyTimeline, playhead } from '../../src/build/domain/make-timeline';
import { verifyPiece } from '../../src/build/domain/make-verify';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { stageInstruction } from '../../src/documents/presentation/make/assembly-step-words';
import { createMakePanelTabs } from '../../src/documents/presentation/make/make-panel-tabs';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { alone } from './rule-fixtures';

const room = () => { const scene = startingScene(); return createSceneCommands(() => scene, { studioCtx: PLATFORM_STUDIO, report: () => {} }); };
const chest = () => structuredClone(room().addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, 'chest'))!.state) as EditorState;
const wardrobe = (...items: { k: string; h: number }[]): EditorDesign => ({ ...structuredClone(room().addCabinet(false, 'regular')!.state) as EditorState,
  w: 60, h: 220, n: 1, wt: [1], doors: 'none', secs: [items] as EditorDesign['secs'] });
const kitchen = () => structuredClone(room().addKitchenUnit('drawers')!.state) as EditorState;
const PIECES: readonly (readonly [string, () => EditorDesign])[] = [
  ['a chest of drawers', chest],
  ['a wardrobe\'s drawers', () => wardrobe({ k: 'drawer', h: 22 }, { k: 'drawer', h: 22 }, { k: 'long', h: 150 })],
  ['a kitchen\'s drawers', kitchen],
];
const dowelled = (design: EditorDesign) => withMethod(design, DRAWER_BOX.key, 'dowelled');
const made = (design: EditorDesign) => makePiece(PLATFORM_STUDIO, alone(design), 1)!;
const mm = (cm: number) => Math.round(cm * 1000) / 100;

test('a drawer box is built knock-down unless another way is chosen: with cams and the same boards, holes and words as before', () => {
  assert.equal(pieceMethods(chest())[DRAWER_BOX.key], 'knock-down');
  const mp = made(chest()), chosen = made(withMethod(chest(), DRAWER_BOX.key, 'knock-down'));
  assert.deepEqual(chosen.holes, mp.holes);
  assert.deepEqual(chosen.fittings, mp.fittings);
  assert.ok(mp.fittings.some(f => f.kind === 'cam' && f.purpose === 'box-sides'));
});

for (const [name, design] of PIECES) test(`glued dowels · ${name}: wooden dowels at the front and at the back, no cams or bolts, and it can be built`, () => {
  const mp = made(dowelled(design())), T = mm(mp.boards[mp.drawers[0]!.sides[0]]!.cut.thickness);
  assert.ok(mp.drawers.length > 0);
  const box = mp.fittings.filter(f => f.purpose === 'box-front' || f.purpose === 'box-sides' || f.purpose === 'box-back');
  assert.deepEqual([...new Set(box.map(f => `${f.kind} ${f.size}`))], ['dowel 8 × 35'], `in a wall ${T} mm thick`);
  for (const d of mp.drawers) for (const side of d.sides) {
    const joins = (other: number) => mp.fittings.map((f, i) => ({ f, i })).filter(({ f }) => f.kind === 'dowel' && f.boards.includes(side) && f.boards.includes(other));
    const front = joins(d.front), back = joins(d.back);
    assert.ok(front.length >= 1);
    assert.equal(front.length, back.length, 'the back is dowelled as the front is');
    for (const { i } of [...front, ...back]) {
      const holes = mp.holes.filter(h => h.of === i);
      assert.equal(holes.length, 2);
      const end = holes.find(h => h.board === side)!, face = holes.find(h => h.board !== side)!;
      assert.deepEqual([end.d, end.depth, face.d, face.depth], [8, 25, 8, 12]);
      // Glued into the side's end first, before the board it goes into comes on.
      assert.equal(entryOf(mp, i)!.board, side);
    }
  }
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp).map(d => d.what), []);
});

test('thinner walls take the thinner dowel: which, the dowels say themselves, and the holes leave board behind them', () => {
  const thin = DOWEL_ENTRY.variants!.find(v => v.key === 'short')!, usual = DOWEL_ENTRY.variants!.find(v => v.key === 'standard')!;
  assert.equal(thin.boxCorner!.wallMm.max + 1, usual.boxCorner!.wallMm.min);
  for (const wall of [12, 14, 15, 16, 18, 25]) {
    const design = { ...chest(), construction: { ...chest().construction, drawerThicknessMm: wall } } as EditorDesign, mp = made(dowelled(design));
    const own = mp.fittings.filter(f => f.purpose === 'box-sides' || f.purpose === 'box-back'), expected = wall < 15 ? thin : usual;
    assert.ok(own.length > 0 && own.every(f => f.kind === 'dowel' && f.size === expected.sizeLabel), `${wall} mm`);
    // The app's own runner does not carry the thin ones (its hook needs a thicker back); the box itself can be built.
    const defects = verifyPiece(PLATFORM_STUDIO, mp).map(d => d.what).filter(what => wall >= 16 || !what.includes('hole in the edge of Box back'));
    assert.deepEqual(defects, [], `${wall} mm`);
  }
});

test('what a way of building takes is its hardware\'s own range, and a wall outside it is refused with the thickness said', () => {
  assert.deepEqual(drawerBoxMakingOf('knock-down').wallMm, { min: CAM_ENTRY.rules.boardThicknessMm.min, max: CAM_ENTRY.rules.boardThicknessMm.max });
  assert.equal(drawerBoxMakingOf('dowelled').wallMm.min, 12);
  const thin = dowelled({ ...chest(), construction: { ...chest().construction, drawerThicknessMm: 15 } } as EditorDesign);
  assert.equal(choiceRefusal(PLATFORM_STUDIO, thin, DRAWER_BOX.key, 'knock-down'), 'The drawer sides are 15 mm thick. For cam fittings they must be 16 to 25 mm.');
  assert.equal(choiceRefusal(PLATFORM_STUDIO, chest(), DRAWER_BOX.key, 'dowelled'), undefined);
  // The walls a person can choose from are those both the runner and the way it is built take.
  assert.equal(drawerWallRange(PLATFORM_STUDIO, chest()).min, 16);
});

test('the plan glues the box up in the order it is done: dowels in, sides on, back on, clamped square', () => {
  const plan = assemblyPlan(made(dowelled(chest()))), step = (stage: string) => plan.steps.find(s => s.stage === stage)!;
  assert.ok(plan.tools.some(t => /Wood glue for the dowels/.test(t)), plan.tools.join('; '));
  assert.ok(plan.tools.some(t => /clamps?, to hold each drawer/.test(t)), plan.tools.join('; '));
  assert.ok(step('drawer-back').checks.some(c => /clamp/i.test(c.text) && c.value! > 0), 'its diagonals are given to measure');
  const text = plan.steps.filter(s => /^drawer-(boxes|sides|back)$/.test(s.stage)).flatMap(s => [s.summary, ...s.places.map(p => p.text)]).join(' ');
  assert.match(text, /[Gg]lue/);
  assert.doesNotMatch(text, /cam|bolt|hammer|hook/i);
  // A knock-down box needs no glue and no clamp.
  const plain = assemblyPlan(made(chest()));
  assert.ok(!plain.tools.some(t => /glue|clamp/i.test(t)), plain.tools.join('; '));
});

test('the film and the notes beside it follow the way the box is built', () => {
  for (const key of ['knock-down', 'dowelled']) {
    const mp = made(withMethod(chest(), DRAWER_BOX.key, key)), k = mp.steps.findIndex(s => s.stage === 'drawer-back'), d = mp.drawers[0]!, tl = assemblyTimeline(mp);
    const start = tl.steps[k]!.place[0], half = start + (tl.steps[k]!.place[1] - start) * tl.boardWindow[d.back]! * .3;
    const pose = onTheBox(mp, tl, playhead(tl, half), d, d.back);
    assert.equal(pose.angle !== 0, key === 'knock-down', 'only a back hooked over the bottom swings');
    // What holds the back: hammered through it once it is on, or glued in before it.
    const item = mp.fittings.findIndex(f => f.purpose === 'box-back');
    assert.equal(tl.steps[k]!.fixes.find(x => x.items.includes(item))!.before, key === 'dowelled');
    assert.equal(stageInstruction('drawer-back', mp), boxMaking(mp).steps['drawer-back'].bench);
    assert.deepEqual(stepNotes(mp, k).avoid, boxMaking(mp).steps['drawer-back'].avoid);
  }
});

test('Make switches between them only on a piece with drawers', () => {
  const tabs = createMakePanelTabs({ studioCtx: PLATFORM_STUDIO }), html = (design: EditorDesign) => tabs.hardwareTab(made(design));
  assert.match(html(chest()), /data-family="drawer-box" data-method="dowelled"/);
  assert.doesNotMatch(html(wardrobe({ k: 'long', h: 200 })), /data-family="drawer-box"/);
  assert.equal(METHODS.methodsOf(DRAWER_BOX.key).length, 2);
});
