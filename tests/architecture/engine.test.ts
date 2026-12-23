import { decorOf } from '../../src/furniture/domain/boards/board-decor';
import type { DrawingInput } from '../../src/furniture/domain/placed-piece';
import { pieceBoards } from '../../src/furniture/domain/boards/piece-boards';
import { planBaySplit } from '../../src/furniture/domain/geometry/wardrobe-rules/bay-split';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { createFromTemplate } from '../../src/furniture/domain/wardrobe/shape/shape-templates';
import { maxHeight } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { generateDesignedLayouts } from '../../src/planner/domain/wardrobe-composer';
import { createInitialDesign, createPresetDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { decorCatalog } from '../../src/catalogue/domain/materials/decor-catalog';
import { hardware } from '../../src/catalogue/domain/hardware/hardware-registry';
import { RAIL_ENTRY } from '../../src/catalogue/domain/hardware/rails-supports-hardware';
import { CABINET_HANGER_ENTRY } from '../../src/catalogue/domain/hardware/legs-brackets-hardware';
import { KITCHEN_PRESETS, createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import type { KitchenUnitKey } from '../../src/design/domain/kitchen/kitchen-units';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { validateForManufacture } from '../../src/checks/domain/drawings/manufacturing-validation';
import { pieceCutLayout } from '../../src/build/domain/make-cut-layout';
import { buildModel } from '../../src/checks/domain/build-model';
import { derivingOnce, derivedOf } from '../../src/kit/domain/drawings/derive-once';
import { passport } from '../../src/checks/domain/passport';
import { FEET_INSET, SAG_LIMIT, STAYS, shelfSag } from '../../src/furniture/domain/strength/shelf-sag';
import { CLIMB_KG, drawerSelfKg, weightOf } from '../../src/checks/domain/physics/structure';
import { type StorageLoad, lyingLoad, storedMass, stackShare, STACK_MOST } from '../../src/design/domain/wardrobe/storage-load';
import { substrateOf, boardKgM2, SUBSTRATES, MIRROR_GLASS } from '../../src/catalogue/domain/materials/substrate';
import { evaluate, RULE_PACKS } from '../../src/checks/domain/rules/rule-packs';
import { BUILDER_PROFILES } from '../../src/checks/domain/catalog/builder-profiles';
import { quote, QUOTE_GROUPS } from '../../src/checks/domain/catalog/quote';
import { boardEurM2, perEuro } from '../../src/catalogue/domain/engine/catalog/price-list';
import { cuttingList } from '../../src/build/domain/drawings/cutting-list';
import { inspect } from '../../src/checks/domain/inspect';
import { assemblyGate } from '../../src/checks/domain/assembly-gate';
import { engineBlockers } from '../../src/checks/domain/release-blockers';
import { PURPOSES } from '../../src/design/domain/wardrobe/purposes';
import { FITTINGS, applianceKg, hasTrait } from '../../src/design/domain/wardrobe/fittings';
import { POSSESSIONS } from '../../src/design/domain/wardrobe/possessions';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { worked } from '../helpers/worked';
const platform = studioContext(platformCatalog());

/** A planned wardrobe as Auto design leaves it (as the golden tests make it), regular or shaped. */
function planned(template?: 'sloped' | 'stepped'): EditorDesign {
  const state = createEditorState(platform);
  if (template) {
    const start = createFromTemplate(template, { studioCtx: PLATFORM_STUDIO, w: state.w, h: state.h, maxN: 6 });
    Object.assign(state, { shape: start.shape, n: start.n, wt: start.wt, h: maxHeight(start.shape) });
  }
  const best = generateDesignedLayouts(PLATFORM_STUDIO, createWardrobeGeometry(PLATFORM_STUDIO, () => state).plannerConfig())[0];
  if (best) createDesignCommands(PLATFORM_STUDIO, worked(() => state), {}, { fittings: undefined, items: platform, limits: platform.limits }).applyProposal(best as never);
  return state as unknown as EditorDesign;
}
const one = (design: EditorDesign): DrawingInput => ({ pieces: [{ id: 4, name: 'W', x: 0, y: 0, z: 0, angle: 0, design }] });
const kitchens = KITCHEN_PRESETS.map(p => createKitchenDesign(PLATFORM_STUDIO, p.unit as KitchenUnitKey, p.key));
const wardrobes = { regular: planned(), sloped: planned('sloped'), stepped: planned('stepped'), initial: createInitialDesign() };
const wide = (secs: EditorDesign['secs'], w = 124, h = 220): EditorDesign => ({ ...createInitialDesign(), w, h, d: 60, n: 1, wt: [1], secs });

test('engine · the build model is made of exactly the boards the drawings and the cutting list use', () => {
  for (const design of [...Object.values(wardrobes), ...kitchens]) {
    const input = one(design), model = buildModel(PLATFORM_STUDIO, input), placed = placePieces(PLATFORM_STUDIO, input);
    for (const built of model.pieces) {
      const cut = pieceBoards(PLATFORM_STUDIO, placed.find(p => p.id === built.piece.id)!, placed);
      assert.deepEqual(built.make.boards.slice(0, cut.length), cut, 'the model starts with the cutting list\'s boards, in order');
    }
  }
});

test('engine · a builder profile lowers every piece to its joints and back; the outside of the piece stays', () => {
  const input = one(wardrobes.regular);
  for (const profile of BUILDER_PROFILES) {
    const model = buildModel(PLATFORM_STUDIO, input, { construction: profile.construction });
    assert.deepEqual(model.pieces[0]!.make.construction, profile.construction);
    // The outside of the piece is the same; inside, a grooved back sits further in, so shelves and partitions follow it.
    const outside = (m: typeof model) => m.pieces[0]!.make.boards.filter(b => b.name === 'Side' || b.name === 'Top').map(b => b.cut);
    assert.deepEqual(outside(model), outside(buildModel(PLATFORM_STUDIO, input)));
    assert.notEqual(model.revision, buildModel(PLATFORM_STUDIO, input).revision);
  }
});

test('engine · what is kept stands on the board under it, and its weight follows its purpose in the registry', () => {
  const model = buildModel(PLATFORM_STUDIO, one(wide([[{ k: 'shelf', h: 35, purpose: 'folded' }, { k: 'shelf', h: 35, purpose: 'linen' }]], 80)));
  const piece = model.pieces[0]!, linen = piece.contents.find(c => c.purpose === 'linen')!;
  assert.equal(linen.carried.kind, 'boards');
  const share = linen.carried.kind === 'boards' ? linen.carried.shares[0]! : null, board = piece.make.boards[share!.board]!;
  assert.equal(board.name, 'Shelf');
  assert.ok(Math.abs(board.y1 - linen.box.y0) < 2.5, 'its board is the one under it');
  const load = PURPOSES.find(p => p.key === 'linen')!.load;
  assert.ok('kgPerM2' in load);
  // The room over it ends at the board over it: a stack a little higher than the one the figure was weighed at.
  const area = (board.x1 - board.x0) * (board.z1 - board.z0) / 1e4;
  const over = Math.min(...piece.make.boards.filter(b => (b.name === 'Shelf' || b.name === 'Top') && b.y0 >= board.y1).map(b => b.y0));
  assert.ok(Math.abs(share!.kg - storedMass(load, area, 0, over - board.y1)) < 1e-9);
  assert.ok(over - board.y1 > 30 && share!.kg > load.kgPerM2 * area, 'a space higher than the stack it was weighed at holds more');
});

test('engine · what is stacked fills the height it is given; what stands in one layer does not', () => {
  const folded: StorageLoad = POSSESSIONS.find(p => p.key === 'folded')!.load, shoes: StorageLoad = POSSESSIONS.find(p => p.key === 'shoes')!.load;
  assert.ok('kgPerM2' in folded && folded.stackCm !== undefined && 'kgPerM2' in shoes && shoes.stackCm === undefined);
  assert.equal(stackShare(folded, folded.stackCm), 1);
  assert.equal(stackShare(folded, folded.stackCm / 2), .5);
  assert.equal(stackShare(folded, 500), STACK_MOST);
  assert.equal(stackShare(shoes, 5), 1);
  assert.equal(storedMass(shoes, 1, 0, 5), storedMass(shoes, 1, 0, 60));
  // A shallow drawer holds less than a deep one, and each drawer weighs what its own boards weigh.
  const model = buildModel(PLATFORM_STUDIO, one(wide([[{ k: 'drawer', h: 15, purpose: 'folded' }, { k: 'drawer', h: 30, purpose: 'folded' }]], 80)));
  const piece = model.pieces[0]!, [low, high] = piece.contents;
  assert.ok(low!.carried.kind === 'drawer' && high!.carried.kind === 'drawer' && low!.carried.drawer !== undefined && high!.carried.drawer !== undefined);
  assert.ok(low!.kg < high!.kg * .75, `a 15 cm drawer (${low!.kg.toFixed(1)} kg) holds well under a 30 cm one (${high!.kg.toFixed(1)} kg)`);
  const self = (c: typeof low) => drawerSelfKg(PLATFORM_STUDIO, piece.make, c!.carried.kind === 'drawer' ? c!.carried.drawer : undefined);
  const d = piece.make.drawers[low!.carried.kind === 'drawer' ? low!.carried.drawer! : 0]!, boards = piece.make.boards;
  const cut = [d.front, ...d.sides, d.back, d.bottom].reduce((s, k) => s + weightOf(PLATFORM_STUDIO, boards[k]!, 'unknown-decor'), 0);
  assert.ok(Math.abs(self(low) - cut) < .5 && self(high) > self(low), 'the box and its front, as cut');
  const runners = piece.loads.filter(l => l.kind === 'runner-load');
  assert.equal(runners.length, 2);
  assert.ok(Math.abs(runners[0]!.measured - (low!.kg + self(low))) < 1e-9);
});

test('engine · every purpose and possession says how heavy it is', () => {
  for (const p of [...PURPOSES, ...POSSESSIONS]) {
    const value = 'kgPerM2' in p.load ? p.load.kgPerM2 : p.load.kgPerMetre;
    assert.ok(Number.isFinite(value) && value >= 0, p.key);
  }
});

test('engine · what hangs by the metre lies folded off a rail: trousers on a shelf or in a drawer are a stack, on a rack they hang', () => {
  const pants = POSSESSIONS.find(p => p.key === 'pants')!.load;
  assert.ok('kgPerMetre' in pants && pants.folded);
  assert.equal(lyingLoad(pants), pants.folded);
  const folded = POSSESSIONS.find(p => p.key === 'folded')!.load;
  assert.equal(lyingLoad(folded), folded, 'a load by the square metre lies as it is');
  // Every purpose a fitting keeps on a surface says what it weighs there (asked of the registry, not listed).
  for (const f of FITTINGS) {
    if (hasTrait(f.key, 'hanging') || hasTrait(f.key, 'pullout') && !hasTrait(f.key, 'drawerBox')) continue;
    for (const key of f.purposes) assert.ok('kgPerM2' in lyingLoad(PURPOSES.find(p => p.key === key)!.load), `${f.key} keeps ${key} on a surface`);
  }
  const piece = buildModel(PLATFORM_STUDIO, one(wide([[{ k: 'shelf', h: 30, purpose: 'pants' }, { k: 'drawer', h: 25, purpose: 'pants' }, { k: 'pants', h: 75 }]], 84))).pieces[0]!;
  const [shelf, drawer, rack] = piece.contents;
  // On the shelf: the folded figure over the board it lies on, by the room over it.
  const share = shelf!.carried.kind === 'boards' ? shelf!.carried.shares[0]! : null, board = piece.make.boards[share!.board]!;
  const area = (board.x1 - board.x0) * (board.z1 - board.z0) / 1e4;
  assert.ok(share!.kg > 0 && share!.kg <= pants.folded.kgPerM2 * area * STACK_MOST + 1e-9);
  const over = Math.min(...piece.make.boards.filter(q => (q.name === 'Shelf' || q.name === 'Top') && q.y0 >= board.y1).map(q => q.y0));
  assert.ok(Math.abs(share!.kg - storedMass(pants.folded, area, 0, over - board.y1)) < 1e-9, `${share!.kg} kg on the shelf`);
  assert.ok(Math.abs(share!.kg - pants.kgPerMetre * (board.x1 - board.x0) / 100) > .5, 'not the rack\'s figure by the metre of shelf');
  // In the drawer: what its box holds, folded.
  const d = piece.make.drawers[drawer!.carried.kind === 'drawer' ? drawer!.carried.drawer! : 0]!, boards = piece.make.boards;
  const inside = (Math.max(boards[d.sides[0]]!.x0, boards[d.sides[1]]!.x0) - Math.min(boards[d.sides[0]]!.x1, boards[d.sides[1]]!.x1)) * (Math.max(boards[d.sides[0]]!.z1, boards[d.sides[1]]!.z1) - boards[d.back]!.z1) / 1e4;
  const clear = boards[d.sides[0]]!.y1 - boards[d.bottom]!.y1;
  assert.ok(Math.abs(drawer!.kg - storedMass(pants.folded, inside, 0, clear)) < 1e-9, `${drawer!.kg} kg in the drawer`);
  // On the trouser pull-out they hang: by the metre of its width.
  assert.equal(rack!.carried.kind, 'pullout');
  assert.ok(Math.abs(rack!.kg - pants.kgPerMetre * (rack!.box.x1 - rack!.box.x0) / 100) < 1e-9, `${rack!.kg} kg on the rack`);
});

test('engine · shelf sag is a beam on two supports: it grows with the fourth power of the span and falls with the cube of the thickness', () => {
  const b = (t: number) => ({ name: 'Shelf', stock: 'carcass' as const, x0: 0, x1: 80, y0: 0, y1: t, z0: 0, z1: 50, cut: { length: 80, width: 50, thickness: t }, edges: 'L1' });
  const sag = (span: number, t = 1.8, kg = 0) => shelfSag(PLATFORM_STUDIO, b(t), span, kg, 'unknown-decor');
  assert.ok(Math.abs(sag(80) / sag(40) - 16) < 1e-9);
  // Under its own weight alone the load grows with the thickness, so sag falls with its square; what is kept on it adds sag
  // that falls with the cube.
  assert.ok(Math.abs(sag(80, 1.8) / sag(80, 3.6) - 4) < 1e-9);
  assert.ok(Math.abs((sag(80, 1.8, 10) - sag(80, 1.8)) / (sag(80, 3.6, 10) - sag(80, 3.6)) - 8) < 1e-9);
  assert.equal(substrateOf(PLATFORM_STUDIO, 'unknown-decor', 1.8).key, 'chipboard');
  assert.equal(substrateOf(PLATFORM_STUDIO, 'unknown-decor', .3).key, 'hdf');
  // An 80 cm, 18 mm chipboard shelf under folded clothes stays inside the limit; at 120 cm it does not.
  const folded = (span: number) => sag(span, 1.8, 30 * span / 100 * .5) / (span * 10 * SAG_LIMIT.hidden);
  assert.ok(folded(80) < 1 && folded(120) > 1);
  // Creep: the board's own weight stays for good and grows by (1 + kDef); what is kept grows by (1 + STAYS · kDef).
  const chip = SUBSTRATES.chipboard, L = 800, t = 18, first = (pressure: number) => 5 * pressure * L ** 4 / (32 * chip.bendingModulusMpa * t ** 3);
  const own = first(chip.densityKgM3 * 9.81 * t / 1e9), kept = first(12 * 9.81 / (L * 500));
  assert.ok(Math.abs(sag(80, 1.8, 12) - (own * (1 + chip.kDef) + kept * (1 + STAYS * chip.kDef))) < 1e-9);
  assert.ok(SUBSTRATES.plywood.kDef < chip.kDef && SUBSTRATES.glass.kDef === 0);
});

test('engine · a mirror door is a mirror on a board, not a slab of glass', () => {
  const mirror = decorCatalog.find(d => d.construction === 'mirror')!, glass = decorCatalog.find(d => d.construction === 'glass')!;
  assert.equal(substrateOf(PLATFORM_STUDIO, mirror.id, .4).key, 'glass', 'a pane in a frame is glass');
  const on = substrateOf(PLATFORM_STUDIO, mirror.id, 1.8);
  assert.equal(on.key, 'mirror');
  const expected = (MIRROR_GLASS * SUBSTRATES.glass.densityKgM3 + (1.8 - MIRROR_GLASS) * SUBSTRATES.chipboard.densityKgM3) / 100;
  assert.ok(Math.abs(boardKgM2(PLATFORM_STUDIO, mirror.id, 1.8) - expected) < 1e-9);
  assert.ok(boardKgM2(PLATFORM_STUDIO, mirror.id, 1.8) < 20 && boardKgM2(PLATFORM_STUDIO, mirror.id, 1.8) > boardKgM2(PLATFORM_STUDIO, 'unknown-decor', 1.8), 'between a board and a slab of glass');
  assert.equal(substrateOf(PLATFORM_STUDIO, glass.id, 1.8).key, 'glass', 'thick glass stays glass');
});

test('engine · rule packs: the manufacturing check is shown whole, with severities mapped and a fix for the bay', () => {
  const input = one(wide([[{ k: 'shelf', h: 35, purpose: 'linen' }, { k: 'short', h: 106 }]]));
  const model = buildModel(PLATFORM_STUDIO, input), e = evaluate(PLATFORM_STUDIO, model), check = validateForManufacture(PLATFORM_STUDIO, input);
  const manufacturing = e.findings.filter(f => f.pack === 'manufacturing');
  assert.equal(manufacturing.length, check.findings.length);
  assert.equal(manufacturing.filter(f => f.severity === 'blocking').length, check.findings.filter(f => f.severity === 'critical').length);
  assert.equal(e.ready, check.ready);
  const span = manufacturing.find(f => f.id.includes('shelf-span'))!, split = span.fixes.find(f => f.action.kind === 'split-bay')!.action;
  assert.deepEqual(split, { kind: 'split-bay', piece: 4, bay: 0 }, 'the fix splits the bay the shelf spans');
  assert.deepEqual(e.findings.map(f => f.severity), [...e.findings.map(f => f.severity)].sort((a, b) => ['blocking', 'warning', 'advice'].indexOf(a) - ['blocking', 'warning', 'advice'].indexOf(b)));
  assert.deepEqual(evaluate(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, input)).findings, e.findings, 'deterministic');
  assert.deepEqual(RULE_PACKS.map(p => p.key), ['manufacturing', 'drilling', 'buildability', 'engineering', 'clearance', 'comfort', 'practice']);
});

test('engineering · a heavy shelf, a long rail and an overloaded pull-down rail are reported with a fix', () => {
  const sag = evaluate(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, one(wide([[{ k: 'shelf', h: 35, purpose: 'linen' }, { k: 'shelf', h: 35, purpose: 'linen' }, { k: 'short', h: 106 }]]))));
  assert.ok(sag.findings.some(f => f.pack === 'engineering' && f.id.startsWith('engineering:shelf-sag') && f.fixes.some(x => x.action.kind === 'split-bay')));
  const rail = evaluate(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, one(wide([[{ k: 'long', h: 160 }]], 134))));
  assert.ok(rail.findings.some(f => f.id.startsWith('engineering:rail-span') && f.severity === 'warning'));
  const lift = evaluate(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, one(wide([[{ k: 'lift', h: 100, purpose: 'long' }]], 104, 240))));
  assert.ok(lift.findings.some(f => f.id.startsWith('engineering:lift-load') && f.title.includes('% of its limit')));
});

test('engineering · the bay is split only where what is in it goes in both halves', () => {
  const offered = (w: number, secs: EditorDesign['secs']) => {
    const design = wide(secs, w, 240), fixes = evaluate(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, one(design))).findings.flatMap(f => f.fixes).filter(f => f.action.kind === 'split-bay');
    return { plan: planBaySplit(PLATFORM_STUDIO, design, 0), offered: fixes.length > 0 };
  };
  const folded = { k: 'shelf', h: 35, purpose: 'linen' } as const, coats = { k: 'long', h: 150 } as const;
  const roomy = offered(100, [[folded, folded, coats]]), tight = offered(90, [[folded, folded, coats]]);
  assert.deepEqual([roomy.plan.ok, roomy.offered], [true, true]);
  assert.deepEqual([tight.plan, tight.offered], [{ ok: false, reason: 'Long hang needs 45 cm; each half would be 42.3 cm' }, false]);
});

test('engineering · a rail of coats spans less than a rail of shirts, whatever the carcass is made of', () => {
  const spans = (k: 'short' | 'long', boardMm: number) => {
    const design = { ...wide([[{ k, h: k === 'long' ? 160 : 106 }]], 104), thickness: boardMm / 10 } as EditorDesign;
    return buildModel(PLATFORM_STUDIO, one(design)).pieces[0]!.loads.find(l => l.kind === 'rail-span')!;
  };
  assert.equal(spans('short', 18).limit, RAIL_ENTRY.rules.maxSpanMm);
  assert.equal(spans('long', 18).limit, RAIL_ENTRY.rules.heavySpan!.maxSpanMm);
  assert.equal(spans('short', 25).limit, spans('short', 18).limit, 'a thicker carcass does not shorten a rail');
});

test('engineering · each load is said for what it is: drawers on runners, frames on their own rating, doors on their hinges', () => {
  const kitchen = (key: string) => buildModel(PLATFORM_STUDIO, one(kitchens.find((_d, i) => KITCHEN_PRESETS[i]!.key === key)!)).pieces[0]!;
  const drawers = kitchen('drawers');
  assert.ok(drawers.contents.every(c => c.carried.kind === 'drawer' && c.carried.drawer !== undefined), 'a pan drawer is a drawer');
  assert.deepEqual([...new Set(drawers.loads.map(l => l.kind))], ['runner-load']);
  const cargo = kitchen('cargo'), frame = cargo.loads.find(l => l.kind === 'pullout-load')!;
  assert.equal(frame.limit, hardware('cargoMechanism')!.variants![0]!.loadKg, 'a cargo frame is held to its own rating, not the runners\'');
  assert.ok(!cargo.loads.some(l => l.kind === 'lift-load' || l.kind === 'runner-load'));
  // Every hinged front is checked, a kitchen cupboard's too.
  const hinged = kitchens.map(d => buildModel(PLATFORM_STUDIO, one(d)).pieces[0]).filter(p => p?.make.fittings.some(f => f.kind === 'hinge'));
  assert.ok(hinged.length > 0);
  for (const p of hinged) {
    const doors = new Set(p!.make.fittings.filter(f => f.kind === 'hinge').map(f => f.boards[0]));
    assert.equal(p!.loads.filter(l => l.kind === 'hinge-load').length, doors.size, p!.piece.design.unit);
  }
});

test('engineering · a wall unit hangs on its hangers with what is kept in it', () => {
  const upper = kitchens.find((_d, i) => KITCHEN_PRESETS[i]!.key === 'lift')!;
  const at = (y: number): DrawingInput => ({ pieces: [{ id: 4, name: 'W', x: 0, y, z: 0, angle: 0, design: upper }] });
  const hung = buildModel(PLATFORM_STUDIO, at(140)).pieces[0]!, load = hung.loads.find(l => l.kind === 'hanger-load')!;
  assert.equal(load.limit, CABINET_HANGER_ENTRY.rules.ratedLoadKg);
  assert.ok(Math.abs(load.measured - (hung.kg + hung.contents.reduce((s, c) => s + c.kg, 0))) < 1e-9);
  assert.ok(!hung.loads.some(l => l.kind === 'tip-over'));
});

test('engineering · an appliance weighs what it weighs and rests on its feet on the shelf under it', () => {
  const preset = (key: string) => kitchens.find((_d, i) => KITCHEN_PRESETS[i]!.key === key)!;
  const tower = buildModel(PLATFORM_STUDIO, one(preset('oven-tower'))).pieces[0]!;
  const oven = tower.contents.find(c => c.fitting === 'oven')!, microwave = tower.contents.find(c => c.fitting === 'microwave')!;
  assert.equal(oven.kg, applianceKg('oven', 60));
  assert.ok(oven.fixed && microwave.fixed && oven.kg > 30 && microwave.kg > 10);
  // It stands on its own fixed shelf, and that shelf is checked under it.
  const share = oven.carried.kind === 'boards' ? oven.carried.shares[0] : undefined, shelf = tower.make.boards[share!.board]!;
  assert.equal(shelf.note, 'fixed');
  assert.ok(Math.abs(shelf.y1 - (oven.box.y0 + 1.8)) < 1e-9, 'the oven stands on the top of its shelf');
  const sag = tower.loads.find(l => l.kind === 'shelf-sag' && l.board === share!.board)!;
  assert.equal(sag.kg, oven.kg);
  // On its feet a weight bends the shelf less than the same weight spread over it, and it creeps in full.
  const decor = decorOf(PLATFORM_STUDIO, shelf, tower.piece.design), span = shelf.x1 - shelf.x0, own = shelfSag(PLATFORM_STUDIO, shelf, span, 0, decor);
  const onFeet = shelfSag(PLATFORM_STUDIO, shelf, span, 0, decor, 35) - own, spread = shelfSag(PLATFORM_STUDIO, shelf, span, 35, decor) - own;
  const kDef = substrateOf(PLATFORM_STUDIO, decor, shelf.cut.thickness).kDef, L = span * 10, a = FEET_INSET * 10;
  // Two equal loads a from the ends against an even load: a(3L² − 4a²) / (5L³/8), each with its own creep.
  const ratio = a * (3 * L * L - 4 * a * a) / (5 * L ** 3 / 8) * (1 + kDef) / (1 + STAYS * kDef);
  assert.ok(Math.abs(onFeet / spread - ratio) < 1e-9, `${onFeet / spread} against ${ratio}`);
  assert.ok(onFeet < spread);
  // A fridge follows its height; a sink is in the worktop and a hood hangs: the piece carries them, no board of its own.
  const tall = buildModel(PLATFORM_STUDIO, one(preset('fridge'))).pieces[0]!.contents.find(c => c.fixed)!, low = buildModel(PLATFORM_STUDIO, one(preset('fridge-under'))).pieces[0]!.contents.find(c => c.fixed)!;
  assert.ok(tall.kg > 2 * low.kg);
  const hood = buildModel(PLATFORM_STUDIO, one(preset('hood'))).pieces[0]!;
  assert.deepEqual(hood.contents.map(c => [c.fitting, c.kg, c.carried.kind === 'boards' ? c.carried.shares.length : -1]), [['hood', applianceKg('hood', 0), 0]]);
  // A wall unit hangs with its appliance; the passport says appliances apart from what is kept.
  const hung = buildModel(PLATFORM_STUDIO, { pieces: [{ id: 4, name: 'W', x: 0, y: 140, z: 0, angle: 0, design: preset('microwave') }] });
  const load = hung.pieces[0]!.loads.find(l => l.kind === 'hanger-load')!;
  assert.ok(Math.abs(load.measured - (hung.pieces[0]!.kg + applianceKg('microwave', 0))) < 1e-9);
  assert.equal(passport(PLATFORM_STUDIO, hung).appliancesKg, applianceKg('microwave', 0));
  assert.equal(passport(PLATFORM_STUDIO, hung).contentsKg, 0);
});

test('engineering · a part overloaded by what is certain blocks the piece; by what may be kept in it, it warns', () => {
  const preset = (key: string) => kitchens.find((_d, i) => KITCHEN_PRESETS[i]!.key === key)!;
  const hang = (key: string) => buildModel(PLATFORM_STUDIO, { pieces: [{ id: 4, name: 'W', x: 0, y: 140, z: 0, angle: 0, design: preset(key) }] });
  // What is certain is the piece and its appliances, nothing of what is kept: never more than the whole load.
  const microwave = hang('microwave'), p = microwave.pieces[0]!, load = p.loads.find(l => l.kind === 'hanger-load')!;
  assert.ok(Math.abs(load.sure! * load.limit - (p.kg + applianceKg('microwave', 0))) < 1e-9);
  const lift = hang('lift'), q = lift.pieces[0]!, kept = q.loads.find(l => l.kind === 'hanger-load')!;
  assert.ok(Math.abs(kept.sure! * kept.limit - q.kg) < 1e-9, 'an empty cupboard: the unit alone');
  for (const d of [...kitchens, ...Object.values(wardrobes)]) for (const l of buildModel(PLATFORM_STUDIO, one(d)).pieces[0]?.loads ?? []) {
    assert.ok((l.sure ?? 0) <= l.utilisation + 1e-9, `${d.unit ?? 'wardrobe'} ${l.kind}: certain ${l.sure} of ${l.utilisation}`);
    assert.ok((l.sure ?? 0) <= 1, `${d.unit ?? 'wardrobe'} ${l.kind}: nothing in a default piece is overloaded before it is used`);
  }
  // The same units on hangers rated for less (a business's own): the microwave unit is over them before anything is put
  // in it, so it is held from assembly and from the drawing release; the cupboard only with what is planned for it.
  const on = (model: typeof microwave, limit: number) => {
    const piece = model.pieces[0]!, l = piece.loads.find(x => x.kind === 'hanger-load')!;
    const weaker = { ...l, limit, utilisation: l.measured / limit, sure: l.sure! * l.limit / limit };
    return evaluate(PLATFORM_STUDIO, { ...model, pieces: [{ ...piece, loads: [weaker] }] });
  };
  const held = on(microwave, 25), said = held.findings.filter(f => f.pack === 'engineering');
  assert.deepEqual(said.map(f => f.severity), ['blocking']);
  assert.match(said[0]!.title, /hangs 28 kg/);
  const gate = assemblyGate(held, 4);
  assert.equal(gate.open, false);
  assert.deepEqual(gate.blockers.map(f => f.id), [said[0]!.id]);
  const warned = on(lift, 40), about = warned.findings.filter(f => f.pack === 'engineering');
  assert.deepEqual(about.map(f => f.severity), ['warning'], 'over its hangers only with what is kept in it');
  assert.equal(assemblyGate(warned, 4).open, true);
  // As built, nothing blocks: the release adds no engineering blocker to a default kitchen unit or wardrobe.
  for (const d of [...kitchens, wardrobes.regular]) assert.deepEqual(engineBlockers(PLATFORM_STUDIO, one(d)).filter(f => f.id.startsWith('engineering')), []);
});

test('engineering · a chest of drawers that would tip standing free is told to be fixed to the wall; a wardrobe is not', () => {
  const chest = { ...createEditorState(platform), ...createPresetDesign(PLATFORM_STUDIO, 'chest')! };
  const best = generateDesignedLayouts(PLATFORM_STUDIO, createWardrobeGeometry(PLATFORM_STUDIO, () => chest).plannerConfig())[0];
  createDesignCommands(PLATFORM_STUDIO, worked(() => chest), {}, { fittings: undefined, items: platform, limits: platform.limits }).applyProposal(best as never);
  const model = buildModel(PLATFORM_STUDIO, one(chest as unknown as EditorDesign)), tip = model.pieces[0]!.loads.find(l => l.kind === 'tip-over')!;
  assert.ok(tip.utilisation > 1 && tip.wallFixed === true && tip.kg > CLIMB_KG);
  const said = evaluate(PLATFORM_STUDIO, model).findings.find(f => f.id.startsWith('engineering:tip-over'))!;
  assert.equal(said.severity, 'advice');
  assert.match(said.title, /must be fixed to the wall/);
  assert.notEqual(passport(PLATFORM_STUDIO, model).hardest?.kind, 'tip-over', 'the hardest part is a part');
  const wardrobe = buildModel(PLATFORM_STUDIO, one(wardrobes.regular)).pieces[0]!.loads.find(l => l.kind === 'tip-over');
  assert.ok(wardrobe && wardrobe.utilisation < 1, 'a tall wardrobe with low drawers stands');
});

test('engine · default designs carry what is planned for them: no engineering warning', () => {
  for (const design of [...Object.values(wardrobes), ...kitchens]) {
    const e = evaluate(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, one(design)));
    assert.deepEqual(e.findings.filter(f => f.pack === 'engineering' && f.severity !== 'advice').map(f => f.title), []);
  }
});

test('engine · a kitchen run\'s worktop, backsplash and plinth are in the model, the weight and the price, as the cutting list has them', () => {
  const splash = decorCatalog.find(d => d.construction === 'glass' && d.thicknessMm < 10)!.id;
  let x = 0;
  const pieces = ['base', 'drawers', 'cargo'].map((key, i) => {
    const preset = createKitchenDesign(PLATFORM_STUDIO, 'base', key), design = { ...preset, materials: { ...preset.materials, backsplashDecorId: splash } } as EditorDesign;
    const at = { id: i + 1, name: 'K', x: x + design.w / 2, y: 0, z: 0, angle: 0, design };
    x += design.w;
    return at;
  });
  const input: DrawingInput = { pieces }, model = buildModel(PLATFORM_STUDIO, input), rows = cuttingList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, input)).flatMap(t => t.rows);
  assert.deepEqual(model.runs.map(r => r.kind).sort(), ['backsplash', 'plinth', 'worktop']);
  for (const r of model.runs) {
    const row = rows.find(q => q[1]!.toLowerCase() === r.kind)!;
    assert.deepEqual([row[0], Number(row[3]), Number(row[4]), Number(row[5])], [r.run, r.length * 10, r.width * 10, r.thickness * 10].map((v, k) => k ? Math.round(v as number) : v), r.kind);
    assert.ok(r.kg > 0);
  }
  const worktop = model.runs.find(r => r.kind === 'worktop')!, p = passport(PLATFORM_STUDIO, model);
  assert.ok(Math.abs(worktop.kg - SUBSTRATES.chipboard.densityKgM3 * worktop.length * worktop.width * worktop.thickness / 1e6) < 1e-9, 'a worktop with no decor chosen weighs as its chipboard core');
  assert.equal(p.runParts, 3);
  assert.ok(Math.abs(p.kg - (model.pieces.reduce((s, q) => s + q.kg, 0) + model.runs.reduce((s, r) => s + r.kg, 0))) < 1e-9);
  const q = quote(PLATFORM_STUDIO, model, BUILDER_PROFILES[0]!, 'eur'), lines = q.lines.filter(l => /^(Worktop|Backsplash|Plinth) /.test(l.label));
  assert.equal(lines.length, 3);
  assert.ok(lines.every(l => l.group === 'boards' && l.total > 0));
  // Thin glass keeps a glass price: only a thin chipboard or MDF board is priced as HDF.
  assert.ok(boardEurM2(PLATFORM_STUDIO, splash, .6) > boardEurM2(PLATFORM_STUDIO, 'unknown-decor', .6));
});

test('make · a set mounted whole sits in its own fitting\'s space, in a wardrobe as in a kitchen unit', () => {
  const piece = buildModel(PLATFORM_STUDIO, one(wide([[{ k: 'basket', h: 32 }, { k: 'pants', h: 75 }, { k: 'lift', h: 106 }]], 104))).pieces[0]!;
  const sets = piece.make.fittings.filter(f => ['basket', 'trouserRack', 'pullDownRail'].includes(f.kind));
  assert.equal(sets.length, 3);
  sets.forEach((f, j) => {
    const box = piece.contents[j]!.box;
    assert.ok(Math.abs(f.at[1] - (box.y0 + box.y1) / 2) < .01, `${f.kind} at ${f.at[1]} is mid-height of its space ${box.y0}–${box.y1}`);
  });
});

test('passport · counts what Make builds and lays out', () => {
  const model = buildModel(PLATFORM_STUDIO, one(wardrobes.regular)), p = passport(PLATFORM_STUDIO, model);
  assert.equal(p.parts, model.pieces.reduce((s, q) => s + q.make.parts.length, 0));
  assert.equal(p.boards, model.pieces.reduce((s, q) => s + q.make.boards.length, 0));
  assert.equal(p.holes, model.pieces[0]!.make.holes.length);
  // As Make's Cutting tab lays them out: the doors, whose figure runs on from one to the next, as one panel.
  assert.equal(p.sheets, pieceCutLayout(PLATFORM_STUDIO, model.pieces[0]!.make).sheets.length);
  assert.ok(p.yield > 0 && p.yield <= 1);
  assert.ok(p.kg > 20 && p.assemblyMinutes > 30);
  assert.equal(p.hardwareCount, model.pieces[0]!.make.buy.reduce((s, b) => s + b.qty, 0));
});

test('quote · lines add up, services follow the profile, currencies convert at the credits\' rates', () => {
  const input = one(wardrobes.regular);
  const quotes = BUILDER_PROFILES.map(p => quote(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, input, { construction: p.construction }), p, 'eur'));
  for (const q of quotes) {
    assert.ok(Math.abs(q.total - q.lines.reduce((s, l) => s + l.total, 0)) < .05);
    assert.ok(Math.abs(q.total - QUOTE_GROUPS.reduce((s, g) => s + q.groups[g], 0)) < .05);
    assert.ok(q.groups.boards > 0 && q.groups.hardware > 0);
  }
  const [diy, shop, workshop] = quotes;
  assert.ok(!diy!.lines.some(l => l.label === 'CNC drilling') && shop!.lines.some(l => l.label === 'CNC drilling'));
  assert.equal(diy!.groups.labour, 0);
  assert.ok(workshop!.groups.labour > 0 && workshop!.ownMinutes === 0 && diy!.ownMinutes > shop!.ownMinutes);
  assert.ok(diy!.total < workshop!.total);
  const pln = quote(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, input, { construction: BUILDER_PROFILES[0].construction }), BUILDER_PROFILES[0], 'pln');
  assert.ok(Math.abs(pln.total / diy!.total - perEuro('pln')) < .01);
});

test('inspect · deriving each piece once in a pass gives what deriving it every time gives, and keeps nothing after', () => {
  const design = wide([[{ k: 'shelf', h: 35, purpose: 'linen' }, { k: 'drawer', h: 22 }, { k: 'short', h: 106 }]]);
  const input = one(design), whole = inspect(PLATFORM_STUDIO, input);
  // Outside a pass every call derives afresh: the same findings, numbers and prices.
  const model = buildModel(PLATFORM_STUDIO, input);
  assert.deepEqual(evaluate(PLATFORM_STUDIO, model).findings, whole.evaluation.findings);
  const { layout: _a, ...numbers } = passport(PLATFORM_STUDIO, model), { layout: _b, ...inPass } = whole.passport;
  assert.deepEqual(numbers, inPass);
  assert.deepEqual(BUILDER_PROFILES.map(p => quote(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, input, { construction: p.construction }), p, 'eur').total), whole.quotes.map(q => q.total));
  // Nothing is kept once the pass is over: a design changed in place is read as it is now.
  let calls = 0;
  const first = derivingOnce(() => [derivedOf('probe', input, () => ++calls), derivedOf('probe', input, () => ++calls)]);
  assert.deepEqual(first, [1, 1]);
  assert.equal(derivedOf('probe', input, () => ++calls), 2, 'outside a pass nothing is remembered');
  (design.secs[0] as { k: string; h: number }[]).push({ k: 'shelf', h: 30 });
  assert.equal(inspect(PLATFORM_STUDIO, input).model.pieces[0]!.contents.length, whole.model.pieces[0]!.contents.length + 1);
});

test('inspect · one call gives the model, passport, findings and a quote per profile', () => {
  const r = inspect(PLATFORM_STUDIO, one(kitchens[3]!), { currency: 'pln' });
  assert.equal(r.quotes.length, BUILDER_PROFILES.length);
  assert.equal(r.evaluation.revision, r.model.revision);
  assert.ok(r.quotes.every(q => q.currency === 'pln'));
});
