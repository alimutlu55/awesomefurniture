import { readyMadeOffer } from '../../src/ideas/domain/ready-made-offer';
import { PLATFORM_CATALOG, PLATFORM_STUDIO, pageCatalogOf } from '../helpers/platform-catalog';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER } from './platform-offer';
import { roomFaults } from '../helpers/room-manners';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { buildRoom } from '../../src/spec/application/build-spec-plan';
import { setEntries } from '../../src/spec/application/build-spec-sets';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { drawingInputOf } from '../../src/layout/application/scene-input';
import { CATALOG_TOPICS } from '../../src/assistants/app/agent-catalog-topics';
import { startDesign } from '../../src/assistants/app/agent-designs';
import { appSpecOffer } from '../../src/app/audience';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { hasOwnNumbers } from '../../src/furniture/domain/catalog/own-numbers';
import { roomIsPlanned } from '../../src/spec/domain/sets/set-requirements';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { memoryDesignStores } from '../../src/spec/application/agent-design-store';
import { buildStarterDesign } from '../../src/ideas/application/projects/build-starter-design';
import { roomSpecs, starterLayouts } from '../../src/ideas/application/projects/starter-layouts';
import { BUILT_IN_LAYOUTS } from '../../src/ideas/application/projects/built-in-layouts';
import { buildModel } from '../../src/checks/domain/build-model';
import { evaluate, RULE_PACKS } from '../../src/checks/domain/rules/rule-packs';
import { ROOM_TEMPLATES } from '../../src/ideas/domain/rooms/room-templates';
import type { DesignSpec } from '../../src/spec/domain/design-spec';

/** The gallery's rooms, as a person opens them: every one is held to the same by `npm run check:starters`. */
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
function faults(spec: DesignSpec): string[] {
  const built = buildFromSpec(spec, 'room', { offer: PLATFORM_OFFER });
  assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
  const scene = projectToScene(built.project)!;
  return roomFaults(PLATFORM_STUDIO, scene.wardrobes, evaluate(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, drawingInputOf(scene)), RULE_PACKS).findings);
}
/** A gallery room as it was before it was put right: `undo` takes away what does so. */
function before(room: keyof typeof BUILT_IN_LAYOUTS, undo: (text: string) => string): DesignSpec {
  const text = JSON.stringify(BUILT_IN_LAYOUTS[room]), old = undo(text);
  assert.notEqual(old, text, room);
  return JSON.parse(old);
}

test('a room of the gallery has doors alike, knee room under its desk, everything in reach and room to stand', () => {
  for (const room of ['home-office', 'kids-corner-room', 'under-stairs-drawers-room'] as const) assert.deepEqual(faults(BUILT_IN_LAYOUTS[room]), [], room);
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

/** A test studio's offer, its catalog, and what an assistant is answered with there. */
function studio(business: string) {
  const profile = deserializeBusinessProfile(readFileSync(new URL(`../fixtures/businesses/${business}.json`, import.meta.url), 'utf8'));
  const page = pageCatalogOf({ business, profile, assets: `/businesses/${business}/` }), offer = appSpecOffer(page), studioCtx = studioContext(page.catalog);
  const store = memoryDesignStores()({ studioCtx, business });
  const ctx = { studioCtx, business, store, origin: 'https://example.com', sketch: true, shareable: false, readyRooms: true, prices: false };
  const listed = CATALOG_TOPICS.find(topic => topic.key === 'rooms')!.items(studioCtx, page.catalog);
  /** The room an assistant gets for `id`, from wall to wall. */
  const opened = async (id: string) => {
    const { value } = await startDesign(ctx, { template: id }) as { value: { ok?: boolean; design: string } };
    assert.ok(value.ok, id);
    const { corners, walls } = createEditorMapper({ studioCtx }).projectToScene((await store.load(value.design))!.document)!.studio!;
    const inside = (axis: 'x' | 'z') => Math.round((Math.max(...corners.map(c => c[axis])) - Math.min(...corners.map(c => c[axis])) - walls[0]!.thickness) * 10) / 10;
    return { width: inside('x'), depth: inside('z') };
  };
  return { offer, listed, opened, size: (id: string) => listed.find(room => room.id === id)!['size'] };
}

test('a studio with numbers of its own opens a room as its sets lay it out, at the size it is listed with', async () => {
  const { offer, opened, size } = studio('joinery'), id = 'home-office';
  assert.equal(hasOwnNumbers(offer.studioCtx), true);
  assert.equal(hasOwnNumbers(PLATFORM_STUDIO), false, 'the gallery\'s layouts are drawn with these numbers');
  assert.equal(buildFromSpec({ ...BUILT_IN_LAYOUTS[id], name: 'As drawn' }, id, { offer }).ok, false, 'the layout is wider than this studio makes');
  const room = starterLayouts(offer, true).find(entry => entry.id === id)!, [first] = roomSpecs(room);
  assert.ok(first!.sets?.length);
  // The gallery opens the first alone (first-visit.ts), so the first is one that builds.
  assert.equal(buildFromSpec(first!, id, { offer }).ok, true);
  assert.ok(buildStarterDesign({ kind: 'room', room: id }, id, offer)?.wardrobes.length);
  assert.deepEqual(await opened(id), size(id));
  // Stood in a built-in room, and two whose layout is another size than its sets need.
  for (const other of ['walk-in-u', 'living-alcoves', 'garage-drop-room']) assert.deepEqual(await opened(other), size(other), other);
});

test('a room whose sets do not go on its walls in a studio opens as the gallery drew it', () => {
  // The room by its sets made too short for them: a studio's own sizes can do the same.
  const id = 'under-stairs-desk-room', { offer } = studio('joinery'), short = { width: 200, depth: 200, height: 240 };
  const roomTemplates = readyMadeOffer(offer.studioCtx).roomTemplates.map(entry => entry.id !== id ? entry : { ...entry, item: { ...entry.item, spec: { ...entry.item.spec, room: short } } });
  const room = starterLayouts(offer, true, roomTemplates).find(entry => entry.id === id)!;
  assert.equal(room.item.spec, BUILT_IN_LAYOUTS[id]);
});

test('every room a studio can build is listed there, one it cannot build as drawn as well', async () => {
  for (const [business, missing] of [['minimal', 'walk-in-u'], ['kitchen-studio', 'garage-tall-room'], ['joinery', 'home-office']] as const) {
    const { offer, listed, opened, size } = studio(business);
    assert.deepEqual(listed.map(room => room.id), readyMadeOffer(offer.studioCtx).roomTemplates.map(room => room.id), business);
    assert.deepEqual(await opened(missing), size(missing), `${business}: ${missing}`);
  }
});

test('where Auto design is off, a room it would plan is opened as drawn or not at all', () => {
  const { offer } = studio('joinery'), setOf = (id: string) => offer.furnitureSets.find(set => set.id === id)?.item;
  const planned = readyMadeOffer(offer.studioCtx).roomTemplates.filter(room => roomIsPlanned(room.item.spec, setOf)), without = starterLayouts(offer, false);
  assert.ok(planned.length);
  assert.ok(without.length && without.length <= readyMadeOffer(offer.studioCtx).roomTemplates.length);
  for (const room of without) for (const spec of roomSpecs(room)) assert.equal(roomIsPlanned(spec, setOf), false, room.id);
});

test('starter rooms · every room\'s own sets go on its walls, so a studio with its own sizes can start from them too', () => {
  const refused = readyMadeOffer(PLATFORM_OFFER.studioCtx).roomTemplates.flatMap(({ id, item: { spec } }) => {
    const problems: Parameters<typeof buildRoom>[2] = [], studio = spec.room && buildRoom(PLATFORM_OFFER, { ...spec, name: '' }, problems);
    const laid = studio && setEntries({ wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1, studio }, spec, PLATFORM_OFFER);
    return !laid ? [id] : 'problems' in laid ? laid.problems.map(p => id + ': ' + p.message) : [];
  });
  assert.deepEqual(refused, []);
});
