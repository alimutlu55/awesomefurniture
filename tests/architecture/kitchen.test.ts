import { cabinetDoorLeaves } from '../../src/furniture/domain/wardrobe/door-layout';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import type * as THREE from 'three';
import { PLATFORM_OFFER } from './platform-offer';
import assert from 'node:assert/strict';
import { FITTINGS, KITCHEN_MENU_KINDS, MENU_KINDS, fitting, hasTrait, startingPurpose, suits, type FittingDef } from '../../src/design/domain/wardrobe/fittings';
import { addKinds, fittingFit, goesInside, suitedKinds } from '../../src/furniture/domain/fitting-fit';
import { closedKitchen } from '../helpers/closed-kitchen';
import { fittingHeightsOf } from '../../src/furniture/domain/wardrobe/fitting-size-values';
import { KITCHEN_MODULE, kitchenPresetCategory } from '../../src/furniture/domain/kitchen/kitchen-module';
import { KITCHEN_UNITS, KITCHEN_UNIT_KEYS, kitchenUnit, type KitchenUnitKey } from '../../src/design/domain/kitchen/kitchen-units';
import { KITCHEN_PRESETS, createKitchenDesign, duplicateKitchenDesign, kitchenInside } from '../../src/furniture/domain/kitchen/kitchen-design';
import { FURNITURE, furnitureModule } from '../../src/furniture/domain/furniture';
import { furnitureKind } from '../../src/design/domain/furniture/furniture-traits';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createProject } from '../../src/design/domain/project/project';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());

/**
 * Kitchen cabinets are a furniture module. These tests walk every kitchen unit, preset and fitting
 * through the places that must know about it, and check that wardrobes are unchanged by it.
 */
const defs = FITTINGS as readonly FittingDef[];
const kitchenDefs = defs.filter(f => f.kitchen);

test('furniture · every module is listed once and old designs are wardrobes', () => {
  assert.deepEqual(FURNITURE.map(m => m.key), ['wardrobe', 'kitchen']);
  const old = createEditorState(platformPort);
  assert.equal(furnitureKind(old), 'wardrobe', 'a design without a product is a wardrobe');
  assert.equal(furnitureModule(old).key, 'wardrobe');
  assert.deepEqual(furnitureModule(old).sizes(PLATFORM_STUDIO, old), { w: [20, 600], h: [180, 300], d: [15, 90] }, 'wardrobe limits');
  assert.deepEqual(suitedKinds(PLATFORM_STUDIO, old), MENU_KINDS.filter(k => suits(k, 'wardrobe')), 'a wardrobe suits its own kinds first');
});

test('kitchen fittings · each fits inside at least one kitchen unit, by its fit, and suits the kitchen Add item menu', () => {
  assert.ok(kitchenDefs.length >= 8);
  for (const f of kitchenDefs) {
    assert.ok(suits(f.key, 'kitchen'));
    const room = KITCHEN_UNIT_KEYS.filter(u => !kitchenUnit(u).fixture && !kitchenUnit(u).installation).map(u => kitchenUnit(u))
      .some(u => fittingFit(PLATFORM_STUDIO, { ...createKitchenDesign(PLATFORM_STUDIO, u.key as KitchenUnitKey), w: Math.min(f.fits.maxWidth ?? 56.4, Math.max(f.fits.minWidth, 56.4)) + 3.6 }, f.key).ok
        && f.min <= kitchenInside(u.sizes.h[1], u.key as KitchenUnitKey));
    assert.ok(room, `${f.key}: fits inside a kitchen unit`);
    assert.ok(KITCHEN_MENU_KINDS.includes(f.key as never), `${f.key}: offered in the kitchen Add item menu`);
    assert.equal(suits(f.key, 'wardrobe'), !!f.kitchen!.inWardrobes, `${f.key}: suits a wardrobe only when it says inWardrobes`);
  }
});

test('kitchen units · defaults are inside their limits and a plain unit starts empty', () => {
  for (const u of KITCHEN_UNITS) {
    for (const axis of ['w', 'h', 'd'] as const) {
      const [lo, hi] = u.sizes[axis];
      assert.ok(lo <= u[axis] && u[axis] <= hi, `${u.key}: default ${axis} within limits`);
    }
    const design = createKitchenDesign(PLATFORM_STUDIO, u.key);
    assert.equal(design.product, 'kitchen');
    assert.equal(design.unit, u.key);
    assert.deepEqual(furnitureModule(design).sizes(PLATFORM_STUDIO, design), u.sizes);
    // A base, wall or tall unit starts empty, ready for Add fitting; a sink, hob or strip holds nothing.
    assert.deepEqual(design.secs[0], [], `${u.key}: starts empty`);
  }
});

test('kitchen presets · contents fit their unit, within each fitting limit, and are allowed there', () => {
  for (const p of KITCHEN_PRESETS) {
    const design = createKitchenDesign(PLATFORM_STUDIO, p.unit, p.key);
    const total = design.secs[0]!.reduce((s, it) => s + it.h, 0), inside = kitchenInside(design.h, p.unit);
    // A part with no kind is room left empty (kitchen-fill.ts shareHeight): the made parts and that room fill the inside.
    const parts = p.parts as readonly (readonly [string, number])[], shares = parts.reduce((s, [, share]) => s + share, 0);
    const empty = parts.filter(([k]) => !k).reduce((s, [, share]) => s + inside * share / shares, 0);
    if (!p.parts.length) assert.equal(total, 0, `${p.key}: a plain unit starts empty, ready for Add item`);
    else assert.ok(Math.abs(total + empty - inside) < .05, `${p.key}: fills the inside (${total} made, ${empty} empty, of ${inside})`);
    for (const it of design.secs[0]!) {
      const def = defs.find(f => f.key === it.k)!;
      const { min, max } = fittingHeightsOf(design, it.k);
      assert.ok(min <= it.h && it.h <= max, `${p.key}/${it.k}: height ${it.h} within ${min}-${max}`);
      assert.ok(fittingFit(PLATFORM_STUDIO, design, it.k).ok, `${p.key}/${it.k}: fits a ${p.unit} unit`);
      assert.ok(design.w >= def.fits.minWidth && design.d >= def.fits.minDepth, `${p.key}/${it.k}: fits the default size`);
      // What it keeps is a purpose its fitting offers: the preset's own (`keeps`) where the fitting offers it, else the fitting's.
      const purposes: readonly string[] = def.purposes, keeps: string | undefined = 'keeps' in p ? p.keeps : undefined;
      assert.ok(purposes.includes(it.purpose!), `${p.key}/${it.k}: keeps ${it.purpose}, which the fitting offers`);
      const own = (p.parts as readonly (readonly unknown[])[])[design.secs[0]!.indexOf(it)]?.[2] as string | undefined;
      assert.equal(it.purpose, keeps && purposes.includes(keeps) ? keeps : own ?? startingPurpose(it.k, true), `${p.key}/${it.k}`);
    }
  }
  // A cleaning cupboard's basket keeps laundry; the room above it is left empty for shelves; the laundry wall cupboard is empty.
  assert.deepEqual(createKitchenDesign(PLATFORM_STUDIO, 'tall', 'laundry-cleaning').secs[0]!.map(it => [it.k, it.purpose, it.y]), [['basket', 'laundry', undefined]]);
  assert.deepEqual(createKitchenDesign(PLATFORM_STUDIO, 'upper', 'laundry-wall').secs[0], []);
  // The oven tower stands its oven on two pan drawers (designer review: no cupboard at knee height, the microwave lower),
  // the room over the microwave left empty.
  assert.deepEqual(createKitchenDesign(PLATFORM_STUDIO, 'tall', 'oven-tower').secs[0]!.map(it => [it.k, it.y]), [['drawer', undefined], ['drawer', undefined],
    ['oven', undefined], ['microwave', undefined]]);
});

test('kitchen module · each unit offers what goes inside a kitchen unit, and nothing under More', () => {
  for (const unit of KITCHEN_UNIT_KEYS) {
    if (kitchenUnit(unit).fixture || kitchenUnit(unit).installation) continue; // a sink, a hob, a strip: no inside to fit things in
    const design = createKitchenDesign(PLATFORM_STUDIO, unit), offered = addKinds(PLATFORM_STUDIO, design);
    assert.ok(offered.filter(a => !a.more).length >= 3, `${unit}: offers a choice`);
    for (const { kind, more } of offered) {
      assert.equal(more, false, `${unit}: ${kind} is not under More`);
      assert.ok(suits(kind, 'kitchen') && goesInside(kind), `${unit}: ${kind} suits a kitchen and goes inside`);
    }
  }
  const upper = createKitchenDesign(PLATFORM_STUDIO, 'upper'), tall = createKitchenDesign(PLATFORM_STUDIO, 'tall');
  assert.deepEqual(fittingFit(PLATFORM_STUDIO, upper, 'sink'), { ok: false, reason: 'Needs a worktop over it' }, 'no sink in a wall cabinet');
  assert.ok(fittingFit(PLATFORM_STUDIO, upper, 'hood').ok && !fittingFit(PLATFORM_STUDIO, tall, 'hood').ok, 'a hood in a hung unit only');
  for (const k of ['basket', 'pantry', 'drawer'] as const) assert.ok(addKinds(PLATFORM_STUDIO, tall).some(a => a.kind === k), `a tall unit takes a ${k}`);
  for (const k of ['short', 'long', 'oven', 'fridge', 'flap'] as const) assert.ok(!addKinds(PLATFORM_STUDIO, tall).some(a => a.kind === k), `a tall unit's Add fitting has no ${k}`);
});

test('duplicating a unit independently preserves every preset, appliance and fitting setting', () => {
  for (const p of KITCHEN_PRESETS) {
    const design = { ...createKitchenDesign(PLATFORM_STUDIO, p.unit, p.key), w: 80, fin: 'Graphite' as const };
    const copy = furnitureModule(design).duplicate(design);
    assert.equal(copy.w, 80); assert.equal(copy.fin, 'Graphite'); assert.equal(copy.unit, p.unit);
    const before = design.secs[0]!.reduce((s, it) => s + it.h, 0), after = copy.secs[0]!.reduce((s, it) => s + it.h, 0);
    assert.ok(Math.abs(before - after) < .05, `${p.key}: same filled height (${before} → ${after})`);
    assert.ok(copy.secs[0]!.every(it => fittingFit(PLATFORM_STUDIO, copy, it.k, 0, fitting(it.k)!.fits.minWidth).ok), `${p.key}: copied fittings fit the unit (its stand and depth)`);
    assert.deepEqual(copy, design, `${p.key}: all authored settings are retained`);
    assert.notEqual(copy.secs[0], design.secs[0], `${p.key}: copied contents can be edited independently`);
  }
  // A pinned appliance keeps its size, hinge and position.
  const pinned = { ...createKitchenDesign(PLATFORM_STUDIO, 'base', 'cooking') };
  pinned.secs[0] = [{ k: 'oven', h: 60, y: 10 }];
  assert.deepEqual(duplicateKitchenDesign(pinned).secs[0]!.map(it => [it.k, it.y]), [['oven', 10]]);
});

test('a kitchen unit saves and reopens as the same unit; a wardrobe saves without a product', () => {
  const scene: EditorScene = { activeWardrobe: 1, nextWardrobeId: 3, wardrobes: [
    { id: 1, name: 'Wardrobe 1', x: 0, y: 0, z: 0, angle: 0, state: createEditorState(platformPort) },
    { id: 2, name: 'Wall cabinet 2', x: 200, y: 142, z: 0, angle: 0, state: { ...createKitchenDesign(PLATFORM_STUDIO, 'upper' as KitchenUnitKey), sel: 0, item: -1, divider: -1, space: null, open: false } },
  ] };
  const document = sceneToProject(createProject('p', 'Kitchen'), scene);
  assert.equal('product' in document.wardrobes[0]!, false, 'wardrobes save as before');
  assert.equal(document.wardrobes[1]!.product, 'kitchen');
  assert.equal(document.wardrobes[1]!.unit, 'upper');
  const reopened = projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(document)))!;
  assert.equal(reopened.wardrobes[1]!.state.product, 'kitchen');
  assert.equal(reopened.wardrobes[1]!.state.unit, 'upper');
  assert.equal(reopened.wardrobes[1]!.y, 142);
  assert.equal(reopened.wardrobes[0]!.state.product, undefined);
  const broken = structuredClone(document) as unknown as { wardrobes: { unit?: string; product?: string }[] };
  delete broken.wardrobes[1]!.product;
  assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(broken), /names its unit/);
});

test('kitchen Add item · every kitchen fitting that goes inside is offered in a unit it fits, and nothing else is', async () => {
  const { createKitchenSuggestions } = await import('../../src/furniture/presentation/kitchen-suggestions');
  const { kitchenSuggestions } = createKitchenSuggestions({ studioCtx: PLATFORM_STUDIO });
  const { createWardrobeGeometry } = await import('../../src/furniture/domain/geometry/wardrobe-geometry.js');
  const offered = new Set<string>();
  // A plain unit at its usual width, a slim 30 cm one (a cargo pull-out is made 15–50 cm) and the 100 cm a blind corner
  // unit takes (a corner pull-out is made 90–120 cm).
  for (const unit of KITCHEN_UNIT_KEYS) for (const w of [kitchenUnit(unit).w, 30, 100]) {
    if (w > kitchenUnit(unit).sizes.w[1] || w < kitchenUnit(unit).sizes.w[0]) continue;
    // The plain unit of each kind (its preset has the unit's key): empty.
    const design = { ...createKitchenDesign(PLATFORM_STUDIO, unit, unit), w, sel: 0, item: -1, divider: -1, space: null, open: false };
    assert.equal(design.secs[0]!.length, 0);
    const { list, intent } = kitchenSuggestions(design, createWardrobeGeometry(PLATFORM_STUDIO, () => design), PLATFORM_OFFER.offersFitting);
    assert.match(intent, /Inside the/);
    for (const card of list) {
      if (card.k === 'divider' || card.k === 'shelf') continue; // a board: a divider, or a shelf (divider-commands.ts addShelfBoard)
      assert.ok(!card.more, `${unit}: ${card.k} is not under More`);
      assert.ok(suits(card.k, 'kitchen'), `${unit}: ${card.k} suits a kitchen`);
      if (card.fit) offered.add(card.k);
    }
  }
  // What goes inside: no appliance (it makes the unit what it is), no front of its own but a pull-out's, no open shelf.
  const inside = kitchenDefs.filter(f => goesInside(f.key) && !hasTrait(f.key, 'openShelf')).map(f => f.key);
  assert.deepEqual([...offered].sort(), [...inside].sort());
  assert.deepEqual(inside.sort(), ['basket', 'bins', 'cargo', 'corner', 'drawer', 'pantry']);
});

test('wall units · a lift-up cabinet and a microwave unit, at their own size, with a microwave fitting any unit deep enough', () => {
  const lift = createKitchenDesign(PLATFORM_STUDIO, 'upper', 'lift'), micro = createKitchenDesign(PLATFORM_STUDIO, 'upper', 'microwave');
  assert.deepEqual([lift.w, lift.h, lift.unit], [80, 40, 'upper']);
  assert.deepEqual(lift.secs[0]!.map(it => it.k), ['flap']);
  assert.deepEqual([micro.w, micro.h], [60, 48]);
  assert.deepEqual(micro.secs[0]!.map(it => it.k), ['microwave']);
  for (const unit of ['upper', 'tall', 'base'] as const) {
    const design = createKitchenDesign(PLATFORM_STUDIO, unit);
    assert.ok(fittingFit(PLATFORM_STUDIO, design, 'microwave').ok, `a microwave goes in a ${unit} unit: fit rules, not product (D4)`);
  }
});

test('cargo pull-outs · a slim base unit and a tall one, with the cargo allowed in base and tall units only', () => {
  const base = createKitchenDesign(PLATFORM_STUDIO, 'base', 'cargo'), tall = createKitchenDesign(PLATFORM_STUDIO, 'tall', 'cargo-tall');
  assert.equal(base.w, 30); assert.deepEqual(base.secs[0]!.map(it => it.k), ['cargo']);
  assert.equal(tall.w, 40); assert.deepEqual(tall.secs[0]!.map(it => [it.k, it.h]), [['cargo', 160]], 'the room above the cargo is left empty');
  const upper = createKitchenDesign(PLATFORM_STUDIO, 'upper');
  assert.deepEqual(fittingFit(PLATFORM_STUDIO, { ...upper, w: 40 }, 'cargo'), { ok: false, reason: 'Needs 40 cm of depth' }, 'not in a wall cabinet: too shallow');
});

test('built-in appliances · each has a unit prepared for it', async () => {
  for (const [preset, kind] of [['dishwasher', 'dishwasher'], ['fridge-under', 'fridge'], ['hood', 'hood'], ['microwave', 'microwave'], ['oven-under', 'oven']] as const) {
    const p = KITCHEN_PRESETS.find(x => x.key === preset)!, design = createKitchenDesign(PLATFORM_STUDIO, p.unit, p.key);
    assert.ok(design.secs[0]!.some(it => it.k === kind), `${preset} holds a ${kind}`);
  }
  assert.equal(createKitchenDesign(PLATFORM_STUDIO, 'tall', 'fridge-tall').h, 190);
  assert.deepEqual(createKitchenDesign(PLATFORM_STUDIO, 'tall', 'fridge-tall').secs[0]!.map(it => it.k), ['fridge'], 'a tall fridge-freezer has no cupboard above it');
});

test('a wall unit has no plinth: its bottom board is its lower edge, a floor unit keeps the 8 cm plinth', async () => {
  const { createWardrobeGeometry } = await import('../../src/furniture/domain/geometry/wardrobe-geometry.js');
  const { plinthOf } = await import('../../src/furniture/domain/wardrobe/carcass');
  const floor = (unit: KitchenUnitKey, preset?: string) => { const d = { ...createKitchenDesign(PLATFORM_STUDIO, unit, preset), sel: 0, item: -1, divider: -1, space: null, open: false }; return { d, g: createWardrobeGeometry(PLATFORM_STUDIO, () => d) }; };
  const wall = floor('upper', 'lift'), base = floor('base', 'cargo');
  assert.equal(plinthOf(wall.d), 0); assert.equal(plinthOf(base.d), 8);
  assert.equal(wall.g.interiorFloor(), 1.8); assert.equal(base.g.interiorFloor(), 9.8);
  assert.equal(wall.g.computeLayout(0)[0]!.y0, 1.8, 'the first fitting stands on the bottom board of the wall unit');
  assert.equal(wall.g.itemMeasurements(0, 0)!.gapBelow, 0, 'and nothing is left under it');
  assert.ok(Math.abs(wall.d.secs[0]!.reduce((s, it) => s + it.h, 0) - (wall.d.h - 3.6)) < .05, 'the fittings fill the whole inside, 3.6 cm of boards less than the height');
});

test('a sink and a hob are placed on their own on a worktop, sized by themselves, never part of a cabinet', async () => {
  const { isFixture } = await import('../../src/design/domain/kitchen/kitchen-units');
  const { kitchenSpans } = await import('../../src/furniture/domain/kitchen/kitchen-runs');
  for (const key of ['sink-top', 'hob-top'] as const) {
    const unit = kitchenUnit(key), design = createKitchenDesign(PLATFORM_STUDIO, key, key);
    assert.ok(isFixture(design), `${key} is a fixture`);
    assert.equal(unit.elevation, 90, `${key}: its underside is the worktop's top (86 cm unit and 4 cm worktop)`);
    assert.ok(!unit.worktop && !unit.plinth, `${key}: no worktop or plinth of its own`);
    assert.ok(unit.sizes.w[1] > 100 && unit.sizes.w[0] < 50, `${key}: any width a person wants`);
    // One card among the kitchen's; the laundry has its own sink card (B80).
    assert.equal(KITCHEN_PRESETS.filter(p => p.unit === key && kitchenPresetCategory(p) === KITCHEN_MODULE.category).length, 1, `${key}: one card`);
  }
  const shelf = kitchenUnit('shelf'), shelfDesign = createKitchenDesign(PLATFORM_STUDIO, 'shelf', 'shelf');
  assert.ok(isFixture(shelfDesign), 'a wall shelf is a fixture: a board with no inside');
  assert.ok(shelf.elevation > 0 && shelf.sizes.w[1] === 400 && shelf.sizes.d[0] <= 15, 'hangs on the wall, wide and shallow when wanted');
  assert.equal(KITCHEN_PRESETS.filter(p => p.unit === 'shelf').length, 1, 'one card');
  assert.ok(!isFixture(createKitchenDesign(PLATFORM_STUDIO, 'base')));
  const base = { id: 1, name: 'B', x: 0, y: 0, z: 0, angle: 0, state: { ...createKitchenDesign(PLATFORM_STUDIO, 'base'), sel: 0, item: -1, divider: -1, space: null, open: false } };
  const sink = { id: 2, name: 'S', x: 0, y: 90, z: 0, angle: 0, state: { ...createKitchenDesign(PLATFORM_STUDIO, 'sink-top'), sel: 0, item: -1, divider: -1, space: null, open: false } };
  assert.deepEqual(kitchenSpans(PLATFORM_STUDIO, [base, sink] as never).filter(s => s.kind === 'worktop').map(s => s.units), [[1]], 'the worktop belongs to the cabinet, not the sink');
  assert.equal(KITCHEN_PRESETS.filter(p => (p.parts as readonly (readonly [string, number])[]).some(([k]) => k === 'sink' || k === 'hob')).length, 0, 'no cabinet comes with a sink or hob');
});

test("door and handle side · wardrobe doorHang and a kitchen leaf's hinge control 2D drawings, 3D pivots and persistence", async () => {
  const { createDesignCommands } = await import('../../src/planner/application/commands/design-commands');
  const { piecefronts } = await import('../../src/furniture/domain/drawings/fronts');
  const { createDoorRenderer } = await import('../../src/view-3d/presentation/door-renderer');
  const { renderCabinetDoors } = createDoorRenderer({ studioCtx: PLATFORM_STUDIO });
  const THREE = await import('three');
  const wardrobe = createEditorState(platformPort);
  wardrobe.w = 60; wardrobe.n = 1; wardrobe.doors = 'hinged';
  const wCmd = createDesignCommands(PLATFORM_STUDIO, () => wardrobe, {}, { fittings: undefined, items: platformPort, limits: platformPort.limits });
  assert.equal(piecefronts(PLATFORM_STUDIO, wardrobe).fronts[0]!.hinge, 'left', 'single wardrobe door defaults to left hinge');
  wCmd.setDoorHang('right');
  assert.equal(wardrobe.doorHang, 'right');
  assert.equal(piecefronts(PLATFORM_STUDIO, wardrobe).fronts[0]!.hinge, 'right', 'doorHang flips wardrobe door hinge to the right');
  const group = new THREE.Group(), mat = new THREE.MeshStandardMaterial();
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: unknown, parent: { add(o: unknown): void } = group) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m as THREE.Material); mesh.position.set(x, y, z); parent.add(mesh); return mesh;
  };
  const pivots = renderCabinetDoors(wardrobe, [56.4], group, box as never, (() => new THREE.Mesh()) as never, { M: () => mat }, mat, mat);
  assert.equal(pivots.length, 1);
  assert.ok(pivots[0]!.position.x > 0, 'right-hung wardrobe door pivots on its right edge');
  assert.deepEqual({ dir: pivots[0]!.userData.frontMotion.motion.dir, angle: pivots[0]!.userData.frontMotion.motion.angle },
    { dir: -1, angle: 110 * Math.PI / 180 }, 'the right-hung leaf registers its 110° swing');

  // A kitchen unit's door is a leaf as a wardrobe's is: the cabinet's doorHang, then the leaf's own side.
  const base = { ...closedKitchen('base', PLATFORM_STUDIO), sel: 0, item: -1, divider: -1, space: null, open: false };
  const kCmd = createDesignCommands(PLATFORM_STUDIO, () => base, {}, { fittings: undefined, items: platformPort, limits: platformPort.limits });
  const door = () => piecefronts(PLATFORM_STUDIO, base).fronts.find(f => f.name === 'Door')!;
  assert.equal(door().hinge, 'left', 'a 60 cm base door hinges on the left by default');
  kCmd.setDoorHang('right');
  assert.equal(door().hinge, 'right', 'cabinet doorHang sets the default hinge side');
  kCmd.flipLeafHinge('0.0.0');
  assert.equal(door().hinge, 'left', "the leaf's own side overrides the cabinet default");

  // Persistence round-trip for both wardrobe doorHang and kitchen item hinge:
  const scene: EditorScene = { activeWardrobe: 1, nextWardrobeId: 3, wardrobes: [
    { id: 1, name: 'Wardrobe 1', x: 0, y: 0, z: 0, angle: 0, state: wardrobe },
    { id: 2, name: 'Base 2', x: 150, y: 0, z: 0, angle: 0, state: base },
  ] };
  const reopened = projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('p', 'Hinges'), scene))))!;
  assert.equal(reopened.wardrobes[0]!.state.doorHang, 'right');
  assert.equal(reopened.wardrobes[1]!.state.doorHang, 'right');
  assert.equal(cabinetDoorLeaves(PLATFORM_STUDIO, reopened.wardrobes[1]!.state, [56.4])[0]!.hinge, 'left');
});

test('corner pull-out and filler cover · blind panel + hinged door, kidney mechanism hardware, and 5 cm filler width', async () => {
  const { createKitchenCover } = await import('../../src/furniture/domain/kitchen/kitchen-design');
  const { isCoverUnit } = await import('../../src/design/domain/kitchen/kitchen-units');
  const { piecefronts } = await import('../../src/furniture/domain/drawings/fronts');
  const { hardwareList } = await import('../../src/build/domain/drawings/hardware-list');
  const { placePieces } = await import('../../src/layout/domain/room-pieces');
  const corner = { ...createKitchenDesign(PLATFORM_STUDIO, 'base', 'corner'), sel: 0, item: 0, divider: -1, space: null, open: false };
  assert.equal(corner.w, 100, 'corner pull-out preset is 100 cm wide');
  assert.equal(corner.secs[0]![0]!.k, 'corner');
  const frontsLeft = piecefronts(PLATFORM_STUDIO, corner).fronts;
  assert.equal(frontsLeft.length, 2, 'blind panel and hinged door');
  assert.deepEqual(frontsLeft.map(f => [f.opens, f.hinge]), [['fixed', undefined], ['side', 'right']]);
  corner.secs[0]![0]!.ax = 'r'; corner.secs[0]![0]!.hinge = 'left';
  const frontsRight = piecefronts(PLATFORM_STUDIO, corner).fronts;
  assert.deepEqual(frontsRight.map(f => [f.opens, f.hinge]), [['fixed', undefined], ['side', 'left']]);
  assert.ok(frontsRight[0]!.x0 < frontsRight[1]!.x0, 'when hinged on the right, the blind panel sits on the left half');

  const cover = { ...createKitchenCover(PLATFORM_STUDIO, corner, 15), sel: 0, item: -1, divider: -1, space: null, open: false };
  assert.equal(isCoverUnit(cover), true);
  assert.equal(cover.w, 15);
  assert.deepEqual(furnitureModule(cover).sizes(PLATFORM_STUDIO, cover).w, [5, 150], 'a cover unit can narrow down to 5 cm');
  assert.deepEqual(piecefronts(PLATFORM_STUDIO, cover).fronts.map(f => f.opens), ['fixed'], 'a cover has a fixed flush front with no hinges or handle');

  const pieces = placePieces(PLATFORM_STUDIO, { pieces: [
    { id: 1, name: 'Corner 1', x: 0, y: 0, z: 0, angle: 0, design: corner },
    { id: 2, name: 'Corner cover 2', x: 100, y: 0, z: 0, angle: 0, design: cover },
  ] });
  const rows = hardwareList(PLATFORM_STUDIO, pieces).flatMap(t => t.rows);
  assert.ok(rows.some(r => r[0] === 'Corner pull-out mechanism, two swing trays' && r[2] === '1'), 'lists the corner pull-out mechanism');
  const handles = rows.find(r => r[0] === 'Handle');
  assert.equal(handles?.[2], '1', 'only the corner door leaf takes a handle; the blind panel and cover take none');
});


test('the hardware list counts a door\'s hinges by its cut height, not the top it runs up to', async () => {
  const { createInitialDesign } = await import('../../src/furniture/domain/wardrobe/default-design');
  const { hardwareList } = await import('../../src/build/domain/drawings/hardware-list');
  const { placePieces } = await import('../../src/layout/domain/room-pieces');
  const hinges = (h: number) => hardwareList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0,
    design: { ...createInitialDesign(), w: 100, h, d: 60, n: 2, wt: [1, 1], doors: 'hinged' } }] })).flatMap(t => t.rows).find(r => /hinge/i.test(r[0]!))?.[2];
  assert.equal(hinges(120), '6');
  assert.equal(hinges(220), '10');
});
