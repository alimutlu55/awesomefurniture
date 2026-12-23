import { FITTING_HARDWARE_KEYS } from '../../src/catalogue/domain/hardware/fitting-hardware';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import { PLATFORM_OFFER } from './platform-offer';
import assert from 'node:assert/strict';
import { FITTINGS, FITTING_KINDS, MENU_KINDS, plannerLimits, suits, type FittingDef, type FittingHardware } from '../../src/design/domain/wardrobe/fittings';
import { hardware as hardwareEntry } from '../../src/catalogue/domain/hardware/hardware-registry';
import { fittingFit } from '../../src/furniture/domain/fitting-fit';
import { GENERAL_PURPOSES, PURPOSES, ALL_PURPOSES } from '../../src/design/domain/wardrobe/purposes';
import { ZONE_PRIORITY } from '../../src/design/domain/wardrobe/zone-style';
import { MODS, PURPOSE, ADD_ORDER, compatiblePurposes, itemName } from '../../src/furniture/domain/wardrobe/catalog.js';
import { zoneColor, zoneText, ICONP } from '../../src/kit/presentation/editor-format.js';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { createAddSuggestions } from '../../src/editor/presentation/add-suggestions.js';
import { HEIGHT_SET_KINDS, fitting } from '../../src/design/domain/wardrobe/fittings';
import { addedHeight, editorOn, editorPaths, narrowed, pieceFor } from './fitting-heights-probe';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const platformPort = studioContext(platformCatalog());

/**
 * Adding a fitting kind or a general purpose means adding one entry to fittings.ts or purposes.ts.
 * These tests walk EVERY entry through EVERY place that must know about it. A failure names the
 * entry and the step that is missing.
 */

const defs = FITTINGS as readonly FittingDef[];
const priorities = new Set<number>(Object.values(ZONE_PRIORITY));

test('fittings · keys, codes and sizes are valid', () => {
  assert.equal(new Set(FITTING_KINDS).size, FITTING_KINDS.length, 'kinds are unique');
  assert.equal(new Set(defs.map(f => f.code)).size, defs.length, 'one-letter codes are unique');
  for (const f of defs) {
    assert.match(f.key, /^[a-z]+$/, `${f.key}: one lowercase word, it is saved in projects`);
    assert.match(f.code, /^[A-Z0-9]$/, `${f.key}: code is one capital letter or digit`);
    assert.ok(f.min <= f.height && f.height <= f.max, `${f.key}: default height is between min and max`);
    assert.ok(f.price >= 0 && f.fits.minWidth >= 0 && f.fits.minDepth >= 0, `${f.key}: price and sizes are not negative`);
  }
});

test('fittings · every kind that shows its own front says how it opens, for the drawings', () => {
  for (const f of defs) {
    const front = (f.traits as readonly string[]).includes('front');
    assert.equal(f.opens !== undefined, front, `${f.key}: ${front ? 'give it opens: how its front opens' : 'opens is only for kinds with the front trait'}`);
  }
});

test('fittings · what the hardware and cutting lists read from a kind is consistent', () => {
  for (const f of defs) {
    const traits = f.traits as readonly string[], hardware = (f.hardware ?? []) as readonly string[];
    // Drawer runners, or a set bought whole that is a runner itself (waste bins come on their own).
    const runs = (key: string) => key === 'runners' || hardwareEntry(FITTING_HARDWARE_KEYS[key as FittingHardware])?.category === 'runner';
    if (f.opens === 'pull') assert.ok(hardware.some(runs), `${f.key}: a front that pulls out runs on runners`);
    if (f.ownFront) assert.ok(traits.includes('appliance'), `${f.key}: only an appliance has its own front`);
    if (f.innerFront) assert.ok(!traits.includes('front') && traits.includes('drawerBox'), `${f.key}: an inner front is a drawer behind wardrobe doors`);
    if (traits.includes('hanging')) assert.ok(hardware.length > 0, `${f.key}: say what it hangs garments on`);
  }
});

test('fittings · purposes they offer exist, and every purpose is offered somewhere', () => {
  for (const f of defs) {
    assert.ok(f.purposes.includes(f.purpose), `${f.key}: its starting purpose is one it offers`);
    for (const p of f.purposes) assert.ok(ALL_PURPOSES.includes(p), `${f.key}: offers unknown purpose ${p}`);
    assert.deepEqual(compatiblePurposes(f.key).slice(0, f.purposes.length), [...f.purposes], `${f.key}: the inspector offers its purposes`);
  }
  const offered = new Set(FITTING_KINDS.flatMap(k => compatiblePurposes(k)));
  for (const p of ALL_PURPOSES) assert.ok(offered.has(p), `purpose ${p}: no fitting kind offers it, so nobody can choose it`);
});

test('fittings · the catalogue and the planner limits come from the registry', () => {
  for (const f of defs) {
    const m = (MODS as Record<string, { n: string; h: number; mn: number; mx: number; w: number; d: number; p: number; k: string; purpose: string }>)[f.key]!;
    assert.deepEqual([m.n, m.h, m.mn, m.mx, m.w, m.d, m.p, m.k, m.purpose], [f.name, f.height, f.min, f.max, f.fits.minWidth, f.fits.minDepth, f.price, f.code, f.purpose], `${f.key}: catalogue entry`);
    const l = plannerLimits()[f.key]!, p = f.planner ?? {};
    assert.deepEqual(l, [p.min ?? f.min, p.max ?? f.max, p.minWidth ?? f.fits.minWidth, p.minDepth ?? f.fits.minDepth, p.height ?? f.height, f.price], `${f.key}: planner limits`);
    assert.ok(itemName({ k: f.key }).length > 0, `${f.key}: has a name`);
  }
});

test('fittings · Add item menu: order is unique and every menu kind is suggested', () => {
  const orders = defs.filter(f => f.menu).map(f => f.menu!.order);
  assert.equal(new Set(orders).size, orders.length, 'menu orders are unique');
  assert.deepEqual([...ADD_ORDER], MENU_KINDS.filter(k => suits(k, 'wardrobe')));
  const state = createEditorState(platformPort);
  Object.assign(state, { n: 1, wt: [100, 100, 100, 100, 100, 100], sel: 0 });
  const add = createAddSuggestions(PLATFORM_STUDIO, () => state, createWardrobeGeometry(PLATFORM_STUDIO, () => state), PLATFORM_OFFER.offersFitting);
  const listed = new Set(add.addSuggestions().list.map((x: { k: string }) => x.k)), more = new Set(add.moreSuggestions().map((x: { k: string }) => x.k));
  // What suits a wardrobe first; every other kind that fits it under More (D4); a sink, a hob or a hood fits no wardrobe.
  for (const k of MENU_KINDS) assert.ok(suits(k, 'wardrobe') ? listed.has(k) && !more.has(k) : more.has(k) === fittingFit(PLATFORM_STUDIO, state, k).ok, `${k}: Add item or More`);
  for (const k of ['sink', 'hob', 'hood']) assert.ok(!more.has(k), `${k}: not in a wardrobe`);
  assert.deepEqual(fittingFit(PLATFORM_STUDIO, state, 'sink'), { ok: false, reason: 'Needs a worktop over it' });
});

test('fittings · every kind and every purpose it offers has a zone colour, label and icon', () => {
  for (const f of defs) {
    assert.ok(priorities.has(f.zone.priority), `${f.key}: zone priority must be one of ZONE_PRIORITY`);
    assert.match(f.zone.color ?? '', /^#[0-9a-f]{6}$/, `${f.key}: zone colour`);
    assert.equal((ICONP as Record<string, string>)[f.key], f.icon, `${f.key}: icon is registered`);
    for (const purpose of compatiblePurposes(f.key)) {
      const it = { k: f.key, purpose, h: 20 };
      assert.match(zoneColor(it), /^#[0-9a-f]{6}$/, `${f.key}/${purpose}: zone colour`);
      assert.ok(zoneText(it).length > 0, `${f.key}/${purpose}: zone label`);
    }
  }
});

test('purposes · keys are unique words with labels, and zone priorities are named levels', () => {
  assert.equal(new Set(ALL_PURPOSES).size, ALL_PURPOSES.length, 'purposes are unique');
  for (const p of PURPOSES) {
    assert.match(p.key, /^[a-z]+$/, `${p.key}: one lowercase word, it is saved in projects`);
    assert.equal((PURPOSE as Record<string, string>)[p.key], p.label, `${p.key}: label`);
    if (p.zone) assert.ok(priorities.has(p.zone.priority), `${p.key}: zone priority must be one of ZONE_PRIORITY`);
  }
  assert.ok(GENERAL_PURPOSES.length > 0);
});

test('saved projects · every fitting kind with every purpose it offers survives saving', async () => {
  const { createEditorMapper } = await import('../../src/saving/application/editor-mapper');
  const { projectToScene, sceneToProject } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
  const { createProject } = await import('../../src/design/domain/project/project');
  const { createProjectCodec } = await import('../../src/saving/infrastructure/serialization/project-codec');
  const state = createEditorState(platformPort);
  Object.assign(state, { n: 1, wt: [100, 100, 100, 100, 100, 100], sel: 0, dividers: [] });
  const items = defs.flatMap(f => compatiblePurposes(f.key).map(purpose => ({ k: f.key, purpose, h: f.height })));
  state.secs[0] = items as never;
  const scene = { wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2 };
  const back = projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('p', 'P'), scene as never))))!;
  const saved = back.wardrobes[0]!.state.secs[0]!.map(it => [it.k, it.purpose]);
  assert.deepEqual(saved, items.map(it => [it.k, it.purpose]));
});

test('fitting heights · every kind with height settings reads the piece\'s saved heights in the rules, Add item, resize and the move and fit checks', () => {
  for (const kind of HEIGHT_SET_KINDS) {
    const def = fitting(kind)!, limits = narrowed(kind), lo = limits.min / 10, hi = limits.max / 10;
    const plain = editorOn(pieceFor(kind)).rules, state = pieceFor(kind, limits), { rules, commands } = editorOn(state);
    assert.equal(plain.effectiveMin(kind), def.min, `${kind}: public lowest`);
    assert.equal(plain.effectiveMax(kind), def.max, `${kind}: public highest`);
    assert.equal(rules.effectiveMin(kind), lo, `${kind}: lowest`);
    assert.equal(rules.effectiveMax(kind), hi, `${kind}: highest`);
    const mn = rules.effectiveMin(kind);
    // Add item on a shelf puts in a shelf board (a divider), not a fitting with a height. A kitchen fitting grows to close
    // its unit (kitchen-fit.ts), within the piece's heights.
    if ((!def.kitchen || def.kitchen.inWardrobes) && addedHeight(pieceFor(kind), kind) !== undefined) {
      // A new long hang starts at the planner's long-garment minimum (168 cm), within the piece's highest.
      const usual = Math.min(Math.max(def.height, kind === 'long' ? Math.max(mn, 168) : mn), hi);
      assert.equal(addedHeight(pieceFor(kind, limits), kind), usual, `${kind}: Add item`);
    } else if (def.kitchen && !def.kitchen.inWardrobes) {
      const added = addedHeight(pieceFor(kind, limits), kind)!;
      assert.ok(added >= mn - .01 && added <= hi + .01, `${kind}: Add item gives ${added}, outside ${mn}–${hi}`);
    }
    // One item at its lowest height in the first space: the drag, the height field and the checks.
    state.secs[0] = [{ k: kind, h: mn, purpose: def.purpose }];
    Object.assign(state, { sel: 0, item: 0 });
    const free = rules.itemFreeAbove(0, 0), g = rules.itemGeom(0, 0)!;
    const drag = (delta: number) => rules.itemEdgeSize(g, 'top', delta, rules.resizeObstacles(0), 0, rules.itemMinW(state.secs[0]![0]!), mn, rules.effectiveMax(kind)).h;
    assert.equal(drag(1000), Math.min(hi, mn + free), `${kind}: top-edge drag up`);
    assert.equal(drag(-1000), mn, `${kind}: top-edge drag down`);
    commands.setItemH(1000);
    assert.equal(state.secs[0]![0]!.h, Math.min(hi, mn + free), `${kind}: height field up`);
    commands.setItemH(0);
    assert.equal(state.secs[0]![0]!.h, mn, `${kind}: height field down`);
    assert.ok(rules.planItemMove({ i: 0, j: 0 }, 0, 0).valid, `${kind}: the move check keeps its lowest height`);
    state.secs[0]![0]!.h = mn - .5;
    assert.equal(rules.planItemMove({ i: 0, j: 0 }, 0, 0).valid, false, `${kind}: the move check refuses below it`);
    state.secs[0]![0]!.h = mn;
  }
});

test('fitting heights · the fit check under a sloped top reads the piece\'s lowest height', async () => {
  const { createInitialDesign } = await import('../../src/furniture/domain/wardrobe/default-design');
  for (const kind of HEIGHT_SET_KINDS) {
    const limits = narrowed(kind), sloped = (heights?: object) => ({ ...createInitialDesign(), w: 100, h: 260, n: 1, wt: [1, 1, 1, 1, 1, 1],
      secs: [[], [], [], [], [], []], shape: { template: 'sloped', top: [{ x: 0, y: 260 }, { x: 100, y: 230 }] },
      ...(heights ? { construction: { fittingHeightsMm: { [kind]: heights } } } : {}), sel: 0, item: -1, divider: -1, space: null });
    const it = { k: kind, h: 20 }, plain = createWardrobeGeometry(PLATFORM_STUDIO, () => sloped() as never), bw = plain.widths()[0]!;
    const top = plain.ceilingTop(0, 0, bw), clear = plain.itemFit(0, { x0: 0, x1: bw, relY0: 0, relY1: top }, it)!.core.y1;
    const rules = createWardrobeGeometry(PLATFORM_STUDIO, () => sloped(limits) as never), mn = rules.effectiveMin(kind);
    const space = (h: number) => ({ x0: 0, x1: bw, relY0: clear - h, relY1: top });
    assert.ok(rules.itemFit(0, space(mn), it), `${kind}: fits at its lowest height`);
    assert.equal(rules.itemFit(0, space(mn - .5), it), null, `${kind}: refused below it`);
  }
});

test('fitting heights · Add item keeps a new fitting inside the piece\'s heights (B50 bug)', () => {
  assert.equal(addedHeight(pieceFor('drawer'), 'drawer'), 22);
  assert.equal(addedHeight(pieceFor('drawer', { min: 150, max: 200 }), 'drawer'), 20);
  assert.equal(addedHeight(pieceFor('drawer', { min: 240, max: 280 }), 'drawer'), 24);
});

test('fitting heights · the public app offers each entry\'s heights, as before B50', async () => {
  const { createKitchenDesign } = await import('../../src/furniture/domain/kitchen/kitchen-design');
  const { smallestFront } = await import('../../src/furniture/domain/kitchen/kitchen-fit');
  const wardrobe = createEditorState(platformPort);
  assert.equal(wardrobe.construction?.fittingHeightsMm, undefined);
  assert.deepEqual(editorPaths(wardrobe, 'drawer'), {
    add: 22, drag: [15, 30], field: [15, 30], move: { refused: 14, refusedValid: false, valid: 15, validValid: true },
  });
  const base = { ...createKitchenDesign(PLATFORM_STUDIO, 'base'), sel: 0, item: -1, divider: -1, space: null } as never;
  // A kitchen unit's drawer: from a 10 cm cutlery drawer to a 40 cm pan drawer, a new one a pan drawer (D4, kinds merged).
  assert.deepEqual(editorPaths(base, 'drawer'), {
    add: 28, drag: [10, 40], field: [10, 40], move: { refused: 9, refusedValid: false, valid: 10, validValid: true },
  });
  assert.equal(smallestFront(base), 10);
});

test('fitting heights · a long hang goes down to its 100 cm lowest; only a new one starts at the long-garment minimum', async () => {
  const { landFitting, newFitting } = await import('../../src/ideas/domain/sketch/sketch-place');
  const { drawingFromSketch, recognize } = await import('../../src/ideas/domain/sketch/sketch-recognize');
  const { newSketch } = await import('../../src/design/domain/sketch/sketch');
  const { createInitialDesign } = await import('../../src/furniture/domain/wardrobe/default-design');
  const { constructionOf } = await import('../../src/catalogue/domain/make/saved-construction');
  // The public app: a long hang may be made 100 cm tall, and is added at 168 cm (its usual 160 raised to the
  // long-garment minimum).
  const plain = editorOn(pieceFor('long')).rules;
  assert.equal(plain.effectiveMin('long'), 100);
  assert.equal(addedHeight(pieceFor('long'), 'long'), 168);
  assert.ok(plain.itemFeasible('long', 60));
  assert.equal(plain.fitShortfall('long', 60, 120), null, 'a 120 cm space takes a long hang');
  // A business's long maximum of 150 cm under the 168 cm long-garment minimum: a new long hang goes in at 150 cm.
  const state = pieceFor('long', { max: 1500 }), { rules, commands } = editorOn(state);
  assert.deepEqual([rules.effectiveMin('long'), rules.effectiveMax('long')], [100, 150]);
  assert.ok(rules.itemFeasible('long', 60));
  Object.assign(state, { sel: 0, item: -1, space: null });
  commands.addMod('long');
  assert.equal(state.secs[0]![0]!.h, 150);
  const design = { ...createInitialDesign(), construction: constructionOf({ construction: { fittingHeightsMm: { long: { max: 1500 } } } }) };
  const drawing = drawingFromSketch(newSketch(64, 212, 60)), piece = { drawing, seen: recognize(drawing), design, offers: PLATFORM_OFFER.offersFitting }, at = { x: 32, y: 100 };
  const sketched = landFitting(PLATFORM_STUDIO, piece, newFitting(PLATFORM_STUDIO, piece, 'long'), at, at, { tolerance: 2 });
  assert.ok(sketched.ok && sketched.item.h === 150, 'Sketch adds it');
});

test('fitting heights · one usual height for Add item, Sketch, kitchen fit and the Add item tooltip', () => {
  const plain = editorOn(pieceFor('drawer')).rules, narrow = editorOn(pieceFor('drawer', { min: 150, max: 200 })).rules;
  assert.equal(plain.usualHeight('drawer'), 22);
  assert.equal(narrow.usualHeight('drawer'), 20, 'the tooltip reads "Drawer · 20 cm tall" under drawers of 15–20 cm');
  assert.equal(editorOn(pieceFor('drawer', { min: 240, max: 280 })).rules.usualHeight('drawer'), 24);
  assert.equal(editorOn(pieceFor('long')).rules.usualHeight('long'), 168, 'the planner\'s long-garment minimum');
});
