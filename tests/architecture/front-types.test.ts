// The front type registry (C2, D3): every entry walked through each place that reads it, as fittings.test.ts walks the
// fittings. Each front the drawings set out names its type; its motion (Make and the editor), the hardware that hangs it
// (Make), whether it is cut (the cutting list) and its handle (Make and the hardware list) come from that entry.
import { frontOf } from '../../src/furniture/domain/boards/board-measures';
import { pieceBoards } from '../../src/furniture/domain/boards/piece-boards';
import type { FrontTypeKey } from '../../src/design/domain/wardrobe/front-settings';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FRONT_TYPES, FRONT_TYPE_KEYS, fittingFrontType, frontHangsOn } from '../../src/furniture/domain/wardrobe/front-types';
import { FITTINGS, fitting, kitchenFrontOpening } from '../../src/design/domain/wardrobe/fittings';
import { hardware } from '../../src/catalogue/domain/hardware/hardware-registry';
import { KITCHEN_PRESETS, createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import type { KitchenUnitKey } from '../../src/design/domain/kitchen/kitchen-units';
import { frontMotionKind, piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { frontMotions } from '../../src/build/domain/front-motions';
import { frontHardware } from '../../src/build/domain/make-hardware';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { alone, goldenWardrobes, wardrobe } from './rule-fixtures';

test('every entry is whole: its key, a family, hardware the registry knows, and a cut front that moves takes a handle or is a sliding door', () => {
  assert.deepEqual([...FRONT_TYPE_KEYS].sort(), ['drawer', 'drop-down', 'fixed', 'hinged', 'lift-up', 'own-face', 'pull-out', 'sliding']);
  for (const key of FRONT_TYPE_KEYS) {
    const t = FRONT_TYPES[key];
    assert.equal(t.key, key);
    assert.ok(t.family === 'hung' || t.family === 'carried', key);
    for (const h of [t.hangs.board, t.hangs.appliance]) if (h) assert.ok(hardware(h), `${key}: ${h} is in HARDWARE`);
    if (!t.cut) assert.equal(t.motion, null, `${key}: a front not cut does not move`);
    if (t.motion === null) assert.equal(t.handle, 'none', `${key}: a front that does not move takes no handle`);
    if (t.tools.hingeSide) assert.equal(t.motion, 'swing', `${key}: only a door that swings has a hinge side`);
  }
});

test('a fitting points at its type through its opening and own face', () => {
  for (const def of FITTINGS) {
    const type = fittingFrontType(def.key), opens = kitchenFrontOpening(def.key);
    if (fitting(def.key)?.ownFront) assert.equal(type, 'own-face', def.key);
    else if (!opens) assert.equal(type, null, def.key);
    else assert.equal(FRONT_TYPES[type!].opens, opens, def.key);
  }
});

/** Each cut front of a piece with its type, motion and the hardware Make puts on it. */
function walk(design: EditorDesign) {
  const placed = placePieces(PLATFORM_STUDIO, alone(design)), piece = placed[0]!, boards = pieceBoards(PLATFORM_STUDIO, piece, placed), motions = frontMotions(PLATFORM_STUDIO, piece, placed, boards);
  const { fronts } = piecefronts(PLATFORM_STUDIO, design), { fittings } = frontHardware(PLATFORM_STUDIO, piece, placed, boards);
  return { fronts, cut: boards.flatMap((b, i) => b.stock === 'door' || b.stock === 'front' ? [{ b, i, front: frontOf(fronts, b), motion: motions[i] ?? null }] : []),
    on: (i: number) => fittings.filter(f => f.boards[0] === i).map(f => f.kind) };
}

const unitOf = (p: (typeof KITCHEN_PRESETS)[number]) => p.unit as KitchenUnitKey;
const pieces: [string, EditorDesign][] = [
  ...KITCHEN_PRESETS.filter(p => ['base', 'upper', 'tall'].includes(p.unit)).map(p => [`kitchen ${p.key}`, createKitchenDesign(PLATFORM_STUDIO, unitOf(p), p.key)] as [string, EditorDesign]),
  ...goldenWardrobes(),
  ['sliding wardrobe', wardrobe({ w: 240, h: 240, d: 64, doors: 'hinged', fronts: { sliding: {} } } as Partial<EditorDesign>)],
];
const seen = new Set<FrontTypeKey>();
for (const [name, design] of pieces) test(`${name}: each front reads its type`, () => {
  const { fronts, cut, on } = walk(design);
  for (const f of fronts) {
    if (f.type) seen.add(f.type);
    if (!f.type) { assert.equal(f.opens, 'open', `${name}: a front with no type is an opening`); continue; }
    const t = FRONT_TYPES[f.type];
    if (f.own) assert.equal(f.type, 'own-face', `${name}: ${f.name}`);
    else assert.equal(t.opens, f.opens, `${name}: ${f.name} opens as its type`);
    assert.equal(frontMotionKind(f), t.motion, `${name}: ${f.name}`);
  }
  for (const c of cut) {
    if (!c.front) continue;
    const t = FRONT_TYPES[c.front.type!];
    assert.ok(t.cut, `${name}: ${c.b.name} is cut as its type says`);
    // A front whose type stays never moves; one that moves moves as its type (a sliding wardrobe's leaves glide by turns).
    if (t.motion === null) assert.equal(c.motion, null, `${name}: ${c.b.name} stays`);
    else if (t.motion !== 'glide') assert.equal(c.motion?.kind, t.motion.startsWith('tilt') ? 'tilt' : t.motion, `${name}: ${c.b.name} moves as its type says`);
    else if (c.motion) assert.equal(c.motion.kind, 'glide', `${name}: ${c.b.name} glides`);
    const hangs = frontHangsOn(c.front.type, !!c.front.label), kinds = on(c.i);
    if (hangs === 'hinge' || hangs === 'applianceKit') assert.ok(kinds.includes(hangs), `${name}: ${c.b.name} hangs on ${hangs}, has ${kinds}`);
    if (hangs === 'screw') assert.ok(kinds.includes('screw'), `${name}: ${c.b.name} is screwed on`);
    // A fixed panel takes no handle (a sliding leaf's flush pull is its track's, make-sliding.ts).
    if (t.handle === 'none' && t.motion === null) assert.ok(!kinds.includes('handle'), `${name}: ${c.b.name} takes no handle`);
  }
});
test('the walk meets every type of front', () => {
  for (const key of FRONT_TYPE_KEYS) assert.ok(seen.has(key), key);
});
