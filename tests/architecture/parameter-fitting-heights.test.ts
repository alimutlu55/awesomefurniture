import { constructionOf } from '../../src/catalogue/domain/make/saved-construction';
import { PLATFORM_STUDIO, withStamp } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { migrateBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-migrations';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { stampNewPiece } from '../../src/furniture/domain/catalog/stamp';
import { parameterRegistry, type ParameterAssignRejectReason } from '../../src/furniture/domain/construction/parameter-registry';
import { PARAMETERS, param, parameter, parameterRange, type ParameterKey } from '../../src/furniture/domain/construction/parameters';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { FITTING_HEIGHT_PARAMETERS, fittingHeightKeys, fittingHeightParameters } from '../../src/furniture/domain/construction/fitting-size-parameters';
import { createProject } from '../../src/design/domain/project/project';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { fittingHeightsOf } from '../../src/furniture/domain/wardrobe/fitting-size-values';
import {
  FITTINGS, HEIGHT_SET_KINDS, fitting, fittingHeightPlatformMm, hasTrait, type FittingDef, type HeightSetKind,
} from '../../src/design/domain/wardrobe/fittings';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { editorState, parameterDesigns } from '../fixtures/parameter-designs';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { completeProfile } from '../helpers/complete-profile';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';
const { sceneToProject } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });

const documentOf = (d: EditorDesign) => sceneToProject(createProject('p', 'Heights'), { activeWardrobe: 1, nextWardrobeId: 2, wardrobes: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, state: editorState(d), chosen: nothingChosen() }] });
const withHeights = (d: EditorDesign, heights: Record<string, { min?: number; max?: number }>): EditorDesign =>
  ({ ...d, construction: { ...d.construction, fittingHeightsMm: heights } } as EditorDesign);
const keysOf = (kind: HeightSetKind) => fittingHeightKeys(kind) as { min: ParameterKey; max: ParameterKey };

test('fitting heights · two parameters per kind with an Add item menu that is not an appliance', () => {
  const kinds = (FITTINGS as readonly FittingDef[]).filter(f => f.menu && !f.traits.includes('appliance')).map(f => f.key);
  assert.deepEqual(HEIGHT_SET_KINDS, kinds);
  assert.equal(HEIGHT_SET_KINDS.length, 18, 'twenty before C4 merged the cutlery and pan drawers and the open shelf, and the kitchen Shelves went; the shoe pull-out and the waste bins came after');
  assert.ok(!HEIGHT_SET_KINDS.includes('void' as never));
  assert.ok(HEIGHT_SET_KINDS.every(kind => !hasTrait(kind, 'appliance')));
  assert.equal(FITTING_HEIGHT_PARAMETERS.length, 36);
  assert.deepEqual(FITTING_HEIGHT_PARAMETERS.map(p => p.key), HEIGHT_SET_KINDS.flatMap(k => [`${k}MinHeight`, `${k}MaxHeight`]));
  // Registered together after the hand-written ones (B15's size limits follow them), lowest before highest, so a stamp that
  // takes them in order always meets a valid pair.
  const first = PARAMETERS.findIndex(p => p.key === FITTING_HEIGHT_PARAMETERS[0]!.key);
  assert.deepEqual(PARAMETERS.slice(first, first + 36).map(p => p.key), FITTING_HEIGHT_PARAMETERS.map(p => p.key));
  for (const kind of HEIGHT_SET_KINDS) {
    const def = fitting(kind)!, { min, max } = keysOf(kind);
    for (const key of [min, max]) {
      const entry = parameter(key);
      // Its heights on every kind of piece: a kitchen unit's where the entry gives them (a drawer's 10–40 cm).
      assert.deepEqual(entry.platform, fittingHeightPlatformMm(kind), key);
      assert.ok(entry.platform.min <= def.min * 10 && entry.platform.max >= def.max * 10, key);
      assert.equal(entry.unit, 'mm');
      assert.deepEqual(entry.levels, ['business', 'piece']);
      assert.equal(entry.field, false);
      assert.equal(entry.group, 'fittingHeights');
    }
    assert.equal(parameter(min).label, `${def.name}: lowest height`);
    assert.equal(parameter(max).label, `${def.name}: highest height`);
    assert.equal(parameter(min).atMost, max);
    assert.equal(parameter(max).atMost, undefined);
  }
  // A new entry with a menu brings its two (FITTINGS is a constant, so the generator is run on a copy of an entry).
  const [low, high] = fittingHeightParameters({ ...fitting('drawer')!, key: 'drawer', min: 12, max: 44, kitchen: undefined } as unknown as FittingDef & { key: 'drawer' });
  assert.deepEqual([low.key, high.key, low.platform, high.platform], ['drawerMinHeight', 'drawerMaxHeight',
    { min: 120, max: 440, step: 5 }, { min: 120, max: 440, step: 5 }]);
});

test('fitting heights · the registry and the leaf agree on every parameter design', () => {
  for (const [name, design] of Object.entries(parameterDesigns())) {
    for (const kind of HEIGHT_SET_KINDS) {
      const { min, max } = keysOf(kind);
      const applies = parameter(min).appliesTo(design, PLATFORM_STUDIO);
      assert.equal(parameter(max).appliesTo(design, PLATFORM_STUDIO), applies);
      const leaf = fittingHeightsOf(design, kind);
      const own = (design.unit !== undefined ? fitting(kind)!.kitchen?.heights : undefined) ?? fitting(kind)!;
      assert.deepEqual(leaf, { min: own.min, max: own.max }, `${name} ${kind}`);
      if (applies) assert.deepEqual([param(PLATFORM_STUDIO, design, min) / 10, param(PLATFORM_STUDIO, design, max) / 10], [leaf.min, leaf.max], `${name} ${kind}`);
    }
  }
  const wardrobe = withHeights(createInitialDesign(), { drawer: { min: 180, max: 250 } });
  assert.deepEqual(fittingHeightsOf(wardrobe, 'drawer'), { min: 18, max: 25 });
  assert.equal(param(PLATFORM_STUDIO, wardrobe, 'drawerMinHeight'), 180);
  assert.equal(param(PLATFORM_STUDIO, wardrobe, 'drawerMaxHeight'), 250);
  // A kind without height settings always reads its entry.
  assert.deepEqual(fittingHeightsOf(withHeights(wardrobe, { oven: { min: 590 } }), 'oven'), { min: 58, max: 60 });
  // A kind's heights are set where it suits (D4): a drawer's in wardrobes and kitchen units alike, a flap's in kitchen units,
  // a rail's in wardrobes and storage pieces.
  const base = createKitchenDesign(PLATFORM_STUDIO, 'base');
  assert.ok(parameter('flapMinHeight').appliesTo(base, PLATFORM_STUDIO) && !parameter('flapMinHeight').appliesTo(createInitialDesign(), PLATFORM_STUDIO));
  assert.ok(parameter('longMinHeight').appliesTo(createInitialDesign(), PLATFORM_STUDIO) && !parameter('longMinHeight').appliesTo(base, PLATFORM_STUDIO));
  assert.ok(parameter('drawerMinHeight').appliesTo(createInitialDesign(), PLATFORM_STUDIO) && parameter('drawerMinHeight').appliesTo(base, PLATFORM_STUDIO));
  assert.ok(parameter('flapMaxHeight').appliesTo(base, PLATFORM_STUDIO), 'per product, not per kitchen unit');
});

test('fitting heights · each range at the defaults is the platform, and narrows with its partner', () => {
  for (const [, design] of Object.entries(parameterDesigns())) {
    for (const entry of FITTING_HEIGHT_PARAMETERS.filter(e => e.appliesTo(design, PLATFORM_STUDIO))) {
      // The platform, held by the partner's value on this kind of piece (a kitchen shelf's highest is 60 cm).
      const leaf = fittingHeightsOf(design, entry.key.replace(/M(in|ax)Height$/, ''));
      const expected = entry.key.endsWith('MinHeight') ? { min: entry.platform.min, max: leaf.max * 10 } : { min: leaf.min * 10, max: entry.platform.max };
      assert.deepEqual(parameterRange(PLATFORM_STUDIO, design, entry.key), expected, entry.key);
    }
  }
  const narrowed = withHeights(createInitialDesign(), { drawer: { max: 250 } });
  assert.deepEqual(parameterRange(PLATFORM_STUDIO, narrowed, 'drawerMinHeight'), { min: 100, max: 250 });
  assert.deepEqual(parameterRange(PLATFORM_STUDIO, withHeights(createInitialDesign(), { drawer: { min: 180 } }), 'drawerMaxHeight'), { min: 180, max: 400 });
});

test('fitting heights · the saved record round-trips in FITTINGS order and refuses a reversed pair or an unknown kind', () => {
  const design = withHeights(createInitialDesign(), { long: { max: 1900 }, drawer: { max: 250, min: 180 } });
  assert.deepEqual(JSON.stringify(constructionOf(design).fittingHeightsMm), '{"drawer":{"min":180,"max":250},"long":{"max":1900}}');
  const text = createProjectCodec({ studioCtx: platformStudio() }).serializeProject(documentOf({ ...design, construction: constructionOf(design) }));
  assert.equal(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(text)), text);
  assert.equal(JSON.stringify(JSON.parse(text).wardrobes[0].construction.fittingHeightsMm), '{"drawer":{"min":180,"max":250},"long":{"max":1900}}');
  // A file written in another order opens in FITTINGS order, min before max.
  const reordered = JSON.parse(text);
  reordered.wardrobes[0].construction.fittingHeightsMm = { long: { max: 1900 }, drawer: { max: 250, min: 180 } };
  assert.equal(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(JSON.stringify(reordered))), text);
  const plain = createProjectCodec({ studioCtx: platformStudio() }).serializeProject(documentOf(createInitialDesign()));
  assert.ok(!plain.includes('fittingHeightsMm'));
  assert.equal(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(plain)), plain);
  const edit = (heights: unknown) => {
    const doc = JSON.parse(text);
    doc.wardrobes[0].construction.fittingHeightsMm = heights;
    return doc;
  };
  assert.doesNotThrow(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(edit({ cutlery: { min: 120 } })), 'a merged kind\'s heights join its kind\'s (merged-fittings.ts)');
  assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(edit({ drawer: { min: 300, max: 200 } })));
  assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(edit({ drawer: { min: 410 } })), 'outside the platform');
  assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(edit({ drawer: { min: 152 } })), 'off the 5 mm step');
  assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(edit({ oven: { min: 580 } })), 'an appliance');
  assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(edit({ void: { min: 100 } })), 'free space');
  assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(edit({ chest: { min: 200 } })), 'an unknown kind');
  assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(edit({ drawer: { least: 200 } })), 'an unknown side');
  // The domain keeps only what the codec accepts, and never writes into the record it was given.
  const given = { drawer: { min: 300, max: 200 }, shelf: { min: 200 } };
  assert.deepEqual(constructionOf({ construction: { fittingHeightsMm: given } as never }).fittingHeightsMm, { shelf: { min: 200 } });
  assert.deepEqual(given, { drawer: { min: 300, max: 200 }, shelf: { min: 200 } });
  assert.equal(constructionOf({ construction: { fittingHeightsMm: { drawer: { min: 300, max: 200 } } } as never }).fittingHeightsMm, undefined);
});

test('fitting heights · assign refuses outside the range and on an item that would not fit', () => {
  const wardrobe: EditorDesign = { ...createInitialDesign(), n: 2, secs: [[{ k: 'drawer', h: 22 }], [], [], [], [], []] } as EditorDesign;
  const before = structuredClone(wardrobe);
  const run = (key: ParameterKey, d: EditorDesign, value: number) => {
    let reason: ParameterAssignRejectReason | undefined, message = '';
    const updated = parameter(key).assign!(d, value, PLATFORM_STUDIO, { onReject: (r, m) => { reason = r; message = m; } });
    return { updated, reason, message };
  };
  const set = run('drawerMinHeight', wardrobe, 180);
  assert.ok(set.updated);
  assert.deepEqual(set.updated.construction?.fittingHeightsMm, { drawer: { min: 180 } });
  assert.deepEqual(wardrobe, before);
  const both = run('drawerMaxHeight', set.updated, 250).updated!;
  assert.deepEqual(both.construction?.fittingHeightsMm, { drawer: { min: 180, max: 250 } });
  assert.deepEqual(run('drawerMinHeight', both, 260), { updated: null, reason: 'outside-range', message: 'drawerMinHeight 260 mm is outside 100–250 mm' });
  assert.equal(run('drawerMaxHeight', wardrobe, 140).reason, 'outside-range');
  const tooLow = run('drawerMaxHeight', wardrobe, 200);
  assert.equal(tooLow.updated, null);
  assert.equal(tooLow.reason, 'does-not-fit');
  assert.match(tooLow.message, /drawer of 22 cm/);
  assert.equal(run('drawerMinHeight', wardrobe, 225).reason, 'does-not-fit');
  assert.ok(run('drawerMinHeight', wardrobe, 220).updated, 'an item at the new limit fits');
  assert.equal(run('flapMinHeight', createInitialDesign(), 300).updated, null, 'a kitchen height on a wardrobe');
});

test('fitting heights · a business pair whose lowest is above its highest is refused, naming both', () => {
  const resolve = (parameters: Record<string, unknown>) => resolveCatalog(completeProfile({ parameters }) as never, { business: 'probe' });
  const defaults = resolve({ drawerMinHeight: { defaults: { wardrobe: 280 } }, drawerMaxHeight: { defaults: { wardrobe: 200 } } });
  assert.ok(!defaults.ok);
  assert.ok(defaults.problems.some(p => p.path.includes('drawerMinHeight') && p.message.includes('drawerMaxHeight')), JSON.stringify(defaults.problems));
  const ranges = resolve({ drawerMinHeight: { min: 260 }, drawerMaxHeight: { max: 250 } });
  assert.ok(!ranges.ok);
  assert.ok(ranges.problems.some(p => p.path.includes('drawerMinHeight.min') && p.message.includes('drawerMaxHeight')), JSON.stringify(ranges.problems));
  const fine = resolve({ drawerMinHeight: { defaults: { wardrobe: 180 } }, drawerMaxHeight: { defaults: { wardrobe: 250 } } });
  assert.ok(fine.ok, JSON.stringify(!fine.ok && fine.problems));
  assert.ok(resolve({ drawerMinHeight: { defaults: { wardrobe: 250 } }, drawerMaxHeight: { defaults: { wardrobe: 250 } } }).ok);
});

test('fitting heights · stamping takes the lowest before the highest and reports a height an item does not fit', () => {
  const resolve = (parameters: Record<string, unknown>) => {
    const result = resolveCatalog(completeProfile({ parameters }) as never, { business: 'probe' });
    assert.ok(result.ok, JSON.stringify(!result.ok && result.problems));
    return result.catalog;
  };
  // 280 then 290: in the other order the highest (290) would be checked against the entry's lowest and the lowest (280)
  // against 290, which also passes; a pair above the entry's default always stamps both when the lowest goes first.
  for (const [min, max] of [[280, 290], [150, 160], [180, 250], [200, 200]] as const) {
    const catalog = resolve({ drawerMinHeight: { defaults: { wardrobe: min } }, drawerMaxHeight: { defaults: { wardrobe: max } } });
    const { design, skipped } = stampNewPiece(withStamp(PLATFORM_STUDIO, catalog), createInitialDesign());
    assert.deepEqual(skipped, [], `${min}–${max}`);
    // D3: each is written only where the new piece would not already read it (150 is the entry's own lowest).
    assert.deepEqual([param(PLATFORM_STUDIO, design, 'drawerMinHeight'), param(PLATFORM_STUDIO, design, 'drawerMaxHeight')], [min, max], `${min}–${max}`);
  }
  const index = (key: string) => PARAMETERS.findIndex(p => p.key === key);
  for (const kind of HEIGHT_SET_KINDS) assert.ok(index(`${kind}MinHeight`) < index(`${kind}MaxHeight`), kind);
  // A cargo pull-out fills its 74.4 cm base unit: a business highest of 60 cm is not stamped on it.
  const cargo = resolve({ cargoMaxHeight: { defaults: { kitchen: 600 } } });
  const stamped = stampNewPiece(withStamp(PLATFORM_STUDIO, cargo), createKitchenDesign(PLATFORM_STUDIO, 'base', 'cargo'));
  assert.deepEqual(stamped.skipped, [{ key: 'cargoMaxHeight', value: 600, reason: 'does-not-fit' }]);
  assert.equal(stamped.design.construction?.fittingHeightsMm, undefined);
});

test('fitting heights · a renamed fitting keeps its former keys on its generated parameters', () => {
  const renamed = fittingHeightParameters({ ...fitting('drawer')!, key: 'drawer', formerKeys: ['chest'] } as FittingDef & { key: 'drawer' });
  assert.deepEqual(renamed.map(p => p.formerKeys), [['chestMinHeight'], ['chestMaxHeight']]);
  assert.deepEqual(FITTING_HEIGHT_PARAMETERS.filter(p => p.formerKeys).map(p => p.key), []);
  const registries = { parameters: parameterRegistry(renamed).PARAMETERS };
  // Only the keys move: a migration fills in nothing (B91).
  const migrated = migrateBusinessProfile({ schemaVersion: 1, parameters: { chestMinHeight: { defaults: { wardrobe: 180 } } } }, { registries });
  assert.ok(migrated.ok);
  assert.deepEqual(migrated.value, { schemaVersion: 1, parameters: { drawerMinHeight: { defaults: { wardrobe: 180 } } } });
  assert.throws(() => parameterRegistry([...renamed, ...fittingHeightParameters({ ...fitting('shelf')!, key: 'shelf', formerKeys: ['chest'] } as FittingDef & { key: 'shelf' })]),
    /former key "chestMinHeight"/);
});
