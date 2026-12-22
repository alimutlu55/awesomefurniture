// Filler strips (domain/wardrobe/wall-strips.ts): the narrow boards that close the gap between a piece and the walls
// beside it or the ceiling. Their boards, how they are held, and that a piece with them is built, stands shut and opens.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import { cabinetBoards, type MountedBoard } from '../../src/domain/drawings/cabinet-boards';
import { frontRevealOf } from '../../src/domain/wardrobe/front-values';
import type { EditorDesign, EditorItem } from '../../src/domain/wardrobe/editor-design';
import { sectionWidths } from '../../src/domain/wardrobe/shape/wardrobe-shape';
import type { WallStrips } from '../../src/domain/wardrobe/wall-strips';
import { startingStrip } from '../../src/domain/catalog/starting-values';
import { parameter } from '../../src/domain/construction/parameters';
import { METHODS } from '../../src/domain/construction/methods';
import { methodRefusal, withMethod } from '../../src/domain/construction/piece-methods';
import { buildProductTree } from '../../src/domain/factory/product-tree';
import { compilePartProgram } from '../../src/domain/factory/part-program';
import { compileFactoryJob, exportJobCutListCsv, exportJobDxf } from '../../src/domain/factory/compile-factory-job';
import { cuttingList } from '../../src/domain/drawings/cutting-list';
import { cutOnSite } from '../../src/domain/make/make-parts';
import { buildModel } from '../../src/domain/engine/build-model';
import type { Dimensions, Item, Line } from '../../src/domain/drawings/drawing';
import { validateForManufacture } from '../../src/domain/drawings/manufacturing-validation';
import type { DrawingInput } from '../../src/domain/drawings/room-pieces';
import { technicalDrawings } from '../../src/domain/drawings/technical-drawings';
import { drawPlan } from '../../src/domain/studio/studio-draw';
import { HINGE_ENTRY } from '../../src/domain/hardware/hinges-hardware';
import { assemblyPlan } from '../../src/domain/make/assembly-plan';
import { flatHoles, flatOutline } from '../../src/domain/make/make-assembly';
import { pieceAllPartDxf } from '../../src/domain/make/part-dxf';
import { unheldBattens } from '../../src/domain/make/strip-joints';
import { PIECE_PRESETS } from '../../src/domain/furniture/piece-presets';
import { createProject } from '../../src/domain/project/project';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { createMakeExport, partsListCsv } from '../../src/presentation/make/make-export';
import { alone } from './rule-fixtures';
import { constructionCases } from './construction-cases';
import { make, say } from './buildability-cases';

const S = PLATFORM_STUDIO, r = (n: number) => Math.round(n * 1000) / 1000;
const drawer = (): EditorItem => ({ k: 'drawer', h: 22 });
/** A wardrobe of three bays with doors all over, 210 cm wide: what stands in a 220 cm alcove with a strip each side. */
const wardrobe = (over: Partial<EditorState> = {}): EditorState => ({ ...createEditorState(S), w: 210, h: 230, d: 60, n: 3,
  secs: [[drawer()], [], [], [], [], []], doors: 'hinged', ...over }) as EditorState;
const strips = (d: EditorDesign, part: 'face' | 'batten') => cabinetBoards(S, d).filter(b => b.strip?.part === part);
const both: WallStrips = { left: 5, right: 5 };
const bays = (i: number) => sectionWidths(S, wardrobe())[i]!;
const noteOf = (d: EditorDesign) => strips(d, 'face')[0]!.note;

test('strips · a wardrobe with doors, 5 cm from the wall each side: a strip in the door colour flush with the doors, cut 15 mm over, a batten behind it', () => {
  const d = wardrobe({ wallStrips: both }), boards = cabinetBoards(S, d), doors = boards.filter(b => b.name === 'Door'), faces = strips(d, 'face'), battens = strips(d, 'batten');
  assert.deepEqual(faces.map(b => b.strip!.side), ['left', 'right']);
  for (const b of faces) {
    assert.equal(r(b.cut.width), 6.5, 'the gap of 5 cm and 15 mm to cut away');
    assert.equal(b.strip!.over, 1.5);
    assert.equal(b.stock, 'front');
    assert.deepEqual([r(b.z0), r(b.z1), r(b.y0), r(b.y1)], [r(doors[0]!.z0), r(doors[0]!.z1), 0, 230], 'on the plane of the doors, from the floor to the top');
  }
  const [left, right] = faces as [MountedBoard, MountedBoard];
  assert.deepEqual([r(left.x0), r(right.x1)], [-5, 215], 'out to the walls');
  assert.equal(r(Math.min(...doors.map(b => b.x0)) - left.x1), frontRevealOf(d), 'the gap there is between two doors');
  assert.equal(r(right.x0 - Math.max(...doors.map(b => b.x1))), frontRevealOf(d));
  assert.deepEqual([Object.keys(left.banding!), Object.keys(right.banding!)], [['v1'], ['v0']], 'the edge beside the piece banded, the wall edge raw');
  assert.deepEqual(battens.map(b => [r(b.x0), r(b.x1), r(b.z1 - b.z0), b.stock]), [[-1.8, 0, 6, 'carcass'], [210, 211.8, 6, 'carcass']], 'flat on the sides');
  assert.ok(battens.every(b => r(b.z1) === r(left.z0)), 'behind the strip');
});

test('strips · with a strip to the ceiling the side strips run up to it and it lies between them', () => {
  const d = wardrobe({ wallStrips: { ...both, top: 4 } }), [left, right, top] = strips(d, 'face') as [MountedBoard, MountedBoard, MountedBoard];
  assert.deepEqual([r(left.y1), r(right.y1), r(top.y1)], [234, 234, 234]);
  assert.deepEqual([r(top.x0), r(top.x1), r(top.cut.width), top.edges], [r(left.x1), r(right.x0), 5.5, 'L1']);
  assert.equal(strips(wardrobe({ wallStrips: { top: 4 } }), 'face')[0]!.x0, 0, 'over the piece alone where a side has none');
});

test('strips · without a front of board over the carcass a strip is carcass board, flush with the front edge where nothing stands before it', () => {
  const at = (over: Partial<EditorState>) => strips(wardrobe({ wallStrips: both, ...over }), 'face')[0]!;
  const open = at({ doors: 'none', secs: [[], [], [], [], [], []] }), inset = at({ fronts: { overlay: 'inset' } } as Partial<EditorState>), glass = at({ doors: 'glass' });
  assert.deepEqual([open.stock, r(open.z1), r(open.x1)], ['carcass', 60, 0]);
  assert.deepEqual([inset.stock, r(inset.z1)], ['front', 60]);
  assert.deepEqual([glass.stock, glass.z1 > 60], ['carcass', true], 'beside glass doors it stands on their plane, in the carcass board');
  assert.equal(at({ fronts: { sliding: {} } } as Partial<EditorState>).z1 <= 60, true, 'sliding doors run inside');
});

test('strips · which pieces take which', () => {
  const at = (over: Partial<EditorState>) => strips(wardrobe({ wallStrips: { ...both, top: 5 }, ...over }), 'face').map(b => b.strip!.side);
  assert.deepEqual(at({}), ['left', 'right', 'top']);
  assert.deepEqual(at({ corners: { topLeft: { curve: 'round', size: 20 } } } as unknown as Partial<EditorState>), ['right'], 'none beside or over a rounded corner');
  assert.deepEqual(at({ product: 'kitchen' } as Partial<EditorState>), [], 'a kitchen unit has its installation strips');
  assert.deepEqual(at({ stands: 'wall' } as Partial<EditorState>), []);
  assert.deepEqual(at({ wallStrips: { left: 2.9, right: 15.1 } }), [], 'a gap no strip closes');
});

test('strips · under a sloped top a side strip follows the slope across its own width, and nothing closes the top', () => {
  const [, d] = constructionCases.find(([name]) => name === 'shape-sloped-hinged')!, sloped = { ...d, wallStrips: { left: 6, right: 6, top: 5 } } as EditorDesign, faces = strips(sloped, 'face');
  assert.deepEqual(faces.map(b => b.strip!.side), ['left', 'right']);
  const cut = faces.find(b => b.outline)!, [, , a, b] = cut.outline!, roof = sloped.shape as unknown as { top: { x: number; y: number }[] };
  const tops = roof.top, k = cut.strip!.side === 'left' ? 1 : tops.length - 1, slope = (tops[k]!.y - tops[k - 1]!.y) / (tops[k]!.x - tops[k - 1]!.x);
  assert.equal(r((a!.y - b!.y) / (a!.x - b!.x)), r(slope));
  const flat = flatOutline(cut);
  assert.equal(r(Math.max(...flat.map(p => p.y)) - Math.min(...flat.map(p => p.y))), r(cut.cut.width), 'the part in hand still has what is cut away on site');
  assert.equal(r(Math.max(...flat.map(p => p.x))), r(cut.cut.length));
});

/** What is wrong with a piece with a strip on every side that is not wrong with it without them. */
function brought(design: EditorDesign): string[] {
  const { wallStrips: _, ...plain } = design, before = new Set(say(make(plain as EditorDesign)!));
  return say(make({ ...design, wallStrips: { left: 5, right: 5, top: 4 } })!).filter(x => !before.has(x));
}

test('strips · a piece with them is built, stands shut, opens, and every screw is reached: each method, joint, base, overlay and hinge', () => {
  for (const family of ['carcass', 'joints', 'base', 'back'] as const) for (const m of METHODS.methodsOf(family)) {
    const d = withMethod(wardrobe(), family, m.key);
    if (!methodRefusal(d, family)) assert.deepEqual(brought(d), [], `${family} ${m.key}`);
  }
  for (const doors of ['none', 'hinged', 'glass'] as const) for (const overlay of ['full', 'half', 'inset']) assert.deepEqual(brought(wardrobe({ doors, fronts: { overlay } } as Partial<EditorState>)), [], `${doors} ${overlay}`);
  for (const v of HINGE_ENTRY.variants!) assert.deepEqual(brought(wardrobe({ fronts: { leaves: Object.fromEntries([0, 1, 2].flatMap(i => ['0', '1'].map(l => [`${i}.0.${l}`, { hingeKind: v.key }]))) } } as unknown as Partial<EditorState>)), [], `hinge ${v.key}`);
  assert.deepEqual(brought(wardrobe({ fronts: { sliding: {} } } as Partial<EditorState>)), [], 'sliding doors');
});

test('strips · a storage piece and a shaped top with them are built too; a shelf under the top that leaves no room for a driver is said', () => {
  for (const p of PIECE_PRESETS) {
    assert.deepEqual(brought(createEditorState(S, p.id)), [], p.id);
  }
  const low = { ...wardrobe({ secs: [[], [], [], [], [], []] }), dividers: [0, 1, 2].map(i => ({ i, orientation: 'horizontal' as const, x0: 0, x1: bays(i), y: 213 })) };
  assert.deepEqual(brought(low), ['unheld: Strip batten cannot be screwed on from inside']);
  for (const [name, d] of constructionCases.filter(([name]) => name.startsWith('shape-') && name.endsWith('-hinged'))) assert.deepEqual(brought(d), [], name);
});

test('strips · held: dowels in blind holes behind the face, screws from inside into the batten, and they go on last', () => {
  const mp = make(wardrobe({ wallStrips: { ...both, top: 5 } }))!, at = (part: string) => mp.boards.flatMap((b, i) => b.strip?.part === part ? [i] : []);
  assert.deepEqual(say(mp), []);
  for (const i of at('face')) assert.deepEqual([...new Set(mp.holes.filter(h => h.board === i).map(h => h.kind + (h.depth > 0 ? '' : ' through')))], ['dowel']);
  for (const i of at('batten')) assert.ok(mp.fittings.filter(f => f.purpose === 'strip-fixing' && f.boards.includes(i)).length >= 2);
  const last = mp.steps.at(-1)!;
  assert.equal(last.stage, 'wall-strips');
  assert.deepEqual([...last.boards].sort((a, b) => a - b), [...at('face'), ...at('batten')].sort((a, b) => a - b));
  assert.deepEqual(unheldBattens(mp), []);
  // Take the screws of one away, or stand a shelf before one, and the piece does not pass.
  const loose = { ...mp, fittings: mp.fittings.map(f => f.purpose === 'strip-fixing' && f.boards.includes(at('batten')[0]!) ? { ...f, boards: [f.boards[0]!, f.boards[0]!] } : f) };
  assert.ok(say(loose).includes('unheld: Strip batten cannot be screwed on from inside'));
  const screw = mp.fittings.find(f => f.purpose === 'strip-fixing' && f.axis === 0)!, inside = mp.boards.findIndex(b => b.name === 'Partition');
  const shut = { ...mp, boards: mp.boards.map((b, i) => i === inside ? { ...b, x0: 3, x1: 5, y0: screw.at[1] - 5, y1: screw.at[1] + 5, z0: 0, z1: 60 } : b) };
  assert.ok(say(shut).some(x => x.includes('cannot be reached')), 'a board in the driver\'s way');
});

test('strips · a cable hole in a top with a strip over it: both are made, the grommet pressed in once the strips are on', () => {
  const mp = make(wardrobe({ wallStrips: { ...both, top: 5 }, secs: [[], [], [], [], [], []], cableHoles: [{ bay: 1, in: 'top' }, { bay: 0, in: 'back' }] }))!;
  assert.deepEqual(say(mp), []);
  assert.deepEqual(unheldBattens(mp), []);
  assert.equal(mp.holes.filter(h => h.kind === 'cable').length, 2);
  assert.deepEqual(mp.steps.slice(-2).map(s => s.stage), ['wall-strips', 'cable-grommets']);
});

test('strips · the step in words: the batten\'s dowels from the banded edge, then held to the wall, its line drawn, cut to and screwed on from inside', () => {
  const step = (over: Partial<EditorState>) => assemblyPlan(make(wardrobe(over))!).steps.at(-1)!;
  const said = step({ wallStrips: { ...both, top: 5 } }), glued = said.fixes.filter(f => f.kind === 'dowel'), screwed = said.fixes.filter(f => f.kind === 'screw');
  assert.equal(said.stage, 'wall-strips');
  assert.deepEqual(glued.map(f => f.at!.line), [8, 8, 9].map(mm => ({ from: 'banded edge', mm })), 'whichever way it lies, and with the part to cut away still on');
  assert.equal(screwed.length, 3);
  for (const [i, f] of screwed.entries()) {
    const line = i < 2 ? 'wall' : 'ceiling';
    assert.match(f.note!, new RegExp(`raw edge against the ${line}.* draw the line of the ${line} .*15 mm block.* Cut .* screw it on from inside`));
    assert.match(f.note!, /level with the doors.*doors open/);
  }
  assert.doesNotMatch(step({ wallStrips: both, doors: 'none' }).fixes.map(f => f.note).join(), /doors/);
});

test('strips · the part lying flat, the machine program and the factory job all have the board as it is sawn', () => {
  const mp = make(wardrobe({ wallStrips: { left: 5, top: 5 } }))!, i = mp.boards.findIndex(b => b.strip?.side === 'left' && b.strip.part === 'face'), b = mp.boards[i]!;
  // Its dowels stand 8 mm in from the edge beside the doors, and the wall edge has 15 mm still on: 65 mm less 8.
  const vs = [...new Set(flatHoles(b, mp.holes.filter(h => h.board === i)).map(h => h.v))];
  assert.deepEqual(vs, [65 - 8]);
  const part = mp.parts.find(p => p.ids.includes(i))!, program = compilePartProgram(S, mp, part);
  assert.equal(part.cut.width, 6.5);
  assert.deepEqual([program.cutMm.width, program.finishedMm.width], [64, 65], 'sawn 64 and 65 with the 1 mm tape on its one banded edge');
  const tree = buildProductTree(S, buildModel(S, alone(wardrobe({ wallStrips: both })))), made = tree.allParts.filter(p => p.name === 'Filler strip');
  assert.deepEqual(made.map(p => [p.assemblyKind, p.finishedMm.width, p.cutMm.width, p.scribeAllowanceMm, p.note]), made.map(() => ['installation', 50, 64, 15, '15 mm over, to cut to the wall on site']));
  assert.equal(made.reduce((n, p) => n + p.qty, 0), 2);
});

/** A wardrobe under a slope with a strip at both sides, its wall measured at three heights where `wider` says how far they lean. */
const underSlope = (wider?: number): EditorDesign => {
  const [, d] = constructionCases.find(([name]) => name === 'shape-sloped-hinged')!;
  return { ...d, wallStrips: both, ...(wider === undefined ? {} : { stripsWider: { left: wider, right: wider } }) } as EditorDesign;
};

// The job's cut list sent a strip with a sloped top to the saw as a rectangle: it was not known for the board Make has, which
// is wider by what is cut away on site, and no list said its top is not square.
for (const [wall, wider, over] of [['', undefined, 15], [' on a wall measured at three heights', 1.2, 27]] as const)
  test(`strips · under a slope${wall} the factory job cuts a strip to it as Make does, and every list says so`, () => {
    const design = underSlope(wider), input = alone(design), job = compileFactoryJob(S, input), mp = make(design)!;
    const sloped = mp.parts.filter(p => p.boards[0]!.strip?.part === 'face' && p.boards[0]!.outline), site = `${over} mm over, to cut to the wall on site`, says = `top cut to the slope, see Front; ${site}`;
    assert.ok(sloped.length);
    const lines = exportJobCutListCsv(S, job, () => 'Oak').split('\r\n'), listed = cuttingList(S, buildModel(S, input).placed).flatMap(t => t.rows);
    for (const part of sloped) {
      const row = job.tree.allParts.find(p => p.makePartNumber === part.n)!, program = job.programByCode.get(row.code)!, whole = compilePartProgram(S, mp, part, { partCode: row.code, datum: program.datum });
      assert.deepEqual([program.route, program.outlineCutMm, program.operations], ['cnc', whole.outlineCutMm, whole.operations]);
      assert.equal(new Set(program.outlineCutMm.map(p => p.u)).size > 2, true, 'its top is not square');
      assert.deepEqual([row.finishedMm.width, row.cutMm.width, row.scribeAllowanceMm], [50, program.cutMm.width, over]);
      const line = lines.find(l => l.startsWith(row.code + ','))!;
      assert.match(line, /,cnc,[^,]+\.dxf,/);
      assert.ok(line.includes(says), line);
      assert.ok(exportJobDxf(job).some(d => d.file.toLowerCase().includes(row.code.toLowerCase())), 'and it has a file for the machine');
      assert.equal(cutOnSite(part), site, 'the slope is cut in the workshop, not on site');
      assert.ok(listed.some(r => r[1] === 'Filler strip' && r.at(-1) === says), JSON.stringify(listed.filter(r => r[1] === 'Filler strip')));
    }
  });

test('strips · the factory job bores a straight strip for its batten as Make does, its note as it was', () => {
  const design = wardrobe({ wallStrips: both }), job = compileFactoryJob(S, alone(design)), rows = job.tree.allParts.filter(p => p.name === 'Filler strip');
  assert.ok(rows.length);
  for (const row of rows) {
    const program = job.programByCode.get(row.code)!;
    assert.deepEqual([program.route, program.cutMm.width, row.note], ['saw-drill', row.cutMm.width, '15 mm over, to cut to the wall on site']);
    assert.ok(program.operations.length && program.operations.every(op => op.kind === 'drill' && op.purpose === 'dowel'), JSON.stringify(program.operations));
  }
});

test('strips · every list and drawing of its parts that gives a strip\'s size says what of it is cut away on site; a piece without one has the lists it had', () => {
  const over = '15 mm over, to cut to the wall on site', mp = make(wardrobe({ wallStrips: both }))!, plain = make(wardrobe())!, oak = () => 'Oak';
  const { cutListCsv } = createMakeExport({ studioCtx: S }), part = mp.parts.find(p => p.name === 'Filler strip')!;
  for (const [csv, bare] of [[partsListCsv(mp, oak), partsListCsv(plain, oak)], [cutListCsv(mp, oak, 1), cutListCsv(plain, oak, 1)]] as const) {
    assert.ok(csv.split('\r\n').find(line => line.startsWith(part.n + ','))!.endsWith(`,"${over}"`), csv);
    assert.ok(csv.split('\r\n')[0]!.endsWith(',On site') && !bare.includes('On site'));
  }
  const drawn = pieceAllPartDxf(S, mp, 'w').filter(d => d.entities.some(e => e.kind === 'text' && e.text === over));
  assert.equal(drawn.length, mp.parts.filter(p => p.name === 'Filler strip').length);
});

test('strips · a piece with none is built to the digit as before', () => {
  const plain = wardrobe(), { wallStrips: _, ...bare } = wardrobe({ wallStrips: {} });
  assert.deepEqual(cabinetBoards(S, wardrobe({ wallStrips: {} })), cabinetBoards(S, plain));
  assert.deepEqual(make(wardrobe({ wallStrips: {} }))!.fittings, make(bare as EditorDesign)!.fittings);
});

test('strips · a business sets how wide a new one is, the range it offers and what is cut away; a piece keeps its own', () => {
  const { parameters } = S.stamp, d = wardrobe({ wallStrips: both });
  assert.deepEqual([startingStrip(d, 'left', parameters), startingStrip(d, 'top', parameters)], [5, 5]);
  assert.equal(S.limits.refusal(S, 'wallStripSide', d, 29)?.reason, 'cannot-be-built');
  assert.equal(S.limits.refusal(S, 'wallStripSide', d, 150), undefined);
  const wide = parameter('wallStripOver').assign!(d, 20, S)!;
  assert.equal(r(strips(wide, 'face')[0]!.cut.width), 7);
  assert.equal(noteOf(wide), '20 mm over, to cut to the wall on site');
});

test('strips · saved with the piece and read back; a design saved before has none, and a width no strip has is refused', () => {
  const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: S }), { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: S });
  const text = (state: EditorState) => serializeProject(sceneToProject(createProject('p', 'Room'),
    { wardrobes: [{ id: 1, name: 'Wardrobe 1', x: 0, y: 0, z: 0, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2 } as EditorScene));
  const reopened = (state: EditorState) => projectToScene(deserializeProject(text(state)))!.wardrobes[0]!.state;
  const wallStrips = { left: 5, right: 4.9, top: 10 };
  assert.deepEqual(reopened(wardrobe({ wallStrips })).wallStrips, wallStrips);
  assert.ok(!text(wardrobe()).includes('wallStrips') && !('wallStrips' in reopened(wardrobe())));
  assert.throws(() => deserializeProject(text(wardrobe({ wallStrips: { left: 20 } }))));
});

/** The wardrobe between two walls 220 cm apart, under a ceiling 15 cm over it, its back against the wall behind it. */
const alcove = (wallStrips?: WallStrips): DrawingInput => {
  const x = 115, plan = drawPlan(S, [{ x: -x, z: -5 }, { x, z: -5 }, { x, z: 395 }, { x: -x, z: 395 }], [], { thickness: 10, height: 245 }, () => null);
  return { studio: plan.studio, pieces: [{ id: 1, name: 'Wardrobe 1', x: 0, y: 0, z: 30, angle: 0, design: wardrobe(wallStrips ? { wallStrips } : {}) }] };
};
const sheetOf = (input: DrawingInput, title: string, preset: 'installation' | 'layout' = 'installation') => technicalDrawings(S, input, { preset }).find(s => s.title === title)!;
const dimsOf = (items: readonly Item[], vertical = false) => items.filter((i): i is Dimensions => i.kind === 'dims' && !!i.dir.y === vertical).map(d => [...d.stops]);
/** The closed outlines among `items` as [x0, y0, x1, y1]. */
const outlines = (items: readonly Item[]) => items.filter((i): i is Line => i.kind === 'line' && !!i.closed)
  .map(l => { const xs = l.points.map(q => q.x), ys = l.points.map(q => q.y); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].join(); });

test('strips · the elevation draws each strip where it ends up and dimensions strips and carcass to the space between the walls, as the cutting list has them', () => {
  const input = alcove({ ...both, top: 15 }), items = sheetOf(input, 'Elevation A').views[0]!.items, seen = outlines(items);
  assert.ok(seen.includes('0,0,49,2450') && seen.includes('2151,0,2200,2450'), 'floor to ceiling either side, a door gap clear of the doors');
  assert.ok(seen.includes('49,2300,2151,2450'), 'the top one between them');
  assert.deepEqual(dimsOf(items)[0], [0, 50, 2150, 2200]);
  assert.deepEqual(dimsOf(items, true)[0], [0, 80, 2300, 2450]);
  const listed = sheetOf(input, 'Cutting list').table!.rows.filter(row => row[1] === 'Filler strip').map(row => row.slice(2, 5).join(' '));
  assert.deepEqual(listed, ['1 2450 65', '1 2450 65', '1 2102 165']);
});

test('strips · the plan draws them at the front and dimensions them with the carcass; the shop sheet keeps the fronts\' own sizes and adds the strips outside', () => {
  const input = alcove({ ...both, top: 15 });
  for (const preset of ['installation', 'layout'] as const) {
    const items = sheetOf(input, 'Plan', preset).views[0]!.items, seen = outlines(items);
    assert.ok(seen.includes('-1100,-621,-1051,-603') && seen.includes('1051,-621,1100,-603'), preset);
    assert.ok(dimsOf(items).some(d => d.join() === '0,50,2150,2200'), preset);
  }
  const fronts = (given: DrawingInput) => technicalDrawings(S, given).find(s => s.title.startsWith('W1  '))!.views;
  const [front, inside] = fronts(input), [plain, bare] = fronts(alcove());
  assert.deepEqual(dimsOf(front!.items)[0], dimsOf(plain!.items)[0], 'where the doors are is told from the carcass');
  assert.deepEqual(dimsOf(front!.items)[1], [-50, 0, 2100, 2150]);
  assert.deepEqual(dimsOf(front!.items, true)[1], [0, 2300, 2450]);
  assert.deepEqual(inside!.items, bare!.items);
  // Standing clear of the wall behind it, on a sheet of its own.
  const free = { ...input, pieces: input.pieces.map(p => ({ ...p, z: 150 })) }, own = sheetOf(free, 'Front elevation W1').views[0]!.items;
  assert.deepEqual(dimsOf(own).slice(0, 2), [[-50, 0, 2100, 2150], [-50, 2150]]);
  assert.ok(outlines(own).includes('-50,0,-1,2450') && dimsOf(sheetOf(free, 'Plan').views[0]!.items).some(d => d.join() === '-50,0,2100,2150'));
});

test('strips · a wall seen with the piece coming into its corner shows the piece as it closes to that wall', () => {
  const side = (wallStrips?: WallStrips) => outlines(sheetOf(alcove(wallStrips), 'Elevation D').views[0]!.items);
  assert.ok(!side().some(o => o.endsWith(',2300')) && side(both).includes('3300,0,3900,2300'), side(both).join(' '));
});

test('strips · the drawings can be issued with them: nothing reaches outside the piece but its own strips, no further than their gaps', () => {
  const critical = (input: DrawingInput) => validateForManufacture(S, input).findings.filter(f => f.severity === 'critical').map(f => f.message);
  assert.deepEqual(critical(alcove({ ...both, top: 15 })), critical(alcove()));
});
