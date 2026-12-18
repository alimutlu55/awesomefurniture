import '../helpers/install-platform';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER } from './platform-offer';
import { buildFromSpec } from '../../src/application/spec/build-from-spec';
import { setSizes } from '../../src/application/spec/build-spec-sets';
import { parseDesignSpec } from '../../src/infrastructure/serialization/design-spec-codec';
import { platformKnownItems } from '../../src/domain/catalog/known-items';
import { projectToScene } from '../../src/application/projects/editor-mapper';
import { makeReport } from '../../src/application/spec/make-report';
import { describeScene } from '../../src/application/spec/describe-scene';
import { sidePanelThickness } from '../../src/domain/kitchen/panel-values';
import { FURNITURE_SETS } from '../../src/domain/sets/furniture-sets';
import { ROOM_TEMPLATES } from '../../src/domain/rooms/room-templates';
import { plannedRefused, roomIsPlanned, setIsPlanned } from '../../src/domain/sets/set-requirements';
import { layoutSet, legRange } from '../../src/domain/sets/set-layout';
import { isPieceSlot, type FurnitureSet } from '../../src/domain/sets/furniture-set';
import { buildModel } from '../../src/domain/engine/build-model';
import { evaluate, RULE_PACKS } from '../../src/domain/engine/rules/rule-packs';
import type { EditorScene } from '../../src/application/projects/editor-scene';

/** Furniture sets: laid out in their own frame, placed whole with the editor's own commands, every piece built. */

const build = (spec: object) => buildFromSpec(parseDesignSpec({ specVersion: 1, ...spec }, platformKnownItems()), 'p', { offer: PLATFORM_OFFER });
/** What the Design check finds in a scene that a ready-made design must not have, the room included: anything that
 * blocks (a shelf spanning too far, a clash), a load over its limit (a drawer, a rail), a bed or chair in front of a front.
 * A door swung past square into the wall beside it is left to the swing warning: it still opens, and a filler is the
 * installer's call on site. */
const findings = (scene: EditorScene) => evaluate(buildModel({ studio: scene.studio,
  pieces: scene.wardrobes.map(w => ({ id: w.id, name: w.name, x: w.x, y: w.y, z: w.z, angle: w.angle, design: w.state })) } as never), RULE_PACKS)
  .findings.filter(f => f.severity === 'blocking' || (f.severity === 'warning' && (f.pack === 'engineering' || f.pack === 'clearance'))).map(f => f.id + ': ' + f.title);
/** A room large enough for any set, its first leg against wall 1. */
const ROOM = { width: 520, depth: 420 };

/**
 * Every set is laid out here, and the sets and rooms the full check builds (Make, the Design check) are one of each kind:
 * the first set of each category and outline, of each wardrobe shape a set uses, and the first room of each room type. A
 * full build takes seconds (Auto design plans each wardrobe), so the whole library is built only by
 * `npm run check:ready-made` (READY_MADE=all): run it when a set or a room is added or changed. Every set a studio offers
 * is built under it in ready-made-studios.test.ts.
 */
const ALL = process.env['READY_MADE'] === 'all';
const SETS = FURNITURE_SETS as readonly FurnitureSet[];
const firstOf = <T>(items: readonly T[], key: (item: T) => string | undefined) => {
  const seen = new Set<string>();
  return items.filter(item => { const k = key(item); if (k === undefined || seen.has(k)) return false; seen.add(k); return true; });
};
const wardrobeShape = (set: FurnitureSet) => set.legs.flatMap(leg => leg.floor).flatMap(slot => isPieceSlot(slot) && 'wardrobe' in slot.piece && slot.piece.wardrobe.shape ? [slot.piece.wardrobe.shape] : [])[0];
const BUILT = new Set(ALL ? SETS.map(set => set.id) : [...firstOf(SETS, set => set.category + '/' + set.shape), ...firstOf(SETS, wardrobeShape)].map(set => set.id));

for (const set of SETS) {
  test(`${set.id}: laid out with no two pieces of a row overlapping`, () => {
    const layout = layoutSet(set, setSizes(PLATFORM_OFFER));
    assert.ok(layout.ok, JSON.stringify(!layout.ok && layout.problems));
    for (const row of ['floor', 'wall'] as const) {
      const pieces = layout.pieces.filter(p => p.row === row);
      for (const a of pieces) for (const b of pieces) {
        if (a === b) continue;
        const ax = a.turn % 180 === 0 ? a.w : a.d, az = a.turn % 180 === 0 ? a.d : a.w;
        const bx = b.turn % 180 === 0 ? b.w : b.d, bz = b.turn % 180 === 0 ? b.d : b.w;
        const overlap = Math.min(a.x + ax / 2, b.x + bx / 2) - Math.max(a.x - ax / 2, b.x - bx / 2) > .05
          && Math.min(a.z + az / 2, b.z + bz / 2) - Math.max(a.z - az / 2, b.z - bz / 2) > .05;
        assert.ok(!overlap, `${a.path} overlaps ${b.path}`);
      }
    }
  });

  if (BUILT.has(set.id)) test(`${set.id}: built against a wall${ALL ? ' and on the open floor' : ''}, every piece buildable`, () => {
    for (const where of [{ room: ROOM, sets: [{ set: set.id, against: 1, from: 0 }] }, ...(ALL ? [{ sets: [{ set: set.id }] }] : [])]) {
      const built = build(where);
      assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
      const scene = projectToScene(built.project)!;
      const expected = set.legs.reduce((n, leg) => n + leg.floor.filter(isPieceSlot).length + (leg.tops?.length ?? 0) + (leg.wall?.length ?? 0), 0);
      assert.equal(describeScene(scene).wardrobes.length, expected, 'every piece stands');
      const made = makeReport(scene);
      for (const piece of made.pieces) assert.ok(piece.buildable, `${piece.name}: ${JSON.stringify(piece.defects)}`);
      assert.deepEqual(findings(scene), [], `${set.id}: the Design check finds nothing`);
    }
  });
}

test('a leg takes a length within its pieces\' widths, flex pieces sharing it, and refuses one outside', () => {
  const set = FURNITURE_SETS.find(s => s.id === 'kitchen-straight')! as FurnitureSet, sizes = setSizes(PLATFORM_OFFER);
  const [lo, hi] = legRange(set.legs[0]!, sizes) as [number, number];
  const longer = layoutSet(set, sizes, [lo + 30]);
  assert.ok(longer.ok);
  assert.equal(longer.lengths[0], lo + 30);
  const refused = layoutSet(set, sizes, [hi + 1]);
  assert.ok(!refused.ok);
  assert.match(refused.problems[0]!.message, /This leg is/);
});

test('a set against a wall fills it, and a set at a place stands there', () => {
  const filled = build({ room: { width: 400, depth: 300 }, sets: [{ set: 'kitchen-straight', against: 1, from: 0, fill: true }] });
  assert.ok(filled.ok, JSON.stringify(!filled.ok && filled.problems));
  const scene = projectToScene(filled.project)!, units = scene.wardrobes.filter(p => p.state.unit === 'base' || p.state.unit === 'tall');
  const run = describeScene(scene).wardrobes.filter(w => w.kind === 'kitchen:base' || w.kind === 'kitchen:tall');
  // The units and the end panels that close the run (at the wall, and where the fridge housing meets the worktop) fill it.
  const panels = units.reduce((n, p) => n + sidePanelThickness(p.state, -1) + sidePanelThickness(p.state, 1), 0);
  assert.equal(panels, 3 * 1.8);
  assert.equal(Math.round(run.reduce((n, w) => n + w.width, 0) + panels), 400);
  const refused = build({ room: { width: 200, depth: 300 }, sets: [{ set: 'kitchen-straight', against: 1, from: 0 }] });
  assert.ok(!refused.ok);
  assert.match(refused.problems[0]!.path, /^sets\[0\]\.legs\[0\]/);
});

test('a set stands on the open floor where no wall is given', () => {
  const built = build({ sets: [{ set: 'kitchen-l' }] });
  assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
  assert.ok(!projectToScene(built.project)!.studio, 'no room');
});

test('every room template builds: its room, and every set in it standing where it says, every piece buildable', async () => {
  for (const template of ALL ? ROOM_TEMPLATES : firstOf(ROOM_TEMPLATES, template => template.room)) {
    const built = buildFromSpec(parseDesignSpec(template.spec, platformKnownItems()), 'p', { offer: PLATFORM_OFFER });
    assert.ok(built.ok, `${template.id}: ${JSON.stringify(!built.ok && built.problems)}`);
    const scene = projectToScene(built.project)!, made = makeReport(scene);
    for (const piece of made.pieces) assert.ok(piece.buildable, `${template.id} ${piece.name}: ${JSON.stringify(piece.defects)}`);
    assert.deepEqual(findings(scene), [], `${template.id}: the Design check finds nothing`);
  }
});

test('the rooms of one type differ by layout, and every room and set has a name and a description', () => {
  const byType = new Map<string, Set<string>>();
  for (const room of ROOM_TEMPLATES) {
    assert.ok(room.layout.trim() && room.name.trim() && room.description.trim(), room.id);
    assert.ok(!('name' in room.spec), `${room.id}: its name is the template's own, not written again in its spec`);
    const layouts = byType.get(room.room) ?? new Set<string>();
    assert.ok(!layouts.has(room.layout), `${room.id}: another ${room.room} is laid out "${room.layout}" too`);
    byType.set(room.room, layouts.add(room.layout));
  }
  for (const set of SETS) assert.ok(set.name.trim() && set.description.trim(), set.id);
});

test('a set or a room opens from a starter link only where it is offered and its feature is on', async () => {
  const { starterDesignFromUrl } = await import('../../src/domain/project/starter-design');
  const { buildStarterDesign } = await import('../../src/application/projects/build-starter-design');
  const { furnitureOffer } = await import('../../src/domain/furniture/furniture-offer');
  const offer = furnitureOffer(PLATFORM_OFFER.port);
  const url = (query: string) => new URL('https://furnidraw.com/editor/?' + query);
  assert.deepEqual(starterDesignFromUrl(url('starter=set&set=kitchen-l'), offer), { kind: 'set', set: 'kitchen-l' });
  assert.deepEqual(starterDesignFromUrl(url('starter=room&room=kitchen-corner'), offer), { kind: 'room', room: 'kitchen-corner' });
  assert.equal(starterDesignFromUrl(url('starter=set&set=nothing'), offer), null, 'a set not offered');
  assert.equal(starterDesignFromUrl(url('starter=set&set=kitchen-l'), offer, () => false), null, 'the feature off');
  assert.equal(starterDesignFromUrl(url('starter=room&room=kitchen-corner'), offer, key => key === 'set'), null, 'rooms off, sets on');
  // Auto design off: a set or room it would plan (a wardrobe written with what it holds) is refused, a kitchen is not.
  const planned = SETS.find(setIsPlanned)!, plannedRoom = ROOM_TEMPLATES.find(room => roomIsPlanned(room.spec, id => SETS.find(set => set.id === id)))!;
  assert.ok(planned && plannedRoom && !setIsPlanned(SETS.find(set => set.id === 'kitchen-l')!));
  assert.equal(starterDesignFromUrl(url('starter=set&set=' + planned.id), offer, () => true, plannedRefused(offer, false)), null, 'a planned set with Auto design off');
  assert.equal(starterDesignFromUrl(url('starter=room&room=' + plannedRoom.id), offer, () => true, plannedRefused(offer, false)), null, 'a planned room with Auto design off');
  assert.deepEqual(starterDesignFromUrl(url('starter=set&set=kitchen-l'), offer, () => true, plannedRefused(offer, false)), { kind: 'set', set: 'kitchen-l' });
  for (const set of firstOf(SETS, set => set.shape)) {
    const project = buildStarterDesign({ kind: 'set', set: set.id }, 'p', PLATFORM_OFFER);
    assert.ok(project, `${set.id} opens`);
    assert.ok(project.studio, `${set.id} opens in a room`);
    assert.equal(project.name, set.name);
  }
  const room = buildStarterDesign({ kind: 'room', room: 'kitchen-corner' }, 'p', PLATFORM_OFFER);
  assert.ok(room && room.wardrobes.length > 5 && room.studio, 'the corner kitchen opens furnished');
});

test('a set built the other way round hangs each door it hangs on one side on the other, away from the same neighbour', async () => {
  const { mirroredLayout } = await import('../../src/domain/sets/set-layout');
  const set = SETS.find(s => setPiecesOf(s).some(piece => sideOf(piece) !== undefined))!;
  const layout = layoutSet(set, setSizes(PLATFORM_OFFER));
  assert.ok(layout.ok);
  const mirrored = mirroredLayout(layout.pieces, layout.lengths[0]);
  const flipped = { left: 'right', right: 'left' } as const;
  let hung = 0;
  layout.pieces.forEach((laid, k) => {
    const side = sideOf(laid.piece);
    if (side === undefined) return;
    hung++;
    assert.equal(sideOf(mirrored[k]!.piece), flipped[side], laid.path);
  });
  assert.ok(hung > 0);
  // Built mirrored, it still builds and the Design check finds nothing.
  const built = build({ room: ROOM, sets: [{ set: set.id, against: 1, from: 0, mirrored: true }] });
  assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
  assert.deepEqual(findings(projectToScene(built.project)!), []);
});

function setPiecesOf(set: FurnitureSet) {
  return set.legs.flatMap(leg => [...leg.floor.filter(isPieceSlot).map(slot => slot.piece), ...(leg.wall ?? []).map(slot => slot.piece)]);
}
function sideOf(piece: import('../../src/domain/sets/furniture-set').SetPiece): 'left' | 'right' | undefined {
  const spec = 'kitchen' in piece ? piece.kitchen : 'storage' in piece ? piece.storage : piece.wardrobe;
  const step = spec.steps?.find(s => s.do === 'door-hang');
  return step?.['side'] === 'left' || step?.['side'] === 'right' ? step['side'] : undefined;
}
