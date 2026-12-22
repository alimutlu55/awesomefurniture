import { PLATFORM_CATALOG, PLATFORM_STUDIO, pageCatalogOf } from '../helpers/platform-catalog';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER } from './platform-offer';
import { roomFaults } from '../helpers/room-manners';
import { buildFromSpec } from '../../src/application/spec/build-from-spec';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import { designInput } from '../../src/application/engine/engine-service';
import { CATALOG_TOPICS } from '../../src/app/agent-catalog-topics';
import { startDesign } from '../../src/app/agent-designs';
import { appSpecOffer } from '../../src/app/audience';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { memoryDesignStores } from '../../src/application/spec/agent-design-store';
import { buildStarterDesign } from '../../src/application/projects/build-starter-design';
import { roomSpecs, starterLayouts } from '../../src/application/projects/starter-layouts';
import { BUILT_IN_LAYOUTS } from '../../src/application/projects/built-in-layouts';
import { buildModel } from '../../src/domain/engine/build-model';
import { evaluate, RULE_PACKS } from '../../src/domain/engine/rules/rule-packs';
import { ROOM_TEMPLATES } from '../../src/domain/rooms/room-templates';
import type { DesignSpec } from '../../src/domain/spec/design-spec';

/** The gallery's rooms, as a person opens them: every one is held to the same by `npm run check:starters`. */
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
function faults(spec: DesignSpec): string[] {
  const built = buildFromSpec(spec, 'room', { offer: PLATFORM_OFFER });
  assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
  const scene = projectToScene(built.project)!;
  return roomFaults(PLATFORM_STUDIO, scene.wardrobes, evaluate(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, designInput(scene)), RULE_PACKS).findings);
}
/** A gallery room as it was before it was put right: `undo` takes away what does so. */
function before(room: keyof typeof BUILT_IN_LAYOUTS, undo: (text: string) => string): DesignSpec {
  const text = JSON.stringify(BUILT_IN_LAYOUTS[room]), old = undo(text);
  assert.notEqual(old, text, room);
  return JSON.parse(old);
}

test('a room of the gallery has doors alike, knee room under its desk, heights for who uses it and room to stand', () => {
  for (const room of ['home-office', 'kids-corner-room', 'under-stairs-drawers-room'] as const) assert.deepEqual(faults(BUILT_IN_LAYOUTS[room]), [], room);
});

test('uneven doors, a floor board under a desk, a rail over a child and too little room to stand are each found', () => {
  const office = faults(before('home-office', text => text.replace('{"do":"equal-doors"},', '').replace(',"floor":"open"', '')));
  assert.equal(office.length, 2);
  assert.match(office[0]!, /not equally wide/);
  assert.match(office[1]!, /section 3 is sat at/);
  const kids = faults(before('kids-corner-room', text => text.replace('"height":120', '"height":95')));
  assert.ok(kids.some(fault => /rail .* out of reach/.test(fault)), kids.join());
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

test('a studio that makes other sizes than the gallery\'s layout opens the room all the same, laid out by its sets', async () => {
  const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
  const page = pageCatalogOf({ business: 'joinery', profile, assets: '/businesses/joinery/' }), studioCtx = studioContext(page.catalog), offer = appSpecOffer(page), id = 'home-office';
  const [layout, bySets] = roomSpecs(starterLayouts(offer, true).find(room => room.id === id)!);
  assert.equal(buildFromSpec(layout!, id, { offer }).ok, false, 'the layout is wider than this studio makes');
  assert.equal(buildFromSpec(bySets!, id, { offer }).ok, true);
  assert.ok(buildStarterDesign({ kind: 'room', room: id }, id, offer)?.wardrobes.length);
  const ctx = { studioCtx, business: 'joinery', store: memoryDesignStores()({ studioCtx, business: 'joinery' }), origin: 'https://example.com', sketch: true, shareable: false, readyRooms: true, prices: false };
  assert.ok(((await startDesign(ctx, { template: id })) as { value: { ok?: boolean } }).value.ok);
});
