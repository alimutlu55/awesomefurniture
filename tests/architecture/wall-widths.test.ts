// A wall measured at three heights (domain/studio/wall-widths.ts): the room is drawn at the narrowest, and the filler strips
// between a piece with its back to it and the side walls at its ends are cut wider by how far the three are apart, wherever a
// strip's size is read. The widths go once the wall has another length (application/projects/widths-follow.ts).
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import type { EditorCabinet } from '../../src/application/projects/editor-scene';
import { WIDTHS_GONE } from '../../src/application/projects/widths-follow';
import { cabinetBoards } from '../../src/domain/drawings/cabinet-boards';
import { technicalDrawings } from '../../src/domain/drawings/technical-drawings';
import { fitDefects } from '../../src/domain/fit/fit-proof';
import { assemblyPlan } from '../../src/domain/make/assembly-plan';
import { createProject } from '../../src/domain/project/project';
import { wallFace, type Studio } from '../../src/domain/studio/studio';
import { drawPlan } from '../../src/domain/studio/studio-draw';
import { moveWall, setWallSize, splitWall } from '../../src/domain/studio/studio-edit';
import { narrowest, wallWidthsOf, widthsApart, type WallWidths } from '../../src/domain/studio/wall-widths';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { partsListCsv } from '../../src/presentation/make/make-export';
import { make, say } from './buildability-cases';
import { editor, r, room, settled, wardrobe } from '../helpers/piece-in-room';

const S = PLATFORM_STUDIO;
type Editor = ReturnType<typeof editor>;
const MEASURED: WallWidths = { top: 240, middle: 239.6, bottom: 239.1 };
const wallAt = (studio: Studio, x: number) => studio.walls.find(w => [w.a, w.b].every(id => Math.abs(studio.corners.find(c => c.id === id)!.x - x) < 1))!;
/** The wall behind the piece: its room face at z 0. */
const backOf = (studio: Studio) => studio.walls.find(w => [w.a, w.b].every(id => Math.abs(studio.corners.find(c => c.id === id)!.z + 5) < .01))!;
const back = (e: Editor) => backOf(e.model.scene.studio!);
const inside = (e: Editor, id = back(e).id) => { const studio = e.model.scene.studio!; return r(wallFace(studio, studio.walls.find(w => w.id === id)!)!.length); };
/** How much wider than its gap each face strip is cut, millimetres. */
const overs = (state: EditorCabinet['state']) => Object.fromEntries(cabinetBoards(S, state).filter(b => b.strip?.part === 'face').map(b => [b.strip!.side, r(b.strip!.over! * 10)]));
/** The alcove of 240 cm with a wardrobe in it, its back wall measured, and fitted between the walls. */
async function fitted(over: Parameters<typeof wardrobe>[0] = {}) {
  const e = editor(wardrobe({ w: 200, ...over }), room(240));
  assert.ok(e.commands.measureWall(back(e).id, MEASURED), e.said.join());
  await settled();
  assert.ok(e.commands.fillSpace(), e.said.join());
  await settled();
  return e;
}

test('three widths · the wall is drawn at the narrowest, by the rule its length has, in one undo step', async () => {
  const e = editor(wardrobe({ w: 200 }), room(240)), { id } = back(e);
  assert.ok(e.commands.measureWall(id, MEASURED), e.said.join());
  await settled();
  assert.deepEqual([inside(e, id), wallWidthsOf(e.model.scene.studio!, back(e))], [239.1, MEASURED]);
  assert.deepEqual([narrowest(MEASURED), widthsApart(MEASURED), e.gone, e.refused], [239.1, .9, [], []]);
  e.sceneHistory.undo();
  assert.deepEqual([inside(e, id), back(e).widths], [240, undefined]);
  e.sceneHistory.redo();
  assert.deepEqual([inside(e, id), back(e).widths], [239.1, MEASURED]);
  // One length again: the wall stays as long as it is drawn.
  assert.ok(e.commands.measureWall(id, null));
  await settled();
  assert.deepEqual([inside(e, id), 'widths' in back(e), e.gone], [239.1, false, []]);
});

test('three widths · refused in plain words, nothing changed: too far apart for one wall, or where the length is refused', async () => {
  const e = editor(wardrobe({ w: 200 }), room(240)), { id } = back(e), was = JSON.stringify(e.model.scene.studio);
  assert.equal(e.commands.measureWall(id, { top: 240, middle: 239, bottom: 229.9 }), false);
  assert.match(e.said.at(-1)!, /too far apart/);
  assert.ok(e.commands.measureWall(id, { top: 240, middle: 239, bottom: 230 }), '10 cm apart');
  e.sceneHistory.undo();
  const full = editor(wardrobe({ w: 240 }), room(240));
  assert.equal(full.commands.measureWall(id, MEASURED), false);
  assert.equal(full.commands.resizeWallLength(id, 239.1), false);
  assert.equal(full.said[0], full.said[1], 'the reason its length has');
  assert.equal(JSON.stringify(e.model.scene.studio), was);
});

test('three widths · they hold in a room at any angle, though corners are kept to a tenth', async () => {
  for (let turn = 0; turn < 180; turn += 7) {
    const a = turn * Math.PI / 180, at = (x: number, z: number) => ({ x: r(x * Math.cos(a) - z * Math.sin(a)), z: r(x * Math.sin(a) + z * Math.cos(a)) });
    // Side walls that lean in and out over the depth too.
    const { studio } = drawPlan(S, [at(-125, 0), at(125, 0), at(150, 400), at(-140, 400)], [], { thickness: 10, height: 240 }, () => null), e = editor(wardrobe({ w: 60, n: 1 }), studio, 0);
    e.piece().x = at(0, 200).x; e.piece().z = at(0, 200).z;
    for (const w of studio.walls) for (const less of [.3, .7, 1.1]) {
      const long = Math.round(inside(e, w.id) * 10) / 10 - less, widths = { top: r(long), middle: r(long + .4), bottom: r(long + .9) };
      assert.ok(e.commands.measureWall(w.id, widths), e.said.join());
      const studioNow = e.model.scene.studio!, now = studioNow.walls.find(x => x.id === w.id)!;
      assert.deepEqual(wallWidthsOf(studioNow, now), widths, `turned ${turn}: ${wallFace(studioNow, now)!.length} for ${long}`);
    }
  }
});

test('three widths · an alcove of 240.0, 239.6 and 239.1: the carcass is made for 239.1 and the strip at each wall is cut 15 and 9 mm wider than its gap', async () => {
  const e = await fitted(), { state } = e.piece();
  assert.deepEqual([e.strips(), e.edges(), state.stripsWider], [{ left: 5, right: 5 }, [-115, 114.1], { left: .9, right: .9 }]);
  assert.equal(r(state.w), 229.1);
  assert.deepEqual(overs(state), { left: 24, right: 24 });
  assert.deepEqual(cabinetBoards(S, state).filter(b => b.strip?.part === 'face').map(b => r(b.cut.width)), [7.4, 7.4]);
  assert.deepEqual([say(make(state)!), fitDefects(S, make(state)!)], [[], []], 'built, and it stands shut, opens and shuts');
});

test('three widths · everything that reads a strip\'s size follows: cutting list, shop sheet, Make\'s parts list and the plan\'s block', async () => {
  const e = await fitted(), { state } = e.piece(), mp = make(state)!;
  const sheets = technicalDrawings(S, { studio: e.model.scene.studio, pieces: [{ id: 1, name: 'Wardrobe 1', x: e.piece().x, y: 0, z: 30, angle: 0, design: state }] }, { preset: 'installation' });
  assert.deepEqual(sheets.find(s => s.title === 'Cutting list')!.table!.rows.filter(row => row[1] === 'Filler strip').map(row => row[4]), ['74']);
  assert.match(sheets.find(s => s.title.startsWith('W1  '))!.legend!.join(), /cut 24 mm wider/);
  assert.match(partsListCsv(mp, () => 'Oak'), /24 mm over, to cut to the wall on site/);
  // The room's sheets give the narrowest, and say what the three are: the plan of every wall measured so, an elevation of its own.
  const said = (title: string) => /drawn at the narrowest: wall A 2400 \/ 2396 \/ 2391$/.test(sheets.find(s => s.title === title)!.legend![0]!);
  assert.deepEqual(['Plan', 'Elevation A', 'Elevation B'].map(said), [true, true, false]);
  const step = assemblyPlan(mp).steps.at(-1)!;
  assert.match(step.fixes.map(f => f.note).join(), /24 mm block/);
  assert.match(step.places.map(p => p.text).join(), /24 mm wider than the gap/);
});

test('three widths · the strip to the ceiling is cut as usual, and the shop sheet says each', async () => {
  const e = await fitted({ wallStrips: { top: 10 } }), { state } = e.piece();
  assert.deepEqual(overs(state), { left: 24, right: 24, top: 15 });
  const sheets = technicalDrawings(S, { studio: e.model.scene.studio, pieces: [{ id: 1, name: 'Wardrobe 1', x: e.piece().x, y: 0, z: 30, angle: 0, design: state }] }, { preset: 'installation' });
  assert.match(sheets.find(s => s.title.startsWith('W1  '))!.legend!.join(), /cut wider by 24 mm left, 24 mm right, 15 mm top/);
});

test('three widths · a wall given another length any other way loses them, said once; the strips are cut as usual again, and undo brings both back', async () => {
  const other: [string, (e: Editor) => boolean][] = [
    ['a side wall moved', e => e.commands.editStudio(s => moveWall(S, s, wallAt(s, 124.1)!.id, -2))],
    ['its length typed', e => e.commands.resizeWallLength(back(e).id, 242)],
    ['a thicker side wall', e => e.commands.editStudio(s => setWallSize(S, s, wallAt(s, 124.1)!.id, { thickness: 12 }))],
    ['split in two', e => e.commands.editStudio(s => splitWall(S, s, backOf(s).id))],
  ];
  for (const [how, edit] of other) {
    const e = await fitted(), was = JSON.stringify(e.model.scene.studio);
    assert.ok(edit(e), how + ': ' + e.said.join());
    await settled();
    assert.ok(e.model.scene.studio!.walls.every(w => !w.widths), how);
    assert.deepEqual([e.gone, e.piece().state.stripsWider], [[WIDTHS_GONE], undefined], how);
    assert.deepEqual(new Set(Object.values(overs(e.piece().state))), new Set([15]), how);
    e.sceneHistory.undo();
    assert.deepEqual([JSON.stringify(e.model.scene.studio), overs(e.piece().state)], [was, { left: 24, right: 24 }], how);
  }
  // A wall across the room, or its paint, is no business of this one.
  const e = await fitted();
  assert.ok(e.commands.editStudio(s => moveWall(S, s, s.walls.find(w => w.id !== backOf(s).id && s.corners.find(c => c.id === w.a)!.z > 0 && s.corners.find(c => c.id === w.b)!.z > 0)!.id, 20)));
  assert.ok(e.commands.editStudio(s => ({ ...s, walls: s.walls.map(w => ({ ...w, color: '#9da995' })) })));
  await settled();
  assert.deepEqual([e.gone, back(e).widths], [[], MEASURED]);
});

test('three widths · only strips at the ends of that wall are cut wider: moved to another wall, or beside a partition that stops short of it, a piece has its usual strips', async () => {
  const e = await fitted({ w: 100, n: 1 });
  e.history.checkpoint(e.model.snapshot());
  // Its back to the wall on the left now, 5 cm from the measured wall at its right.
  Object.assign(e.piece(), { angle: 90, x: -120 + 30, z: 5 + e.piece().state.w / 2 });
  await settled();
  assert.deepEqual([e.refused, e.strips(), e.piece().state.stripsWider, overs(e.piece().state)], [[], { right: 5 }, undefined, { right: 15 }]);
  e.sceneHistory.undo();
  assert.deepEqual(overs(e.piece().state), { left: 24, right: 24 });
  // One strip alone, at the wall: the side out in the room has none.
  const one = editor(wardrobe({ w: 100, n: 1, wallStrips: { left: 5 } }), room(240), -65);
  assert.ok(one.commands.measureWall(back(one).id, { top: 240, middle: 240.6, bottom: 240.4 }), one.said.join());
  await settled();
  assert.deepEqual([one.strips(), one.piece().state.stripsWider], [{ left: 5 }, { left: .6 }]);
  // A partition in the room, standing free of the wall behind.
  const { studio } = drawPlan(S, [{ x: -125, z: -5 }, { x: 125, z: -5 }, { x: 125, z: 395 }, { x: -125, z: 395 }], [{ from: { x: -10, z: 20 }, to: { x: -10, z: 120 } }], { thickness: 10, height: 240 }, () => null);
  const between = editor(wardrobe({ w: 95, n: 1, wallStrips: { left: 5, right: 5 } }), studio, -67.5);
  assert.ok(between.commands.measureWall(back(between).id, { top: 240, middle: 240.6, bottom: 240.4 }), between.said.join());
  await settled();
  assert.deepEqual([between.strips(), between.piece().state.stripsWider], [{ left: 5, right: 5 }, { left: .6 }]);
});

test('three widths · saved with the room and the piece and read back; a room saved before has none and is written as it was', async () => {
  const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: S }), { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: S });
  const saved = (e: Editor) => serializeProject(sceneToProject(createProject('p', 'Room'), e.model.scene)), e = await fitted();
  const again = projectToScene(deserializeProject(saved(e)))!;
  assert.deepEqual([backOf(again.studio!).widths, again.wardrobes[0]!.state.stripsWider], [MEASURED, { left: .9, right: .9 }]);
  const old = saved(editor(wardrobe({ wallStrips: { left: 5, right: 5 } }), room(220)));
  assert.ok(!old.includes('widths') && !old.includes('stripsWider'));
  assert.equal(serializeProject(deserializeProject(old)), old);
});
