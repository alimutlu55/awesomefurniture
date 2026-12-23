// One fittings list (C4, D4): whether a fitting goes in a piece is its fit (furniture/fitting-fit.ts), read from its `fits`,
// on every kind of piece; what the piece is called decides what Add fitting offers (what goes inside a piece of its kind). Every entry is walked through every kind of piece;
// each that fits is built there and proved buildable by verifyPiece in every joint system.
import { JOINT_SYSTEMS } from '../../src/catalogue/domain/construction/joint-methods';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FITTINGS, suits, type FittingDef } from '../../src/design/domain/wardrobe/fittings';
import { addKinds, fittingFit, fitsPiece, goesInside } from '../../src/furniture/domain/fitting-fit';
import { hangsItsFront } from '../../src/furniture/domain/kitchen/fitting-fronts';
import { createKitchenDesign, kitchenInside, KITCHEN_PRESETS } from '../../src/furniture/domain/kitchen/kitchen-design';
import { createPresetDesign, createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { PIECE_PRESETS } from '../../src/furniture/domain/piece-presets';
import { fittingHeightsOf, fittingUsualHeightOf } from '../../src/furniture/domain/wardrobe/fitting-size-values';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import type { EditorState } from '../../src/editing/application/projects/editor-scene';
import type { KitchenUnitKey } from '../../src/design/domain/kitchen/kitchen-units';
import { alone } from './rule-fixtures';

const platform = studioContext(platformCatalog());
const defs = (FITTINGS as readonly FittingDef[]).filter(f => f.menu);
const state = (d: EditorDesign) => ({ ...d, sel: 0, item: -1, divider: -1, space: null, open: false }) as EditorState;
/** Every kind of piece: a wardrobe, each storage preset, each kitchen unit with an inside. */
function pieces(): [string, EditorDesign][] {
  const wardrobe = { ...createInitialDesign(), w: 100, n: 1, wt: [1, 1, 1, 1, 1, 1] } as EditorDesign;
  const storage = PIECE_PRESETS.filter(p => p.category !== 'dressings').map(p => [p.id, createPresetDesign(PLATFORM_STUDIO, p.id)!] as [string, EditorDesign]);
  const kitchen = (['base', 'upper', 'tall'] as KitchenUnitKey[]).map(u => [`kitchen ${u}`, createKitchenDesign(PLATFORM_STUDIO, u)] as [string, EditorDesign]);
  // A sideboard of four 43 cm bays: a cargo pull-out fits one (D4).
  const sideboard = createPresetDesign(PLATFORM_STUDIO, 'sideboard')!, four = ['sideboard of four bays', { ...sideboard, n: 4 }] as [string, EditorDesign];
  // A 60 cm wardrobe: an oven, a fridge or a washer is made for its bay, and still refused behind its doors.
  return [['wardrobe', wardrobe], ['narrow wardrobe', { ...wardrobe, w: 60 }], ...storage, four, ...kitchen];
}
/** The piece holding one fitting of `kind` alone in its first bay, as tall as its usual height in the room there is, as
 * wide as the bay; a kitchen unit's fitting is put in as Add item puts it in (the rest of the unit left empty). */
function holding(design: EditorDesign, kind: string): EditorDesign | null {
  const s = state({ ...design, secs: design.secs.map(() => []) as EditorDesign['secs'], dividers: [] });
  const inside = s.unit ? kitchenInside(s.h, s.unit as KitchenUnitKey) : createWardrobeGeometry(PLATFORM_STUDIO, () => s).ih(0) as number;
  const { min } = fittingHeightsOf(s, kind);
  if (min > inside + .01) return null;
  if (s.unit) {
    createDesignCommands(PLATFORM_STUDIO, () => s, { report: () => {} }, { fittings: undefined, items: platform, limits: platform.limits }).addMod(kind as never);
    return s.secs[0]!.some(it => it.k === kind) ? s : null;
  }
  s.secs[0] = [{ k: kind as never, h: Math.min(fittingUsualHeightOf(s, kind), inside), purpose: (FITTINGS as readonly FittingDef[]).find(f => f.key === kind)!.purpose }];
  return s;
}

test('every fitting is walked through its fit on every kind of piece; a sink or hob needs a worktop, a hood a hung unit', () => {
  for (const [name, design] of pieces()) for (const def of defs) {
    const fit = fittingFit(PLATFORM_STUDIO, design, def.key);
    if (def.fits.stands === 'worktop') assert.equal(fit.ok, name === 'kitchen base', `${def.key} in ${name}`);
    if (def.fits.stands === 'hung') assert.equal(fit.ok, name === 'kitchen upper', `${def.key} in ${name}`);
    if (fit.ok === false) assert.match(fit.reason, /^(Needs|Made up to)/, `${def.key} in ${name}: says why`);
    else assert.ok(design.d >= def.fits.minDepth, `${def.key} in ${name}: deep enough`);
  }
  const wardrobe = pieces()[0]![1];
  assert.deepEqual(fittingFit(PLATFORM_STUDIO, wardrobe, 'sink'), { ok: false, reason: 'Needs a worktop over it' }, 'a sink in a wardrobe');
});

test('fittings by fit: a sideboard fits a cargo pull-out, a tall kitchen unit a rail and a basket, a chest any drawer', () => {
  const sideboard = createPresetDesign(PLATFORM_STUDIO, 'sideboard')!, chest = createPresetDesign(PLATFORM_STUDIO, 'chest')!, tall = createKitchenDesign(PLATFORM_STUDIO, 'tall');
  assert.ok(fittingFit(PLATFORM_STUDIO, { ...sideboard, n: 4 }, 'cargo').ok, 'a sideboard bay 45 cm wide and 45 cm deep');
  assert.deepEqual(fittingFit(PLATFORM_STUDIO, { ...sideboard, n: 4, d: 35 }, 'cargo'), { ok: false, reason: 'Needs 40 cm of depth' });
  for (const k of ['short', 'long', 'basket'] as const) assert.ok(fittingFit(PLATFORM_STUDIO, tall, k).ok, `a tall unit fits a ${k}`);
  for (const k of defs.filter(f => f.traits.includes('drawerBox')).map(f => f.key)) assert.ok(fitsPiece(PLATFORM_STUDIO, chest, k), `a chest takes a ${k}`);
  // Add fitting offers only what goes inside a piece of its kind, nothing under More: a tall kitchen unit a basket, not a
  // wardrobe rail; a sideboard its own fittings, not a kitchen cargo pull-out.
  assert.ok(addKinds(PLATFORM_STUDIO, tall).some(a => a.kind === 'basket'), 'a tall unit is offered a basket');
  for (const k of ['short', 'long'] as const) assert.ok(!addKinds(PLATFORM_STUDIO, tall).some(a => a.kind === k), `a tall unit is not offered a ${k}`);
  const kinds = addKinds(PLATFORM_STUDIO, { ...sideboard, n: 4 });
  assert.ok(kinds.length > 0 && kinds.every(a => !a.more && goesInside(a.kind) && suits(a.kind, 'wardrobe')), kinds.map(a => a.kind).join());
  assert.ok(!kinds.some(a => a.kind === 'cargo'), 'no kitchen cargo pull-out in a sideboard');
});

test('every fitting that fits a kind of piece is built there, and verifyPiece is clean in every joint system', () => {
  const bad: string[] = [];
  let built = 0;
  const seen = new Set<string>();
  for (const [name, design] of pieces()) for (const def of defs) {
    if (!fitsPiece(PLATFORM_STUDIO, design, def.key)) continue;
    const piece = holding(design, def.key);
    if (!piece) continue;
    built++;
    seen.add(`${def.key} in ${name}`);
    for (const joints of JOINT_SYSTEMS) {
      const mp = makePiece(PLATFORM_STUDIO, alone({ ...piece, construction: { back: 'nailed', ...piece.construction, joints } }), 1)!;
      for (const d of verifyPiece(PLATFORM_STUDIO, mp)) bad.push(`${def.key} in ${name}, ${joints}: ${d.kind}: ${d.what}`);
    }
  }
  assert.ok(built > 100, `built ${built}`);
  for (const one of ['cargo in sideboard of four bays', 'short in kitchen tall', 'basket in kitchen tall', 'drawer in chest'])
    assert.ok(seen.has(one), `built ${one}`);
  assert.deepEqual([...new Set(bad)], []);
});

test('a built-in appliance or a fitting that hangs its own front needs its own front: refused in a wardrobe or storage piece behind its doors, fits a kitchen unit', () => {
  // Every appliance, and every fitting that hangs its own front on the carcass (a flap, a corner's door, a cover).
  const appliances = defs.filter(f => f.traits.includes('appliance') || hangsItsFront(f.key));
  assert.ok(appliances.length >= 9, appliances.map(f => f.key).join());
  const behindDoors = pieces().filter(([name]) => !name.startsWith('kitchen')).map(([name, d]) => [name, { ...d, doors: 'hinged' }] as [string, EditorDesign]);
  for (const def of appliances) {
    // The registry states it: a built-in appliance or a hung front shows its own front, a sink or hob sits in a worktop, a hood hangs.
    assert.ok(def.fits.ownFront || def.fits.stands, `${def.key}: its fits say where it can go`);
    if (hangsItsFront(def.key)) assert.ok(def.fits.ownFront, `${def.key}: hangs its own front`);
    for (const [name, design] of behindDoors) {
      const fit = fittingFit(PLATFORM_STUDIO, design, def.key);
      assert.equal(fit.ok, false, `${def.key} in ${name}`);
      if (def.fits.ownFront) assert.deepEqual(fit, { ok: false, reason: 'Needs its own front, not a door over it' }, `${def.key} in ${name}`);
      assert.ok(!addKinds(PLATFORM_STUDIO, design).some(a => a.kind === def.key), `${def.key}: not offered in ${name}, not even under More`);
    }
    // In a kitchen unit, or the kitchen preset made for it (a corner pull-out's 100 cm base).
    const kitchen = [...(['base', 'upper', 'tall'] as KitchenUnitKey[]).map(u => createKitchenDesign(PLATFORM_STUDIO, u)),
      ...KITCHEN_PRESETS.filter(p => p.parts.some(([k]) => k === def.key)).map(p => createKitchenDesign(PLATFORM_STUDIO, p.unit as KitchenUnitKey, p.key))];
    assert.ok(kitchen.some(d => fittingFit(PLATFORM_STUDIO, d, def.key).ok), `${def.key}: fits a kitchen unit`);
  }
  for (const key of ['oven', 'fridge', 'dishwasher', 'microwave']) {
    assert.ok(['base', 'tall'].some(u => fittingFit(PLATFORM_STUDIO, createKitchenDesign(PLATFORM_STUDIO, u as KitchenUnitKey), key).ok), `${key} in a kitchen base or tall unit`);
    // An appliance makes the unit what it is: it is chosen as the cabinet (its preset), never added inside one.
    assert.ok(!['base', 'upper', 'tall'].some(u => addKinds(PLATFORM_STUDIO, createKitchenDesign(PLATFORM_STUDIO, u as KitchenUnitKey)).some(a => a.kind === key)), `${key}: Add fitting does not offer it`);
    assert.ok(KITCHEN_PRESETS.some(p => p.parts.some(([k]) => k === key)), `${key}: a kitchen preset holds it`);
  }
});
