import { readyMadeOffer } from '../../src/ideas/domain/ready-made-offer';
import { PLATFORM_CATALOG, PLATFORM_STUDIO, pageCatalogOf } from '../helpers/platform-catalog';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER } from './platform-offer';
import { roomFaults } from '../helpers/room-manners';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { drawingInputOf } from '../../src/layout/application/scene-input';
import { CATALOG_TOPICS } from '../../src/assistants/app/agent-catalog-topics';
import { agentGuide } from '../../src/assistants/app/agent-design';
import { startDesign } from '../../src/assistants/app/agent-designs';
import { appSpecOffer } from '../../src/app/audience';
import layouts from '../../src/ideas/domain/rooms/room-layouts.json' with { type: 'json' };
import { profileFiles } from '../../scripts/business-profile';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { memoryDesignStores } from '../../src/spec/application/agent-design-store';
import { buildStarterDesign } from '../../src/ideas/application/projects/build-starter-design';
import { starterLayouts } from '../../src/ideas/application/projects/starter-layouts';
import { buildModel } from '../../src/build/domain/build-model';
import { evaluate, RULE_PACKS } from '../../src/checks/domain/rules/rule-packs';
import { ROOM_TEMPLATES, roomTemplate, type RoomTemplate, type RoomTemplateId } from '../../src/ideas/domain/rooms/room-templates';
import type { DesignSpec } from '../../src/spec/domain/design-spec';

/** The gallery's rooms, as a person opens them: every one is held to the same by `npm run check:starters`. */
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
function faults(spec: DesignSpec): string[] {
  const built = buildFromSpec(spec, 'room', { offer: PLATFORM_OFFER });
  assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
  const scene = projectToScene(built.project)!;
  return roomFaults(PLATFORM_STUDIO, scene.wardrobes, evaluate(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, drawingInputOf(scene)), RULE_PACKS).findings);
}
/** A room as it is drawn. */
const drawn = (room: RoomTemplateId): DesignSpec => ({ ...roomTemplate(room)!.spec, name: room });
/** A gallery room as it was before it was put right: `undo` takes away what does so. */
function before(room: RoomTemplateId, undo: (text: string) => string): DesignSpec {
  const text = JSON.stringify(drawn(room)), old = undo(text);
  assert.notEqual(old, text, room);
  return JSON.parse(old);
}

test('a room of the gallery has doors alike, knee room under its desk, everything in reach and room to stand', () => {
  for (const room of ['home-office', 'kids-corner-room', 'under-stairs-drawers-room'] as const) assert.deepEqual(faults(drawn(room)), [], room);
});

test('uneven doors, a floor board under a desk and too little room to stand are each found', () => {
  const office = faults(before('home-office', text => text.replace('{"do":"equal-doors"},', '').replace(',"floor":"open"', '')));
  assert.equal(office.length, 2);
  assert.match(office[0]!, /not equally wide/);
  assert.match(office[1]!, /section 3 is sat at/);
  const stairs = faults(before('under-stairs-drawers-room', text => text.replace('"depth":150', '"depth":130').replace('"from":45', '"from":25')));
  assert.equal(stairs.length, 1);
  assert.match(stairs[0]!, /^70 cm between/);
});

test('an assistant starts from the room the gallery opens, and is told its size beside a description that names none', async () => {
  assert.deepEqual(ROOM_TEMPLATES.filter(room => /\d/.test(room.description)).map(room => room.id), []);
  const listed = CATALOG_TOPICS.find(topic => topic.key === 'rooms')!.items(PLATFORM_STUDIO, PLATFORM_CATALOG);
  assert.deepEqual(listed.map(room => room.id), starterLayouts(PLATFORM_OFFER, true).map(room => room.id));
  const ctx = { studioCtx: PLATFORM_STUDIO, business: 'furnidraw', store: memoryDesignStores()({ studioCtx: PLATFORM_STUDIO, business: 'furnidraw' }), origin: 'https://example.com', sketch: true, shareable: false, readyRooms: true, prices: false };
  const id = 'home-office', { value } = await startDesign(ctx, { template: id }) as { value: { ok: boolean; design: string } };
  assert.ok(value.ok);
  const [assistants, gallerys] = [(await ctx.store.load(value.design))!.document, buildStarterDesign({ kind: 'room', room: id }, value.design, PLATFORM_OFFER)!];
  assert.deepEqual(assistants.wardrobes, gallerys.wardrobes);
  assert.deepEqual(assistants.studio, gallerys.studio);
  const { corners, walls } = projectToScene(assistants)!.studio!, inside = (axis: 'x' | 'z') => Math.max(...corners.map(c => c[axis])) - Math.min(...corners.map(c => c[axis])) - walls[0]!.thickness;
  assert.deepEqual(listed.find(room => room.id === id)!['size'], { width: inside('x'), depth: inside('z') });
});

test('a room is kept once: one drawing for each room listed, every cabinet in it its own', () => {
  assert.deepEqual(Object.keys(layouts).sort(), ROOM_TEMPLATES.map(room => room.id).sort());
  for (const { id, spec } of ROOM_TEMPLATES) {
    assert.ok(!spec.sets, id);
    assert.ok((spec.kitchen?.length ?? 0) + (spec.wardrobes?.length ?? 0), id);
  }
});

/** A business's offer, from its profile file. */
const offerOf = (business: string, file: string) =>
  appSpecOffer(pageCatalogOf({ business, profile: deserializeBusinessProfile(readFileSync(file, 'utf8')), assets: `/businesses/${business}/` }));

test('FurniDraw offers every ready-made room, by its drawing', () => {
  const offered = readyMadeOffer(offerOf('furnidraw', 'businesses/furnidraw/profile.json').studioCtx).roomTemplates;
  assert.deepEqual(offered.map(({ id, item }) => [id, item.spec]), ROOM_TEMPLATES.map(({ id, spec }) => [id, spec]));
});

/** Where every piece of a room stands and how large it is, cm. `drawn`: only what its drawing settles in every studio. It
 * leaves to the studio how high its base cabinets are and its wall cabinets hang, and with that a worktop's edge. */
const placed = (scene: NonNullable<ReturnType<typeof projectToScene>>, spec?: RoomTemplate['spec']) => {
  const asked = spec && [...spec.wardrobes ?? [], ...spec.kitchen ?? []], tenth = (n: number) => Math.round(n * 10) / 10;
  return scene.wardrobes.map(({ x, y, z, angle, state }, k) => asked
    ? { x: Math.round(x), z: Math.round(z), angle, w: tenth(state.w), d: tenth(state.d), ...(asked[k]!.height !== undefined ? { h: tenth(state.h) } : {}) }
    : { x: tenth(x), y: tenth(y), z: tenth(z), angle, w: tenth(state.w), h: tenth(state.h), d: tenth(state.d) });
};

for (const { businesses: [business], file } of profileFiles()) test(`every room ${business} offers is built there as drawn, at the size it is listed with`, () => {
  const offer = offerOf(business!, file), mapper = createEditorMapper({ studioCtx: offer.studioCtx });
  const refused = readyMadeOffer(offer.studioCtx).roomTemplates.flatMap(({ id, label, item: { spec } }) => {
    const built = buildFromSpec({ ...spec, name: label }, id, { offer });
    if (!built.ok) return [`${id}: ${built.problems[0]?.message}`];
    const scene = mapper.projectToScene(built.project)!, { corners, walls } = scene.studio!, { width, depth } = spec.room!;
    const inside = (axis: 'x' | 'z') => Math.max(...corners.map(c => c[axis])) - Math.min(...corners.map(c => c[axis])) - walls[0]!.thickness;
    assert.deepEqual([inside('x'), inside('z')].map(Math.round), [width!, depth!].map(Math.round), id);
    const template = roomTemplate(id);
    if (!template) return [];
    // The drawing is made with the registries' numbers: FurniDraw builds it to the millimetre.
    const platform = buildFromSpec({ ...template.spec, name: label }, id, { offer: PLATFORM_OFFER });
    assert.ok(platform.ok, id);
    const settled = business === 'furnidraw' ? undefined : template.spec;
    return isDeepStrictEqual(placed(scene, settled), placed(projectToScene(platform.project)!, settled)) ? [] : [`${id}: its cabinets are not as drawn`];
  });
  // Decline each in the profile: npm run profile -- decline room-templates <id> --into <business>
  assert.deepEqual(refused, [], `${file} offers rooms it cannot build as drawn`);
});

test('where Auto design is off, the rooms it plans are left out, and no other', () => {
  const offer = offerOf('furnidraw', 'businesses/furnidraw/profile.json'), off = new Set(starterLayouts(offer, false).map(room => room.id));
  assert.deepEqual(starterLayouts(offer, true).map(room => room.id).filter(id => !off.has(id)),
    ['bedroom-slope', 'walk-in-slope-room', 'under-stairs-room', 'under-stairs-drawers-room', 'under-stairs-shoes-room', 'under-stairs-coats-room', 'under-stairs-desk-room']);
});

test('a studio with numbers of its own: a link, an assistant and the guide open the same room, and only what it offers', async () => {
  const offer = offerOf('joinery', 'tests/fixtures/businesses/joinery.json'), { studioCtx } = offer, id = 'living-display';
  const store = memoryDesignStores()({ studioCtx, business: 'joinery' });
  const ctx = { studioCtx, business: 'joinery', store, origin: 'https://example.com', sketch: true, shareable: false, readyRooms: true, prices: false };
  const { value } = await startDesign(ctx, { template: id }) as { value: { ok?: boolean; design: string } };
  assert.ok(value.ok);
  const assistants = (await store.load(value.design))!.document, link = buildStarterDesign({ kind: 'room', room: id }, value.design, offer)!;
  assert.deepEqual([assistants.wardrobes, assistants.studio], [link.wardrobes, link.studio]);
  assert.equal(buildStarterDesign({ kind: 'room', room: 'kitchen-one-wall' }, 'x', offer), null, 'declined: there is no other version');
  for (const autoDesign of [true, false]) {
    const guide = agentGuide({ studioCtx, autoDesign }), listed = [...guide.slice(guide.indexOf('## Ready-made rooms')).matchAll(/^- `([^`]+)` \(/gm)].map(m => m[1]!);
    const rooms = starterLayouts(offer, autoDesign).map(room => room.id);
    assert.deepEqual(listed.slice(0, rooms.length), rooms);
    assert.ok(!guide.includes('`kitchen-one-wall`'));
  }
});
