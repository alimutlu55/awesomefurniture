import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import { PLATFORM_OFFER } from './platform-offer';
import assert from 'node:assert/strict';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { specOffer as offerUnder } from '../../src/spec/application/spec-offer';
import { readFileSync } from 'node:fs';
import { DESIGN_SPEC_VERSION } from '../../src/spec/domain/design-spec';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { createSceneDescriber } from '../../src/spec/application/describe-scene';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createDesignSpecJsonSchema, createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { STUDIO_TEMPLATES } from '../../src/design/domain/studio/studio-templates';
import { CEILING_SHAPES } from '../../src/room/domain/studio-ceiling';
import { platformStudio } from '../../src/catalogue/domain/studio-context';
import { completeProfile } from '../helpers/complete-profile';
const { describeScene } = createSceneDescriber({ studioCtx: PLATFORM_STUDIO });
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });

/** Design specs: a design described by its result, built with the editor's own commands, reported back in the
 * same terms, and stored as an ordinary project. */

const underStairs = createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({
  specVersion: 1, name: 'Under the stairs',
  room: { width: 380, depth: 115, height: 260, openings: [{ wall: 4, kind: 'door', width: 80 }] },
  ceilings: [{ wall: 1, shape: 'landing', points: [[95, 205], [185, 205], [320, 105], [380, 105]] }],
  wardrobes: [{ against: 1, fill: true, for: { short: 20, pants: 10 } }],
});

test('the photographed space under the stairs is built from its description', () => {
  const built = buildFromSpec(underStairs, 'p1', { offer: PLATFORM_OFFER });
  assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
  const { report, project } = built;
  assert.equal(project.name, 'Under the stairs');
  assert.deepEqual(report.room!.walls.map(w => w.length), [380, 115, 380, 115], 'inside lengths, as a tape reads them');
  assert.equal(report.room!.walls[3]!.openings[0]!.kind, 'door');
  assert.deepEqual(report.ceilings[0]!.points, [[95, 205], [185, 205], [320, 105], [380, 105]], 'the stairs as described');
  const w = report.wardrobes[0]!;
  assert.equal(w.against, 1);
  assert.equal(w.from, 50, 'keeps access to the door on the adjacent wall');
  assert.deepEqual([w.width, w.strips], [325, { right: 5 }], 'fills the physically available stretch: a filler strip closes it to the wall it meets');
  assert.ok(w.top.some((p, k) => k > 0 && w.top[k - 1]![0] === p[0]), 'its top steps under the landing');
  assert.equal(w.gaps.top, 0, 'fitted under the stairs');
  assert.ok(w.holds.short!.holds >= 20 && w.holds.pants!.holds >= 10, 'holds what it was planned for: ' + JSON.stringify(w.holds));
  assert.deepEqual([w.gaps.front, w.warnings], [55, []], 'the 55 cm left in front is given; it has no doors yet to need more');
});

test('a design built from a spec saves and reopens as the same design: a backend stores ordinary projects', () => {
  const built = buildFromSpec(underStairs, 'p1', { offer: PLATFORM_OFFER });
  assert.ok(built.ok);
  const reopened = projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(built.project)))!;
  assert.deepEqual(describeScene(reopened), built.report, 'the same report after saving and loading');
  const again = buildFromSpec(underStairs, 'p1', { offer: PLATFORM_OFFER });
  assert.ok(again.ok);
  assert.deepEqual(again.report, built.report, 'the same spec builds the same design');
});

test('a spec that cannot be built returns every problem with where it is, and nothing half-built', () => {
  const built = buildFromSpec(createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, room: { width: 300, depth: 200 }, ceilings: [{ wall: 9, shape: 'stairs' }], wardrobes: [{ against: 1, width: 700 }] }), 'p', { offer: PLATFORM_OFFER });
  assert.equal(built.ok, false);
  assert.deepEqual(!built.ok && built.problems.map(p => p.path), ['ceilings[0].wall']);
  const wardrobes = buildFromSpec(createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, room: { width: 300, depth: 200 }, wardrobes: [{ against: 7 }, { against: 1, width: 700 }, { against: 1, width: 250, from: 100 }] }), 'p', { offer: PLATFORM_OFFER });
  assert.equal(wardrobes.ok, false);
  assert.deepEqual(!wardrobes.ok && wardrobes.problems.map(p => p.path), ['wardrobes[0].against', 'wardrobes[1].width', 'wardrobes[2].from']);
  assert.match(!wardrobes.ok ? wardrobes.problems[0]!.message : '', /walls are 1, 2, 3, 4/);
  assert.throws(() => createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, wardrobes: [{ for: { socks: 3 } }] }), /wardrobes\.0\.for/);
  assert.throws(() => createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 2 }), /specVersion/);
});

test('without a room, wardrobes stand side by side; a placed wardrobe goes exactly where it is asked', () => {
  const loose = buildFromSpec(createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, wardrobes: [{ width: 120 }, { width: 160, height: 240 }] }), 'p', { offer: PLATFORM_OFFER });
  assert.ok(loose.ok);
  assert.deepEqual(loose.report.wardrobes.map(w => [w.width, w.height, w.against]), [[120, 230, null], [160, 240, null]]);
  const placed = buildFromSpec(createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, room: { template: 'bedroom' }, wardrobes: [{ against: 2, width: 100, from: 30 }] }), 'p', { offer: PLATFORM_OFFER });
  assert.ok(placed.ok, JSON.stringify(!placed.ok && placed.problems));
  assert.deepEqual([placed.report.wardrobes[0]!.against, placed.report.wardrobes[0]!.from, placed.report.wardrobes[0]!.width], [2, 30, 100]);
});

// Every allowed name comes from a registry: each one builds.
for (const t of STUDIO_TEMPLATES) {
  test(`spec · built-in room ${t.id} with a wardrobe on wall 1`, () => {
    const built = buildFromSpec(createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, room: { template: t.id }, wardrobes: [{ against: 1, width: 100 }] }), 'p', { offer: PLATFORM_OFFER });
    assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
    assert.equal(built.report.wardrobes[0]!.against, 1);
  });
}
for (const c of CEILING_SHAPES) {
  test(`spec · ceiling shape ${c.id} over a fitted wardrobe`, () => {
    const built = buildFromSpec(createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, room: { width: 300, depth: 250 }, ceilings: [{ wall: 1, shape: c.id }], wardrobes: [{ against: 1 }] }), 'p', { offer: PLATFORM_OFFER });
    assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
    assert.equal(built.report.ceilings[0]!.run, c.id === 'slope' ? 'across' : 'along');
  });
}

test('the published JSON Schema names every room and ceiling shape, with descriptions', () => {
  const text = JSON.stringify(createDesignSpecJsonSchema(platformStudio()));
  for (const name of [...STUDIO_TEMPLATES.map(t => t.id), ...CEILING_SHAPES.map(c => c.id)]) assert.ok(text.includes(`"${name}"`), name);
  assert.match(text, /left end/, 'fields are described for agents');
});

// ----- B23: the spec reads what a business offers ------------------------------------------------------------------

const specOffer = (business: string | null, collections: object = {}) => {
  const profile = business
    ? deserializeBusinessProfile(readFileSync(new URL(`../fixtures/businesses/${business}.json`, import.meta.url), 'utf8'))
    : completeProfile({ collections }) as never;
  const result = resolveCatalog(profile, { business: business ?? 'test', assets: `/businesses/${business}/` });
  assert.ok(result.ok, result.ok ? '' : JSON.stringify(result.problems));
  return offerUnder(result.catalog);
};
const pathsOf = (built: ReturnType<typeof buildFromSpec>) => built.ok ? [] : built.problems.map(p => p.path);

test('spec · a shape, a kind or a drawn fitting the business does not offer is refused at its path', () => {
  const minimal = specOffer('minimal');
  const attic = buildFromSpec({ specVersion: DESIGN_SPEC_VERSION, wardrobes: [{ width: 200, shape: 'attic' }] }, 's', { offer: minimal });
  assert.deepEqual(pathsOf(attic), ['wardrobes[0].shape']);
  assert.ok(!attic.ok && /Attic shape is not offered here/.test(attic.problems[0]!.message));
  assert.ok(buildFromSpec({ specVersion: DESIGN_SPEC_VERSION, wardrobes: [{ width: 200, shape: 'attic' }] }, 's', { offer: PLATFORM_OFFER }).ok, 'the platform builds it');
  const kitchen = buildFromSpec({ specVersion: DESIGN_SPEC_VERSION, wardrobes: [{ width: 200 }] }, 's', { offer: specOffer('kitchen-studio') });
  assert.deepEqual(kitchen.ok ? [] : kitchen.problems, [{ path: 'wardrobes[0]', message: 'Wardrobes are not offered here.' }]);
  const drawn = { specVersion: DESIGN_SPEC_VERSION, wardrobes: [{ width: 100, height: 220, depth: 60, layout: { fill: 'shelves', count: 4, front: 'open' } }] } as never;
  const noShelf = buildFromSpec(drawn, 's', { offer: specOffer(null, { fittings: { retired: ['shelf'] } }) });
  assert.deepEqual(noShelf.ok ? [] : noShelf.problems, [{ path: 'wardrobes[0].layout', message: 'Shelf is not offered here.' }]);
  assert.ok(buildFromSpec(drawn, 's', { offer: PLATFORM_OFFER }).ok, 'the platform builds the drawn layout');
});

test('spec · under minimal, Auto design for a spec with `for` places no trouser pull-out, basket or pull-down rail', () => {
  const spec = { specVersion: DESIGN_SPEC_VERSION, wardrobes: [{ width: 200, for: { short: 10, long: 4, pants: 10, folded: 20, shoes: 8, small: 20 } }] } as never;
  const built = buildFromSpec(spec, 's', { offer: specOffer('minimal') });
  assert.ok(built.ok, built.ok ? '' : JSON.stringify(built.problems));
  const kinds = new Set(projectToScene(built.project)!.wardrobes.flatMap(c => c.state.secs.flat().map(it => it.k as string)));
  assert.ok(kinds.size > 0);
  for (const kind of ['pants', 'basket', 'lift']) assert.ok(!kinds.has(kind), kind);
  // The planner was told the eight offered kinds.
  assert.deepEqual([...kinds].filter(kind => !specOffer('minimal').offersFitting(kind)), []);
});

test('spec · the offer is required: there is no build without one', () => {
  const spec = { specVersion: DESIGN_SPEC_VERSION, wardrobes: [{ width: 120 }] } as const;
  // @ts-expect-error buildFromSpec takes the offer it is held to; there is no fallback to the platform's.
  assert.throws(() => buildFromSpec(spec, 's'));
  // @ts-expect-error nor with other options alone.
  assert.throws(() => buildFromSpec(spec, 's', { sketch: true }));
});

test('spec · a drawn Hanging space takes the rail the business offers: no long hang, a short rail and no problem', () => {
  const noLong = specOffer(null, { fittings: { retired: ['long'] } });
  const spec = { specVersion: DESIGN_SPEC_VERSION, wardrobes: [{ width: 100, height: 240, depth: 60, layout: { fill: 'rail', front: 'open' } }] } as never;
  const built = buildFromSpec(spec, 's', { offer: noLong });
  assert.ok(built.ok, built.ok ? '' : JSON.stringify(built.problems));
  assert.deepEqual(projectToScene(built.project)!.wardrobes[0]!.state.secs[0]!.map(it => it.k), ['short']);
  const platform = buildFromSpec(spec, 's', { offer: PLATFORM_OFFER });
  assert.ok(platform.ok);
  assert.deepEqual(projectToScene(platform.project)!.wardrobes[0]!.state.secs[0]!.map(it => it.k), ['long'], 'the platform hangs a long rail there');
  // No rail offered at all: the Hanging space is a problem, at its layout.
  const noRails = buildFromSpec(spec, 's', { offer: specOffer(null, { fittings: { retired: ['long', 'short'] } }) });
  assert.deepEqual(noRails.ok ? [] : noRails.problems, [{ path: 'wardrobes[0].layout', message: 'No hanging rail is offered here.' }]);
});
