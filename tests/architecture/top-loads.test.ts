/**
 * What stands or sits on a piece's top (domain/engine/physics/top-loads.ts), whether the top, the legs and the wall hangers
 * hold it, the thicker top that does, and the pieces that start with one.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';
import { applyFix } from '../../src/application/engine/engine-fixes';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createTopLoadChoices } from '../../src/application/commands/top-load-commands';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { createEditorState } from '../../src/application/projects/editor-state';
import { fixAsActions } from '../../src/application/spec/fix-actions';
import { createSketchCommands } from '../../src/application/commands/sketch-commands';
import { checkSpecFor, inspectSpecFor } from '../../src/app/agent-design';
import { cabinetBoards } from '../../src/domain/drawings/cabinet-boards';
import { buildModel } from '../../src/domain/engine/build-model';
import { boardSag } from '../../src/domain/engine/physics/shelf-sag';
import { NEAR } from '../../src/domain/engine/physics/structure';
import { topBends, topUse } from '../../src/domain/engine/physics/top-bending';
import { TOP_LOAD_HEIGHT, TOP_LOADS, takesTopLoad, type TopLoadKey, topLoadKg, topLoadsFor } from '../../src/domain/engine/physics/top-loads';
import { thickerTop } from '../../src/domain/engine/physics/thicker-top';
import { evaluate } from '../../src/domain/engine/rules/rule-packs';
import { furnitureModule } from '../../src/domain/furniture/furniture';
import { PIECE_PRESETS, type PiecePreset } from '../../src/domain/furniture/piece-presets';
import type { SetLeg } from '../../src/domain/sets/furniture-set';
import { FURNITURE_SETS } from '../../src/domain/sets/furniture-sets';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { createProject } from '../../src/domain/project/project';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { withTop } from '../../src/domain/wardrobe/top-change';
import { topThicknessMm } from '../../src/domain/wardrobe/top-values';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';

const { topLoadOffer } = createTopLoadChoices({ studioCtx: S });
const near = (a: number, b: number, slack = .02) => assert.ok(Math.abs(a - b) <= slack, `${a} is not ${b}`);
/** An open box 18 mm thick with nothing in it: one clear run of `clear` cm under a top 40 cm deep. */
const box = (clear: number, onTop: TopLoadKey, more: Partial<EditorDesign> = {}) => ({ ...createInitialDesign(), w: clear + 3.6, h: 60, d: 40, n: 1, wt: [100], secs: [[], [], [], [], [], []], doors: 'none', onTop, ...more }) as EditorDesign;
const bends = (design: EditorDesign, y = 0) => topBends(S, design, cabinetBoards(S, design), y);
const topOf = (design: EditorDesign) => cabinetBoards(S, design).find(b => b.name === 'Top')!;

/* By hand, for melamine chipboard 18 mm: E 2500 N/mm², creep 2.25, 650 kg/m³, 11 N/mm² to break; a top 400 mm deep.
 * 4·E·depth·t³ = 4·2500·400·5832 = 2.3328e10. */
test('a television on two feet, by hand: 25 kg each, 25 cm either side of the middle of an 80 cm run', () => {
  const design = box(80, 'television'), [bend] = bends(design);
  near(topOf(design).z1 - topOf(design).z0, 40);
  // Each foot 150 mm from its support: 25·9.81·150·(3·800² − 4·150²) / 2.3328e10 = 2.886 mm, two of them, ×3.25 with creep: 18.76.
  // Its own 3.74 kg: 5·36.73·800³ / (32·2500·400·5832) = 0.504 mm, ×3.25: 1.64.
  near(bend!.sag, 20.40); near(bend!.limit, 4); assert.equal(bend!.kg, 50); assert.equal(bend!.landing, undefined);
});
test('an aquarium 60 cm long, by hand: 75 kg over the middle of an 80 cm run', () => {
  const [bend] = bends(box(80, 'aquarium-60'));
  // The line load's a·(3L² − 4a²) added up from 100 to 700 mm and shared by 600: 3.95e8; 75·9.81·3.95e8 / 2.3328e10 = 12.458 mm, ×3.25: 40.49.
  near(bend!.sag, 42.13); near(bend!.limit, 800 / 300); assert.equal(bend!.kg, 75);
});
test('someone on a seat, by hand: 110 kg in the middle of a 60 cm run, twice that when they sit down', () => {
  const [bend] = bends(box(60, 'people'));
  // 110·9.81·600³ / (4·2500·400·5832) = 9.99 mm, no creep: they get up again. Its own 2.81 kg: 0.159 ×3.25 = 0.52.
  near(bend!.sag, 10.51); near(bend!.limit, 6);
  // 220 kg in the middle: 2158.2·600/4 = 323,730 Nmm on 400·18²/6 = 21,600 mm³ is 14.99 N/mm², and it breaks at 11: at 161.5 kg.
  assert.equal(bend!.landing!.kg, 220); near(bend!.landing!.limit, 161.5, .1);
});

test('one sum: what lies on a board bends it as its parts do, and a load spread short is a line', () => {
  const b = topOf(box(80, 'everyday')), sag = (from: number, to: number, kg: number) => boardSag(S, b, 80, [{ kg, from, to, stays: 0 }], '') - boardSag(S, b, 80, [], '');
  near(sag(0, 80, 40), sag(0, 25, 12.5) + sag(25, 80, 27.5), 1e-9);
  near(sag(40, 40, 10), sag(39.9, 40.1, 10), 1e-3);
  near(sag(10, 20, 10), sag(60, 70, 10), 1e-9);
});

test('two people have room on a seat 120 cm wide, one on less; a television\'s feet stand on a narrow piece too', () => {
  const people = TOP_LOADS.find(l => l.key === 'people')!, tv = TOP_LOADS.find(l => l.key === 'television')!;
  assert.deepEqual(people.over({ w: 130, d: 40 }, { x0: 2, x1: 122 }).map(s => s.from), [32, 92]);
  assert.deepEqual(people.over({ w: 130, d: 40 }, { x0: 2, x1: 121 }).map(s => s.from), [61.5]);
  assert.equal(topLoadKg(S, box(236.4, 'people')), 440, 'four on 240 cm');
  assert.deepEqual(tv.over({ w: 40, d: 40 }, { x0: 2, x1: 38 }).map(s => s.from), [5, 35]);
  // Never counted as standing right over an upright where they need not be: 25 to 40 cm out, wherever the run bends most.
  assert.deepEqual(tv.over({ w: 200, d: 40 }, { x0: 101, x1: 165 }).map(s => s.from), [67, 133]);
});

test('what is offered: things and a television or a tank on a top, people or things on a seat; nothing high up, sloped or in a kitchen', () => {
  const offered = (design: EditorDesign, y = 0) => topLoadsFor(S, design, y).map(l => l.key), at = (preset: string) => createEditorState(S, preset);
  for (const { id } of PIECE_PRESETS) {
    const seat = id === 'storage-bench' || id === 'window-seat', design = at(id);
    if (design.h <= TOP_LOAD_HEIGHT) assert.deepEqual(offered(design), seat ? ['people', 'everyday'] : ['everyday', 'television', 'aquarium-60', 'aquarium-100'], id);
    else assert.deepEqual(offered(design), [], id);
    if (design.h <= TOP_LOAD_HEIGHT) assert.equal(topLoadOffer(design).find(o => o.chosen)!.key, seat ? 'people' : id === 'tv-unit' ? 'television' : 'everyday', id);
  }
  assert.deepEqual(offered(at('sideboard'), 100), [], 'hung with its top at 180 cm');
  assert.equal(takesTopLoad(createEditorState(S)), false, 'a wardrobe is too high');
  assert.deepEqual(offered(createKitchenDesign(S, 'base') as EditorDesign), []);
  assert.deepEqual(offered({ ...at('sideboard'), shape: { template: 'sloped', top: [{ x: 0, y: 60 }, { x: 180, y: 80 }] } } as unknown as EditorDesign), []);
  assert.deepEqual(topLoadOffer(at('chest')).filter(o => o.blocked).map(o => [o.key, o.blocked]), [['aquarium-100', 'It is longer than the top.']]);
});

/** Wider than this, six bays under a seat no thicker than its drawers leave room for do not hold people; and a television's top,
 * which is cut in two there and so no thicker than 25 mm, does not hold a foot of it in the middle of a bay. */
const widestOf = (preset: string) => preset === 'tv-unit' ? 340 : 400;
const checks = (design: EditorDesign, y = 0) => evaluate(S, buildModel(S, { pieces: [{ id: 7, name: 'P', x: 0, y, z: 0, angle: 0, design }] })).findings;
const aboutTop = (design: EditorDesign, y = 0) => checks(design, y).filter(f => f.id.startsWith('engineering:top'));
/** The runs of its top a finding is about, each with how hard it works. */
const weak = (design: EditorDesign, y = 0) => bends(design, y).filter(b => topUse(b) > NEAR).map(b => [b.run, topUse(b)]);
const room = () => {
  const scene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 } as unknown as EditorScene, said: string[] = [], undo: string[] = [];
  const commands = createSceneCommands(() => scene, { studioCtx: S, checkpoint: () => { undo.push(JSON.stringify(scene)); }, report: (m: string) => { said.push(m); }, announce: (m: string) => { said.push(m); } });
  return { scene, said, undo, commands };
};
test('every storage preset starts with a top that holds what it starts with, at its least, its own and its widest size', () => {
  for (const preset of PIECE_PRESETS as readonly PiecePreset[]) {
    const { commands } = room(), added = commands.addCabinet(false, undefined, undefined, { preset: preset.id })!, [least, most] = furnitureModule(added.state).sizes(S, added.state).w;
    assert.deepEqual(aboutTop(added.state, added.y || 0).map(f => f.title), [], preset.id);
    for (const w of [least, 120, 180, 240, 300, Math.min(most, widestOf(preset.id))]) {
      const piece = createEditorState(S, preset.id, false, { w });
      assert.equal(piece.w, w);
      assert.deepEqual(weak(piece, added.y || 0), [], `${preset.id} ${w} cm wide`);
    }
  }
});
test('no ready-made set opens with a finding about a top, a shallower piece of one included', () => {
  for (const set of FURNITURE_SETS) for (const leg of set.legs as readonly SetLeg[]) for (const slot of leg.floor) {
    if (!('piece' in slot) || !('storage' in slot.piece)) continue;
    const { piece: preset, width: w, depth: d } = slot.piece.storage, added = room().commands.addCabinet(false, undefined, undefined, { preset, ...(w ? { w } : {}), ...(d ? { d } : {}) })!;
    assert.deepEqual(weak(added.state, added.y || 0), [], `${set.id}: ${preset}`);
  }
  const shallow = room().commands.addCabinet(false, undefined, undefined, { preset: 'tv-unit', d: 35 })!.state;
  assert.deepEqual([shallow.d, topThicknessMm(S, shallow)], [35, 38], 'as wide as one 40 cm deep, which takes 25 mm');
});
test('a thick top is one a workshop can join: no blocking finding on a piece that starts with one, and none where it is cut in two', () => {
  for (const [id, w] of [['chest', 120], ['tv-unit', 240], ['desk', 240], ['window-seat', 240]] as const) {
    const piece = createEditorState(S, id, false, { w });
    assert.equal(topThicknessMm(S, piece), 38, `${id} ${w}`);
    assert.deepEqual(checks(piece).filter(f => f.severity === 'blocking' || f.severity === 'warning').map(f => f.title), [], `${id} ${w}`);
  }
  // A board too thick for the screw everywhere else is still found.
  const stock = { ...createEditorState(S, 'sideboard'), construction: { joints: 'confirmat', back: 'nailed', panelThicknessMm: 28 } } as EditorDesign;
  assert.ok(checks(stock).some(f => /28 mm thick/.test(f.title)));
  const wide = createEditorState(S, 'desk', false, { w: 300 }), thick = withTop(S, wide, { thicknessMm: 38 });
  assert.ok('refusal' in thick); assert.match(thick.refusal, /cut in two: its halves cannot be joined up thicker than 25 mm\.$/);
  assert.deepEqual([topThicknessMm(S, wide), wide.n, checks(wide).filter(f => f.severity === 'blocking').length], [25, 4, 0], 'an upright more instead');
});
test('a new bench or window seat starts with the thinnest seat that holds people, as high as before, for anyone\'s height', () => {
  for (const [id, h] of [['storage-bench', 45], ['window-seat', 48]] as const) {
    const design = createEditorState(S, id);
    assert.deepEqual([design.h, topThicknessMm(S, design), design.onTop], [h, 25, undefined], id);
    const thin = withTop(S, design, { thicknessMm: null });
    assert.ok('design' in thin && bends(thin.design).some(b => topUse(b) > NEAR), `${id}: 18 mm would not`);
    for (const person of [150, 160, 175, 190]) assert.deepEqual(aboutTop(createEditorState(S, id, false, { person: { height: person } })).map(f => f.title), [], `${id} for ${person} cm`);
  }
  assert.equal(topThicknessMm(S, createEditorState(S, 'sideboard')), 18, 'a sideboard for everyday things keeps its own');
});

/** A piece in a room of its own with the editor's commands, its findings and a tap on one of their fixes. */
const checked = (state: EditorDesign, y = 0) => {
  const { scene, said, undo, commands } = room();
  scene.wardrobes.push({ id: 7, name: 'P', x: 0, y, z: 0, angle: 0, state: state as never }); scene.activeWardrobe = 7;
  const now = () => scene.wardrobes[0]!.state, tap = (label: string) => applyFix(aboutTop(now(), y)[0]!.fixes.find(f => f.label === label)!.action, { scene: () => scene, select: () => {},
    splitSelectedBay: () => assert.fail(), topThickness: (mm: number) => commands.setTop({ thicknessMm: mm }), setConstruction: () => assert.fail(), setBayWidths: () => assert.fail(), setSliding: () => assert.fail(), raiseItem: () => assert.fail() } as never);
  return { scene, said, undo, commands, now, tap };
};
/** A bench as it was saved before its seat was made to hold people: its top one more 18 mm board. */
const savedBench = () => { const thin = withTop(S, createEditorState(S, 'storage-bench'), { thicknessMm: null }); assert.ok('design' in thin); return { ...thin.design, construction: undefined } as EditorDesign; };

test('a saved bench opens as it was, is told its seat is too weak, and one tap gives it one that holds, one undo step', () => {
  const codec = createProjectCodec({ studioCtx: S }), mapper = createEditorMapper({ studioCtx: S }), old = savedBench();
  const text = codec.serializeProject(mapper.sceneToProject(createProject('p', 'Hall'), { wardrobes: [{ id: 1, name: 'Bench', x: 0, y: 0, z: 0, angle: 0, state: old as never }], activeWardrobe: 1, nextWardrobeId: 2 } as never));
  assert.ok(!text.includes('onTop'), 'nothing of it is written where it is what a bench is for');
  const opened = mapper.projectToScene(codec.deserializeProject(text))!.wardrobes[0]!.state;
  assert.deepEqual(cabinetBoards(S, opened).map(b => [b.name, b.x0, b.y0, b.z0, b.x1, b.y1, b.z1]), cabinetBoards(S, old).map(b => [b.name, b.x0, b.y0, b.z0, b.x1, b.y1, b.z1]));

  const bench = checked(opened), [found, ...more] = aboutTop(bench.now());
  assert.deepEqual(more, []);
  assert.equal(found!.title, 'W7 Top must hold 220 kg (people sitting), 130% of its limit'); assert.equal(found!.severity, 'warning');
  assert.deepEqual(found!.fixes.map(f => f.label), ['Thicker top', 'Split the bay', 'Show']);
  const before = JSON.stringify(bench.scene);
  assert.ok(bench.tap('Thicker top'), bench.said.join('; '));
  assert.deepEqual(aboutTop(bench.now()), []);
  assert.deepEqual(checks(bench.now()).filter(f => f.severity === 'blocking'), []);
  assert.deepEqual([bench.now().h, topThicknessMm(S, bench.now())], [45, 25], 'its outer height stays');
  assert.deepEqual(bench.undo, [before], 'one step, which takes it back');
});

test('an aquarium bends a sideboard\'s top; where no thicker one alone holds it an upright comes first, then the top', () => {
  const board = checked({ ...createEditorState(S, 'sideboard'), onTop: 'aquarium-100' }), [found] = aboutTop(board.now());
  assert.match(found!.title, /^W7 Top bends \d+(\.\d)? mm with 226 kg \(aquarium, 100 cm\), \d+% of its limit$/);
  assert.deepEqual(found!.fixes.map(f => f.label), ['Split the bay', 'Show']);
  assert.match(found!.why, /No thicker top holds it here without an upright under it\.$/);
  const small = checked({ ...createEditorState(S, 'sideboard'), onTop: 'aquarium-60' });
  assert.equal(aboutTop(small.now())[0]!.fixes[0]!.label, 'Thicker top');
  assert.ok(small.tap('Thicker top'));
  assert.deepEqual(aboutTop(small.now()), []);
  assert.deepEqual(checks(small.now()).filter(f => f.severity === 'blocking'), [], 'and nothing stops it being built');
  assert.equal(thickerTop(S, small.now()), null, 'its own holds already');
});

test('what the piece hangs from or stands on carries what is on its top too', () => {
  const load = (design: EditorDesign, y: number, kind: string) => buildModel(S, { pieces: [{ id: 7, name: 'P', x: 0, y, z: 0, angle: 0, design }] }).pieces[0]!.loads.find(l => l.kind === kind);
  const hung = checked(createEditorState(S, 'sideboard'));
  assert.ok(hung.commands.setPieceStand('wall'), hung.said.join('; '));
  const { state, y } = hung.scene.wardrobes[0]!, light = load(state, y!, 'hanger-load'), heavy = load({ ...state, onTop: 'aquarium-100' }, y!, 'hanger-load');
  assert.ok(light && heavy, 'its hangers are checked');
  near(heavy.kg - light.kg, 226 - 15 * state.w * state.d / 1e4);
  assert.equal(heavy.sure, light.sure, 'what a top is for is never certain, so it never blocks');
  const found = checks({ ...state, onTop: 'aquarium-100' }, y!).find(f => f.id.startsWith('engineering:hanger-load'));
  assert.ok(found && found.severity === 'warning' && /226|hangs/.test(found.title), found?.title ?? 'a tank on a wall-hung piece is found');
});

test('Size sets it in one step, keeps only what differs, and says why something does not go on', () => {
  const { commands, now, undo, said } = checked(createEditorState(S, 'tv-unit'));
  assert.equal(commands.setOnTop('television'), false, 'it is for one already'); assert.equal(undo.length, 0);
  assert.ok(commands.setOnTop('aquarium-60')); assert.equal(now().onTop, 'aquarium-60'); assert.equal(undo.length, 1);
  assert.ok(commands.setOnTop('television')); assert.ok(!('onTop' in now()), 'what it is for is not saved');
  assert.equal(commands.setOnTop('people'), false); assert.equal(said.at(-1), 'That does not go on this top.');
  const chest = checked(createEditorState(S, 'chest'));
  assert.equal(chest.commands.setOnTop('aquarium-100'), false); assert.equal(chest.said.at(-1), 'It is longer than the top.');
  const high = checked(createEditorState(S, 'sideboard'), 100);
  assert.equal(high.commands.setOnTop('television'), false); assert.equal(high.said.at(-1), 'This top is too high to put things on.');
});

test('it is kept when the piece is saved, copied and drawn again, and goes back with a reset', () => {
  const { scene, commands, now } = checked({ ...createEditorState(S, 'sideboard'), onTop: 'aquarium-60' }), codec = createProjectCodec({ studioCtx: S }), mapper = createEditorMapper({ studioCtx: S });
  const opened = mapper.projectToScene(codec.deserializeProject(codec.serializeProject(mapper.sceneToProject(createProject('p', 'Room'), scene))));
  assert.equal(opened!.wardrobes[0]!.state.onTop, 'aquarium-60');
  assert.equal(commands.addCabinet(true)!.state.onTop, 'aquarium-60'); scene.activeWardrobe = 7;
  const sketch = createSketchCommands({ active: () => scene.wardrobes[0]!, checkpoint() {}, studioCtx: S }), read = sketch.read(); assert.ok(read.ok);
  assert.deepEqual(sketch.redraw(read.sketch), []); assert.equal(now().onTop, 'aquarium-60');
  commands.resetCabinet(); assert.equal(now().onTop, undefined);
});

test('an agent says what is on a top and reads it back; what does not go on is refused with the reason', () => {
  const spec = (piece: string, what?: string) => ({ specVersion: 1, storage: [{ piece, ...(what ? { steps: [{ do: 'on-top', what }] } : {}) }] });
  const reads = (piece: string, what?: string) => { const { result } = checkSpecFor(S, spec(piece, what)); assert.ok(result.ok, JSON.stringify(result)); return result.report.wardrobes[0]!.onTop; };
  assert.deepEqual([reads('storage-bench'), reads('tv-unit'), reads('sideboard'), reads('bookcase')], ['people', 'television', 'everyday', undefined]);
  assert.equal(reads('sideboard', 'aquarium-100'), 'aquarium-100');
  const { result } = checkSpecFor(S, spec('chest', 'aquarium-100'));
  assert.ok(!result.ok); assert.match(result.problems[0]!.path, /steps\[0\]/); assert.match(result.problems[0]!.message, /longer than the top/);
  assert.match(JSON.stringify(inspectSpecFor(S, spec('sideboard', 'aquarium-60'), 'eur', { includePrices: false })), /Top bends [^"]*aquarium, 60 cm[^}]*"fixes":\["Thicker top"/);
  assert.deepEqual(fixAsActions(aboutTop({ ...createEditorState(S, 'sideboard'), onTop: 'aquarium-60' })[0]!.fixes[0]!.action, 3), [{ do: 'top', piece: 3, thickness: '38' }], 'the finding comes with the action that puts it right');
});
