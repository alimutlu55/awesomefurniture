// A piece on furniture legs beyond its own making: refused edits, one undo step, saved, drawn again in Sketch, copied, set by an
// agent, and shown the same on every drawing.
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCornerChanges } from '../../src/furniture/application/commands/corner-commands';
import { createLegOffer } from '../../src/furniture/application/commands/leg-offer';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createSketchCommands } from '../../src/ideas/application/commands/sketch-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { type EditorCabinet, type EditorScene, startingScene } from '../../src/editing/application/projects/editor-scene';
import { createMisfit } from '../../src/build/application/projects/misfit';
import { createProject } from '../../src/design/domain/project/project';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { frontSvg } from '../../src/assistants/app/agent-views';
import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import type { Item } from '../../src/basics/domain/drawings/drawing';
import { legsFromAbove, legsFromFront, legsFromSide, outlineFrom } from '../../src/documents/domain/leg-drawing';
import { technicalDrawings } from '../../src/documents/domain/technical-drawings';
import { offersOpenFloor, openFloorProblem } from '../../src/furniture/domain/wardrobe/open-floor-rules';
import { withOpenFloors } from '../../src/furniture/domain/wardrobe/open-floor';
import { standingLegs } from '../../src/checks/domain/physics/leg-feet';
import { presetChoice } from '../../src/furniture/domain/piece-presets';
import { onFurnitureLegs, standChoiceOf } from '../../src/furniture/domain/stand-choice';
import { standChoices } from '../../src/furniture/domain/stand-choices';
import { LEG_FORMS } from '../../src/catalogue/domain/hardware/leg-shapes';
import { makePiece } from '../../src/build/domain/make-parts';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { legsEditOf } from '../../src/furniture/presentation/leg-fields';
import { PLATFORM_OFFER } from './platform-offer';

function room(preset?: string, studioCtx = S) {
  const scene = startingScene() as EditorScene, said: string[] = [];
  let steps = 0;
  scene.wardrobes = [];
  const commands = createSceneCommands(() => scene, { studioCtx, report: m => { said.push(m); }, announce: m => { said.push(m); }, checkpoint: () => { steps++; } });
  const piece = (preset ? commands.addCabinet(false, 'regular', undefined, presetChoice(studioCtx, preset)) : commands.addCabinet(false, 'regular')) as EditorCabinet;
  steps = 0; said.length = 0;
  return { scene, commands, piece, said, steps: () => steps };
}
const points = (items: readonly Item[]) => items.flatMap(i => i.kind === 'line' ? [i.points] : []);

test('legs · each change is one undo step; asked for as it is, nothing changes', () => {
  const { commands, piece, steps } = room('sideboard');
  assert.ok(commands.setPieceStand('legs')); assert.equal(steps(), 1);
  assert.ok(commands.setLegs({ style: 'metal-frame' })); assert.equal(steps(), 2);
  assert.ok(commands.setLegs({ heightMm: 200 })); assert.equal(steps(), 3);
  assert.equal(commands.setLegs({ heightMm: 200 }), false); assert.equal(steps(), 3);
  assert.equal(standChoiceOf(piece.state), 'legs');
});

test('legs · what they cannot carry is refused with what to do, whichever is done first', () => {
  const { commands, said } = room('desk');
  assert.equal(commands.setPieceStand('legs'), false, 'a desk is open to the floor');
  assert.match(said.at(-1)!, /close the section that is open to the floor first/);
  const side = room('sideboard'); side.commands.setPieceStand('legs');
  assert.equal(offersOpenFloor(S, side.piece.state, 0), false);
  assert.match(openFloorProblem(S, side.piece.state, 0)!, /screwed up into the floor board: stand it on a plinth first/);
  const { cornerChange } = createCornerChanges({ studioCtx: S }), rounded = cornerChange(side.piece.state, { bottomLeft: true, r: 20 });
  assert.ok('refusal' in rounded); assert.match(rounded.refusal, /stand the piece on a plinth to round a bottom corner/);
  assert.ok('design' in cornerChange(room().piece.state, { topLeft: true, r: 20 }), 'a top corner is no matter to legs');
  // The gate every edit passes: whatever the way in, a piece set on legs is never left without them.
  const { newMisfit } = createMisfit({ studioCtx: S }), after = structuredClone(side.scene);
  after.wardrobes[0]!.state = withOpenFloors(after.wardrobes[0]!.state, [0]) as never;
  assert.match(newMisfit(side.scene, after)!.what, /floor/);
});

test('legs · a kitchen unit has none, and a studio that offers none shows no such choice; a piece already on them keeps it', () => {
  const kitchen = room(); const unit = kitchen.commands.addKitchenUnit('base')!;
  assert.ok(!standChoices(S, unit.state).includes('legs'));
  const source = { business: 'minimal', profile: JSON.parse(readFileSync('tests/fixtures/businesses/minimal.json', 'utf8')), assets: '/' };
  const minimal = studioContext(catalogFromSource(source as never), source as never), { commands, piece } = room('dressing-hanging', minimal), plain = JSON.stringify(piece.state);
  assert.ok(!standChoices(minimal, piece.state).includes('legs'));
  assert.equal(commands.setPieceStand('legs'), false); assert.equal(commands.setLegs({}), false);
  assert.equal(JSON.stringify(piece.state), plain);
  const own = room('sideboard'); own.commands.setPieceStand('legs');
  assert.ok(standChoices(minimal, own.piece.state).includes('legs'), 'a saved piece shows what it stands on');
});

test('legs · saved with the piece and read back as they were; the default leg and colour are not written', () => {
  const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: S }), { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: S });
  const { commands, piece, scene } = room('sideboard');
  const again = () => projectToScene(deserializeProject(serializeProject(sceneToProject(createProject('legs', 'Legs'), scene))))!.wardrobes[0]!.state;
  commands.setPieceStand('legs');
  assert.deepEqual([piece.state.construction?.methods, piece.state.construction?.hardware, piece.state.construction?.legFinish, piece.state.plinthHeight], [{ base: 'open-legs' }, undefined, undefined, 15]);
  assert.deepEqual(again().construction, piece.state.construction);
  commands.setLegs({ style: 'turned-leg', heightMm: 100, finish: 'walnut' });
  const read = again();
  assert.deepEqual(read.construction, piece.state.construction); assert.equal(read.plinthHeight, 10);
  assert.ok(onFurnitureLegs(read));
  assert.equal(commands.setLegs({ style: 'metal-frame' }), true);
  assert.equal(again().construction?.legFinish, 'walnut', 'kept for the wooden legs it may go back to');
});

test('legs · a piece drawn again in Sketch, and a copy of it, stand on the same legs', () => {
  for (const preset of ['sideboard', 'chest', 'bookcase']) {
    const { commands, piece } = room(preset);
    commands.setLegs({ style: 'square-leg', heightMm: 100, finish: 'black' });
    const saved = JSON.stringify(piece.state.construction), sketch = createSketchCommands({ active: () => piece as never, checkpoint() {}, studioCtx: S }), read = sketch.read();
    assert.ok(read.ok, preset);
    assert.deepEqual(sketch.redraw(read.sketch), [], preset);
    assert.equal(JSON.stringify(piece.state.construction), saved, preset); assert.equal(piece.state.plinthHeight, 10, preset);
    const copy = commands.addCabinet(true) as EditorCabinet;
    assert.equal(JSON.stringify(copy.state.construction), saved); assert.equal(copy.state.plinthHeight, 10);
  }
});

test('legs · the rows offer each leg with its drawing, the heights it is sold in with why one is blocked, and a colour for wood alone', () => {
  const { legOffer } = createLegOffer({ studioCtx: S }), { commands, piece } = room('storage-bench');
  assert.deepEqual(legOffer(piece.state), { styles: [], heights: [], finishes: [] });
  commands.setPieceStand('legs');
  const offer = legOffer(piece.state);
  assert.deepEqual(offer.styles.map(s => s.label), ['Tapered', 'Turned', 'Square', 'Slim metal', 'Metal frame']);
  assert.deepEqual(offer.styles.map(s => s.form), Object.keys(LEG_FORMS));
  assert.deepEqual(offer.heights.map(h => [h.mm, h.chosen, !!h.blocked]), [[100, true, false], [150, false, true], [200, false, true]], 'a low bench cannot give up more');
  assert.match(offer.heights[1]!.blocked!, /Make it taller first/);
  assert.deepEqual(offer.finishes.map(f => [f.key, f.chosen]), [['oak', true], ['walnut', false], ['black', false], ['white', false]]);
  commands.setLegs({ style: 'slim-metal-leg' });
  assert.deepEqual(legOffer(piece.state).finishes, []);
  const press = (name: string, value: string) => legsEditOf({ dataset: { [name]: value } } as unknown as HTMLElement);
  assert.deepEqual(press('legStyle', 'turned-leg'), { style: 'turned-leg' });
  assert.deepEqual(press('legHeight', '200'), { heightMm: 200 });
  assert.deepEqual(press('legFinish', 'walnut'), { finish: 'walnut' });
});

test('legs · an agent sets them as a person does and reads them back; the piece drawn for it stands on them', () => {
  const { parseDesignSpec } = createDesignSpecCodec({ studioCtx: S });
  const build = (piece: string, ...steps: object[]) => buildFromSpec(parseDesignSpec({ specVersion: 1, storage: [{ piece, steps: steps.map(step => ({ do: 'stand', ...step })) }] }), 'p', { offer: PLATFORM_OFFER });
  const done = build('sideboard', { stand: 'legs', legs: 'turned-leg', height: 20, colour: 'walnut' });
  assert.ok(done.ok, JSON.stringify(done));
  const { legs } = done.report.wardrobes[0]!;
  assert.deepEqual(legs, { style: 'turned-leg', height: 20, colour: 'walnut', feet: [[8, 8], [172, 8], [8, 37], [172, 37], [60.3, 18], [120.2, 18]] });
  assert.equal((frontSvg(done.report.wardrobes[0]!).match(/fill="#e9e4da" stroke="#2b2b2b"\/>/g) ?? []).length, 4, 'the two legs seen from the front, and two between');
  const plain = build('sideboard', { stand: 'legs' }, { stand: 'legs', colour: 'black' }, { stand: 'legs', height: 10 });
  assert.ok(plain.ok); assert.deepEqual([plain.report.wardrobes[0]!.legs?.style, plain.report.wardrobes[0]!.legs?.height, plain.report.wardrobes[0]!.legs?.colour], ['tapered-leg', 10, 'black']);
  const back = build('sideboard', { stand: 'legs' }, { stand: 'plinth' });
  assert.ok(back.ok && !('legs' in back.report.wardrobes[0]!));
  const said = (result: ReturnType<typeof build>) => { assert.ok(!result.ok); return result.problems[0]!; };
  assert.match(said(build('sideboard', { stand: 'legs', legs: 'metal-frame', colour: 'oak' })).message, /takes the colour of the piece's handles/);
  assert.match(said(build('sideboard', { stand: 'plinth', height: 10 })).message, /give "stand": "legs" with them/);
  assert.match(said(build('storage-bench', { stand: 'legs', height: 20 })).message, /Make it taller first/);
  assert.match(said(build('desk', { stand: 'legs' })).message, /open to the floor first/);
});

test('legs · every drawing shows them: the front and the side their profile, the plan their feet, the sheet what they are', () => {
  const { commands, piece, scene } = room('sideboard'), at = (x: number, y: number) => ({ x, y }), plinth = piece.state;
  assert.deepEqual([outlineFrom(plinth), legsFromFront(S, plinth, at), legsFromSide(S, plinth, at), legsFromAbove(S, plinth, at)], [0, [], [], []], 'nothing for a piece on its plinth');
  commands.setLegs({ style: 'tapered-leg', heightMm: 150 });
  const d = piece.state, front = points(legsFromFront(S, d, at)), side = points(legsFromSide(S, d, at)), above = points(legsFromAbove(S, d, at));
  // For each leg its plate, the leg and its glide: two at the front, the rear pair behind them, and two between.
  assert.equal(front.length, 4 * 3);
  assert.ok(front.flat().every(p => p.y >= -1e-9 && p.y <= 15 + 1e-9 && p.x > 0 && p.x < d.w));
  assert.ok(side.flat().every(p => p.x > 0 && p.x < d.d));
  assert.equal(above.length, 4 + 2);
  assert.equal(outlineFrom(d), 15);
  const input = { studio: scene.studio, pieces: scene.wardrobes.map(p => ({ id: p.id, name: p.name, x: p.x, y: p.y, z: p.z, angle: p.angle, design: p.state })) };
  const sheets = technicalDrawings(S, input as never, { preset: 'installation' } as never), sheet = sheets.find(s => s.title.startsWith('W1  '))! as unknown as { legend: readonly string[] };
  assert.match(sheet.legend.join(' '), /on 6 legs \(tapered leg\) 150 mm high/);
  commands.setLegs({ style: 'metal-frame' });
  assert.equal(points(legsFromFront(S, piece.state, at)).length, 1 + 2 + 4, 'the frame in one line, its two legs between and four glides');
});

test('legs · the feet a load and a tip-over check stand the piece on are the ones it is made with', () => {
  const { commands, piece } = room('chest');
  const made = () => makePiece(S, { pieces: [{ id: 1, name: '', x: 0, y: 0, z: 0, angle: 0, design: piece.state }] } as never, 1)!;
  const feet = (fittings: Parameters<typeof standingLegs>[0]) => { const legs = standingLegs(fittings); return { feet: legs.reduce((sum, l) => sum + l.feet, 0), front: Math.max(...legs.map(l => l.front)) }; };
  commands.setLegs({ style: 'square-leg' });
  const legs = feet(made().fittings);
  commands.setLegs({ style: 'metal-frame' });
  const frame = feet(made().fittings);
  assert.ok(legs.feet >= 4); assert.equal(frame.feet, 4 + made().fittings.find(f => f.leg)!.leg!.frame!.between.length);
  assert.ok(frame.front > legs.front, 'a frame\'s feet stand further out than legs set in from the edge');
});
