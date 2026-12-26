// What stands on a shelf and whether the shelf carries it (engine/physics): a storage preset says what its shelves are for,
// a shelf on show may sag half as far as one behind doors, every storage preset is built strong enough for what it
// keeps at the width it is made, and a shelf over its limit offers thicker shelves before a split bay.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createMakeCommands } from '../../src/build/application/commands/make-commands';
import { applyFix } from '../../src/checks/application/engine-fixes';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createCabinetStates, createEditorState } from '../../src/furniture/application/projects/editor-state';
import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { generateDesignedLayouts } from '../../src/planner/domain/wardrobe-composer';
import { furnitureModule } from '../../src/furniture/domain/furniture';
import { withPresetLayout } from '../../src/furniture/domain/new-storage-piece';
import { sketchCatalog } from '../../src/ideas/domain/sketch/sketch-catalog';
import { piecesContents } from '../../src/furniture/domain/strength/contents';
import { shelfLoads } from '../../src/furniture/domain/strength/shelf-loads';
import { shelfSpanFor } from '../../src/furniture/domain/wardrobe/carcass';
import { sectionWidths } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { PIECE_PRESETS, platformPreset, type PiecePreset } from '../../src/furniture/domain/piece-presets';
import type { Purpose } from '../../src/design/domain/wardrobe/purposes';
import { FURNITURE_SETS } from '../../src/spec/domain/sets/furniture-sets';
import type { SetLeg } from '../../src/spec/domain/sets/furniture-set';
import { checkSpecFor } from '../../src/assistants/app/agent-design';
import { takesPurpose } from '../../src/design/domain/wardrobe/fittings';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { doorsEqual, laidOutEqual } from '../../src/furniture/domain/wardrobe/equal-doors';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { buildModel } from '../../src/build/domain/build-model';
import { evaluate } from '../../src/checks/domain/rules/rule-packs';
import { SAG_LIMIT } from '../../src/furniture/domain/strength/shelf-sag';
import { closedKitchen } from '../helpers/closed-kitchen';
import { underCarcassTop } from '../../src/furniture/domain/wardrobe/top-change';
import { designToSketch } from '../../src/furniture/domain/sketch/sketch-read';
import { sketchToDesign } from '../../src/furniture/domain/sketch/sketch-design';
import { worked } from '../helpers/worked';

const PRESETS: readonly PiecePreset[] = PIECE_PRESETS;
const shelvesOf = (design: EditorDesign) => design.secs.slice(0, design.n).flat().filter(it => it.k === 'shelf');

test('a storage preset with shelves says what they are for, and a new piece\'s shelves are for that', () => {
  for (const preset of PRESETS) {
    const shelves = shelvesOf(createEditorState(PLATFORM_STUDIO, preset.id));
    if (!shelves.length) continue;
    assert.ok(preset.keeps, `${preset.id}: says what its shelves are for`);
    assert.ok(takesPurpose('shelf', preset.keeps), `${preset.id}: a shelf may be for ${preset.keeps}`);
    for (const it of shelves) assert.equal(it.purpose, preset.keeps, preset.id);
  }
  const keeps = Object.fromEntries(PRESETS.map(p => [p.id, p.keeps]));
  for (const id of ['bookcase', 'bookcase-cupboard', 'wall-shelves', 'wall-cupboard', 'toy-storage']) assert.equal(keeps[id], 'books', id);
  for (const id of ['display-cabinet', 'sideboard']) assert.equal(keeps[id], 'dishes', id);
  assert.equal(keeps['drinks-cabinet'], 'drinks');
  // Its drawers stay for what a drawer is usually for: what a sideboard keeps is on its shelves.
  const drawers = createEditorState(PLATFORM_STUDIO, 'sideboard').secs.flat().filter(it => it.k === 'drawer');
  assert.ok(drawers.length && drawers.every(it => it.purpose === 'folded'));
});

test('a bookcase from before its shelves were for books keeps them as they are, redrawn as the same shelves', () => {
  const fresh = createEditorState(PLATFORM_STUDIO, 'bookcase');
  const old = { ...fresh, secs: fresh.secs.map(items => items.map(it => ({ ...it, purpose: 'accessories' as const }))) };
  const read = designToSketch(PLATFORM_STUDIO, old, () => true);
  assert.ok(read.ok);
  assert.deepEqual(sketchToDesign(PLATFORM_STUDIO, read.sketch, () => true, old, []).design.secs, old.secs);
  assert.ok(!JSON.stringify(read.sketch).includes('"fittings"'), 'read as shelves, not as fittings one by one');
});

/** Every shelf check of a piece standing alone, each with its limit as a share of the shelf's span. */
const sags = (design: EditorDesign) => {
  const piece = buildModel(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'P', x: 0, y: 0, z: 0, angle: 0, design }] }).pieces[0]!;
  return piece.loads.filter(l => l.kind === 'shelf-sag').map(l => ({ ...l, board: piece.make.boards[l.board!]!, share: l.limit / ((piece.make.boards[l.board!]!.x1 - piece.make.boards[l.board!]!.x0) * 10) }));
};
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

test('a shelf on show may sag 1/200 of its span, one behind a door 1/100; glass shows it, a mirror hides it', () => {
  assert.deepEqual(SAG_LIMIT, { onShow: 1 / 200, hidden: 1 / 100 });
  const shelves = [{ k: 'shelf', h: 40, purpose: 'accessories' }, { k: 'shelf', h: 40, y: 40, purpose: 'accessories' }];
  const piece = (more: Partial<EditorDesign>) => ({ ...createInitialDesign(), w: 60, h: 120, d: 40, n: 1, wt: [100], secs: [shelves, [], [], [], [], []], ...more }) as EditorDesign;
  const limits = (design: EditorDesign) => { const all = sags(design); assert.ok(all.length, 'its shelf is checked'); return all.map(l => l.share); };
  const decor = (kind: 'glass' | 'mirror') => PLATFORM_STUDIO.offered('materials').map(m => m.item).find(m => m.construction === kind)!.id;
  assert.ok(limits(piece({})).every(share => near(share, 1 / 200)), 'open');
  assert.ok(limits(piece({ doors: 'hinged' })).every(share => near(share, 1 / 100)), 'behind a door');
  assert.ok(limits(piece({ doors: 'glass' })).every(share => near(share, 1 / 200)), 'behind glass doors');
  const leaf = (id: string) => piece({ doors: 'hinged', fronts: { leaves: { '0.0': { decor: id } } } });
  assert.ok(limits(leaf(decor('glass'))).every(share => near(share, 1 / 200)), 'behind a glass leaf');
  assert.ok(limits(leaf(decor('mirror'))).every(share => near(share, 1 / 100)), 'behind a mirror');
  // Sliding doors run over every space: whatever stands behind them is hidden with them shut.
  assert.ok(limits(piece({ w: 180, doors: 'hinged', fronts: { sliding: {} } })).every(share => near(share, 1 / 100)), 'behind sliding doors');
});

test('a shelf between an open space and a closed one is on show; so is a kitchen unit\'s open shelf, not the one an oven stands on', () => {
  // A fixed board with a door under it and nothing over it: seen from above.
  const half = { ...createInitialDesign(), w: 60, h: 120, d: 40, n: 1, wt: [100], doors: 'hinged', fronts: { leaves: { '0.1': { leaves: 0 } } },
    dividers: [{ i: 0, orientation: 'horizontal', x0: 0, x1: 56.4, y: 50 }],
    secs: [[{ k: 'shelf', h: 30, y: 51.8, purpose: 'dishes' }], [], [], [], [], []] } as unknown as EditorDesign;
  assert.ok(sags(half).length && sags(half).every(l => near(l.share, 1 / 200)));
  // A kitchen unit's Open shelf shows its opening as its front: the unit's doors close what is left.
  const shelf = [{ k: 'shelf', h: 35, purpose: 'dishes' }, { k: 'shelf', h: 35, purpose: 'dishes' }];
  const unit = { ...closedKitchen('upper', PLATFORM_STUDIO), dividers: [], secs: [shelf, [], [], [], [], []] } as EditorDesign;
  assert.ok(sags(unit).length && sags(unit).every(l => near(l.share, 1 / 200)));
  // The shelf an oven stands on is behind the oven's own face and the fronts under it.
  const tower = sags(closedKitchen('tall', PLATFORM_STUDIO, 'oven-tower')).filter(l => l.sure !== undefined);
  assert.ok(tower.length && tower.every(l => near(l.share, 1 / 100)));
});

/** The bays of a piece, clear widths in whole millimetres. */
const bays = (design: EditorDesign) => sectionWidths(PLATFORM_STUDIO, design).map(w => Math.round(w * 10));
const shelfBoards = (design: EditorDesign) => cabinetBoards(PLATFORM_STUDIO, design).filter(b => b.name === 'Shelf');
const thicknesses = (design: EditorDesign) => [...new Set(shelfBoards(design).map(b => Math.round(b.cut.thickness * 10)))];
/** The shelves of a piece that bend past their limit or span further than their board may. */
const tooWeak = (design: EditorDesign) => {
  const boards = cabinetBoards(PLATFORM_STUDIO, design);
  return shelfLoads(PLATFORM_STUDIO, design, boards, piecesContents(PLATFORM_STUDIO, design, boards))
    .filter(l => l.sag > l.limit || l.span > shelfSpanFor(boards[l.board]!.cut.thickness)).map(l => `${boards[l.board]!.name} ${Math.round(l.sag / l.limit * 100)}%`);
};
/** Wider than this, plates or books are more than six bays of the thickest shelf carry. */
const WIDEST = 420;

test('every storage preset holds what it keeps, at the size it opens with and at every width it is asked for', () => {
  for (const preset of PRESETS) {
    const own = createEditorState(PLATFORM_STUDIO, preset.id), [least, most] = furnitureModule(own).sizes(PLATFORM_STUDIO, own).w;
    const findings = evaluate(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'P', x: 0, y: 0, z: 0, angle: 0, design: own }] })).findings;
    assert.deepEqual(findings.filter(f => f.id.startsWith('engineering:shelf-sag')).map(f => f.title), [], preset.id);
    for (let w = Math.max(least, 30); w <= Math.min(most, WIDEST); w += 20) {
      const piece = createEditorState(PLATFORM_STUDIO, preset.id, false, { w });
      assert.equal(piece.w, w);
      assert.deepEqual(tooWeak(piece), [], `${preset.id} ${w} cm wide`);
      assert.deepEqual(shelvesOf(piece).filter(it => it.purpose !== preset.keeps), [], `${preset.id} ${w} cm wide`);
    }
  }
});

test('a preset takes what is lighter to look at: a thicker shelf where that holds, else uprights in equal bays', () => {
  const at = (id: string, w: number) => { const piece = createEditorState(PLATFORM_STUDIO, id, false, { w }); return [bays(piece), thicknesses(piece)]; };
  assert.deepEqual(at('bookcase', 40), [[364], [18]], 'narrow enough as it is');
  assert.deepEqual(at('bookcase', 60), [[564], [25]]);
  assert.deepEqual(at('bookcase', 80), [[373, 373], [18]]);
  assert.deepEqual(at('wall-cupboard', 80), [[764], [25]], 'behind doors it may bend further');
  assert.deepEqual(at('sideboard', 180), [[576, 581, 571], [18]], 'its bays hold as they are, their doors equally wide');
  // Every bay a preset is given is as wide as its neighbours, to the millimetre a carpenter cuts; behind doors it is the doors
  // that are, and a bay differs by no more than what an end door covers of the side.
  for (const id of ['bookcase', 'wall-shelves', 'tall-cupboard']) for (let w = 90; w <= 300; w += 7) {
    const piece = createEditorState(PLATFORM_STUDIO, id, false, { w }), widths = bays(piece), equal = doorsEqual(PLATFORM_STUDIO, piece);
    assert.ok(equal !== false && Math.max(...widths) - Math.min(...widths) <= (equal ? 18 : 1), `${id} ${w}: ${widths.join()}`);
    assert.equal(widths.reduce((a, b) => a + b, 0) + (widths.length - 1) * 18, w * 10 - 36);
  }
  // What stood behind a pair has a door in each bay, opening from the outer sides as the pair did.
  const cupboard = createEditorState(PLATFORM_STUDIO, 'bookcase-cupboard');
  assert.equal(cupboard.n, 2);
  assert.deepEqual([cupboard.fronts?.leaves?.['0.0'], cupboard.fronts?.leaves?.['1.0']], [{ leaves: 1, hinge: 'left' }, { leaves: 1, hinge: 'right' }]);
  // A door too wide for one leaf is a pair.
  const doors = (id: string, w: number) => cabinetBoards(PLATFORM_STUDIO, createEditorState(PLATFORM_STUDIO, id, false, { w })).filter(b => b.stock === 'door');
  assert.equal(doors('tall-cupboard', 60).length, 1);
  assert.equal(doors('tall-cupboard', 80).length, 2);
});

test('a business\'s own preset gets the same, by the same rule', () => {
  const bookcase = PRESETS.find(p => p.id === 'bookcase')!;
  const own = (w: number, count: number): PiecePreset => ({ ...bookcase, id: 'b:studio:shelves', name: 'Oak shelves', basedOn: 'bookcase', size: { ...bookcase.size, w }, layout: { fill: 'shelves', count, front: 'open' } });
  const made = (preset: PiecePreset) => withPresetLayout(PLATFORM_STUDIO, { ...createEditorState(PLATFORM_STUDIO, 'bookcase', true), w: preset.size.w }, preset, () => true, []);
  assert.deepEqual(bays(made(own(120, 3))), [573, 573]);
  assert.deepEqual(tooWeak(made(own(120, 3))), []);
  assert.deepEqual(bays(made(own(40, 3))), [364], 'its layout as the business drew it, where that holds');
});

test('a piece kept for something else is built for that: in a ready-made set, and where an assistant says so', () => {
  const kept = (w: number, keeps: Purpose) => createEditorState(PLATFORM_STUDIO, 'bookcase', false, { w, keeps });
  assert.ok(shelvesOf(kept(80, 'accessories')).every(it => it.purpose === 'accessories'));
  assert.deepEqual([bays(kept(80, 'accessories')), thicknesses(kept(80, 'accessories'))], [[764], [25]], 'one bay of thicker shelves holds light things');
  assert.deepEqual(bays(kept(100, 'drinks')), [473, 473]);

  const made = (id: string) => FURNITURE_SETS.find(set => set.id === id)!.legs.flatMap((leg: SetLeg) => [...leg.floor, ...leg.wall ?? []]).flatMap(slot => 'piece' in slot && 'storage' in slot.piece ? [slot.piece.storage] : [])
    .map(({ piece, width, keeps }) => ({ piece, state: createEditorState(PLATFORM_STUDIO, piece, false, { w: width, keeps }) }));
  for (const set of FURNITURE_SETS) for (const { piece, state } of made(set.id)) assert.deepEqual(tooWeak(state), [], `${set.id}: ${piece}`);
  const uses = (id: string, piece: string) => [...new Set(made(id).filter(p => p.piece === piece).flatMap(p => shelvesOf(p.state).map(it => it.purpose)))];
  assert.deepEqual(uses('garage-sports', 'bookcase'), ['accessories'], 'boxes, balls and boots, not books');
  assert.deepEqual(uses('office-desk-sideboard', 'sideboard'), ['books'], 'files, not plates');
  assert.deepEqual(uses('bookcase-wall', 'bookcase'), ['books']);

  const spec = (storage: object) => checkSpecFor(PLATFORM_STUDIO, { specVersion: 1, storage: [storage] });
  const asked = spec({ piece: 'bookcase', keeps: 'accessories' });
  assert.ok(asked.result.ok);
  const refused = spec({ piece: 'chest', keeps: 'books' });
  assert.ok(!refused.result.ok);
  assert.deepEqual(refused.result.problems.map(p => p.path), ['storage[0].keeps'], 'a chest of drawers has no shelves to say it of');
});

test('a storage piece added, reset or drawn in Sketch at a width is laid out across that width, as strong', () => {
  const scene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 } as unknown as EditorScene;
  const commands = createSceneCommands(() => scene, { studioCtx: PLATFORM_STUDIO });
  const added = commands.addCabinet(false, undefined, undefined, { preset: 'bookcase', w: 100, h: 220 })!.state;
  assert.deepEqual([added.w, added.h, bays(added)], [100, 220, [473, 473]]);
  assert.ok(shelfBoards(added).every(b => Math.abs(b.cut.length - 47.3) < .11), 'each shelf as wide as its bay');
  assert.deepEqual(tooWeak(added), []);

  added.w = 60;
  commands.resetCabinet();
  const reset = scene.wardrobes[0]!.state;
  assert.deepEqual([reset.w, bays(reset), thicknesses(reset)], [60, [564], [25]]);
  const narrow = commands.addCabinet(false, undefined, undefined, { preset: 'wall-cupboard' })!.state;
  assert.deepEqual(thicknesses(narrow), [25]);
  narrow.w = 40;
  commands.resetCabinet();
  assert.deepEqual(thicknesses(scene.wardrobes[1]!.state), [18], 'as one added at that width, not the thicker shelf of a wider one');

  for (const preset of PRESETS.filter(p => p.sketched !== false)) {
    const made = createEditorState(PLATFORM_STUDIO, preset.id), template = sketchCatalog(id => platformPreset(id)!.size, [], createCabinetStates({ studioCtx: PLATFORM_STUDIO }).openingLayout).find(t => t.id === preset.id)!;
    // As Sketch's command draws it: the inside by the carcass alone, then the piece's own top on it.
    const plain = underCarcassTop(PLATFORM_STUDIO, made), topped = plain.back(sketchToDesign(PLATFORM_STUDIO, template.sketch, () => true, plain.design, PLATFORM_STUDIO.offered('materials').map(m => m.item)).design);
    assert.ok('design' in topped, preset.id);
    // Sketch leaves an upright where it is drawn; the piece as made stands where its doors come out equally wide.
    const drawn = laidOutEqual(PLATFORM_STUDIO, topped.design, 1.8);
    assert.deepEqual([bays(drawn), drawn.secs, tooWeak(drawn)], [bays(made), made.secs, []], preset.id);
  }
});

test('Auto design gives a bay whose open shelves would bend too far thicker boards, and leaves the plan as it is', () => {
  const design = (doors: 'none' | 'hinged') => ({ ...createEditorState(PLATFORM_STUDIO), doors });
  const apply = (state: ReturnType<typeof design>, plan: unknown) => {
    createDesignCommands(PLATFORM_STUDIO, worked(() => state), {}, { fittings: undefined, items: PLATFORM_STUDIO, limits: PLATFORM_STUDIO.limits }).applyProposal(plan as never);
    return state;
  };
  const plans = (state: ReturnType<typeof design>) => generateDesignedLayouts(PLATFORM_STUDIO, createWardrobeGeometry(PLATFORM_STUDIO, () => state).plannerConfig());
  const thick = (state: EditorDesign) => cabinetBoards(PLATFORM_STUDIO, state).filter(b => b.name === 'Shelf' && b.cut.thickness > 1.81);
  let thickened = 0;
  for (const plan of plans(design('none'))) {
    const open = apply(design('none'), plan), planned = plan.sections.map(s => s.items);
    assert.deepEqual(sags(open).filter(l => l.utilisation > 1), [], plan.title);
    assert.deepEqual(open.secs.slice(0, open.n).map(items => items.map(it => [it.k, it.purpose])), planned.map(items => items.map(it => [it.k, it.purpose])));
    thickened += thick(open).length;
  }
  assert.ok(thickened > 0, 'an open bay 73 cm wide needs them');
  // Behind doors the same plan carries its things in 18 mm.
  for (const plan of plans(design('hinged'))) assert.deepEqual(thick(apply(design('hinged'), plan)), [], plan.title);
});

/** A piece as it was saved before its preset was built for what it keeps: one bay 80 cm wide, its shelves 18 mm. */
const saved = (preset: 'bookcase' | 'bookcase-cupboard', purpose: 'accessories' | 'books'): EditorDesign => {
  const shelf = (y: number, h: number) => ({ k: 'shelf' as const, h, purpose, x: 0, w: 76.4, y });
  const cupboard = preset === 'bookcase-cupboard';
  return { ...createEditorState(PLATFORM_STUDIO, preset), w: 80, h: 200, d: 35, n: 1, wt: [764, 100, 100, 100, 100, 100],
    secs: [cupboard ? [shelf(36.1, 38), shelf(102.6, 28.5), shelf(131.1, 28.5), shelf(159.6, 28.8)] : [29.9, 61.6, 93.3, 125, 156.7].map(y => shelf(y, 31.7)), [], [], [], [], []],
    dividers: cupboard ? [{ i: 0, orientation: 'horizontal', x0: 0, x1: 76.4, y: 75, area: { x0: 0, x1: 76.4, y0: 0, y1: 188.4 } }] : [],
    doors: cupboard ? 'hinged' : 'none', fronts: cupboard ? { leaves: { '0.0': { leaves: 2 }, '0.1': { leaves: 0 } } } : undefined };
};
/** The piece in a room of its own, with Design check's findings about its shelves and a tap on one of their fixes. */
const checked = (state: EditorDesign) => {
  const scene = { wardrobes: [{ id: 7, name: 'P', x: 0, y: 0, z: 0, angle: 0, state, chosen: nothingChosen() }], activeWardrobe: 7, nextWardrobeId: 8 };
  let steps = 0;
  const said: string[] = [], checkpoint = () => { steps++; }, report = (message: string) => { said.push(message); };
  const commands = createDesignCommands(PLATFORM_STUDIO, worked(() => state), { checkpoint, report }, { fittings: undefined, items: PLATFORM_STUDIO, limits: PLATFORM_STUDIO.limits });
  const make = createMakeCommands(PLATFORM_STUDIO, () => scene, { checkpoint, report, limits: PLATFORM_STUDIO.limits, materials: PLATFORM_STUDIO.offered('materials').map(m => m.item), methods: PLATFORM_STUDIO });
  const findings = () => evaluate(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, { pieces: [{ id: 7, name: 'P', x: 0, y: 0, z: 0, angle: 0, design: state }] })).findings.filter(f => f.id.startsWith('engineering:shelf-sag'));
  const tap = (label: string) => applyFix(findings()[0]!.fixes.find(f => f.label === label)!.action, { scene: () => scene, select: () => {}, splitSelectedBay: () => { commands.splitBay(); }, thickerShelves: make.thickerShelves,
    setConstruction: () => assert.fail(), setBayWidths: () => assert.fail(), setSliding: () => assert.fail(), raiseItem: () => assert.fail() });
  return { state, findings, tap, make, said, steps: () => steps };
};

test('a shelf over its limit offers thicker shelves first, then a split bay; each is one undo step and clears the finding', () => {
  const labels = (piece: ReturnType<typeof checked>) => [...new Set(piece.findings().map(f => f.fixes.map(x => x.label).join(', ')))];
  const boards = (state: EditorDesign) => cabinetBoards(PLATFORM_STUDIO, state).filter(b => b.name === 'Shelf');
  assert.deepEqual(labels(checked(saved('bookcase', 'accessories'))), ['Thicker shelves, Split the bay, Show']);

  const thick = checked(saved('bookcase', 'accessories')), before = structuredClone(thick.state);
  assert.ok(thick.tap('Thicker shelves'));
  assert.deepEqual(thick.findings(), []);
  assert.equal(thick.steps(), 1);
  assert.ok(boards(thick.state).length === 5 && boards(thick.state).every(b => Math.abs(b.cut.thickness - 2.5) < 1e-6), 'every shelf of the bay, so they stay alike');
  assert.deepEqual(thick.state.secs[0]!.map(({ thicknessMm: _mm, ...it }) => it), before.secs[0], 'and nothing else of it');
  assert.equal(thick.make.thickerShelves(7, 0), false, 'thick enough now');
  assert.match(thick.said.at(-1)!, /hold what stands on them already/);

  const split = checked(saved('bookcase', 'accessories'));
  assert.ok(split.tap('Split the bay'));
  assert.deepEqual(split.findings(), []);
  assert.equal(split.steps(), 1);
  assert.equal(split.state.n, 2);

  // Books over 80 cm are too much for a 25 mm shelf too: only the split is offered.
  const books = checked(saved('bookcase', 'books'));
  assert.deepEqual(labels(books), ['Split the bay, Show']);
  books.tap('Split the bay');
  assert.deepEqual(books.findings(), []);
});

test('splitting a bay keeps its fixed shelf and its doors on both sides: a pair becomes one door on each half', () => {
  const piece = checked(saved('bookcase-cupboard', 'books'));
  piece.tap('Split the bay');
  assert.deepEqual(piece.findings(), []);
  assert.deepEqual(piece.said, []);
  assert.equal(piece.state.n, 2);
  assert.deepEqual(piece.state.dividers.map(d => [d.i, d.y, d.x0]), [[0, 75, 0], [1, 75, 0]]);
  const doors = cabinetBoards(PLATFORM_STUDIO, piece.state).filter(b => b.stock === 'door');
  assert.equal(doors.length, 2);
  assert.ok(doors.every(b => b.y1 < 90), 'under the fixed shelf, as before');
  assert.deepEqual(piece.state.fronts?.leaves, { '0.0': { leaves: 1, hinge: 'left' }, '1.0': { leaves: 1, hinge: 'right' }, '0.1': { leaves: 0 }, '1.1': { leaves: 0 } });
});
