import { pieceBoards } from '../../src/furniture/domain/boards/piece-boards';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { COLLECTIONS } from '../../src/setup/domain/collections';
import { defineCollection, type AnyCollection } from '../../src/catalogue/domain/collection-registry';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog, PUBLIC_BUSINESS } from '../../src/setup/domain/platform-catalog';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { checkRetirement } from '../../src/setup/domain/retirement';
import type { BusinessProfile } from '../../src/setup/domain/business-profile';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { decorCatalog } from '../../src/catalogue/domain/materials/decor-catalog';
import type { BoardDecorSKU } from '../../src/catalogue/domain/materials/decor-types';
import { resolveMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { MATERIALS } from '../../src/catalogue/domain/materials/material-collections';
import { createProject } from '../../src/design/domain/project/project';
import { HANDLES, type HandleDef } from '../../src/catalogue/domain/wardrobe/handles';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { parameterDesigns } from '../fixtures/parameter-designs';
import { ownMaterialStock } from './own-material-stock';
import { completeProfile } from '../helpers/complete-profile';
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());

function materialsWithOwnItem(): AnyCollection {
  const base = decorCatalog[0]!;
  return defineCollection<BoardDecorSKU, 'materials'>({
    key: MATERIALS.key,
    label: MATERIALS.label,
    items: MATERIALS.items,
    idOf: MATERIALS.idOf,
    labelOf: MATERIALS.labelOf,
    ...(MATERIALS.pictureOf ? { pictureOf: MATERIALS.pictureOf } : {}),
    slots: MATERIALS.slots,
    ownItem: {
      fields: [
        { kind: 'text', key: 'name', label: 'Name', maxLength: 60 },
        { kind: 'colour', key: 'colour', label: 'Colour' },
      ],
      build: (values, id) => ({
        ...base,
        id,
        code: String(values['name']),
        name: String(values['name']),
        allowedZones: ['carcass', 'fronts'],
        pbr: { ...base.pbr, albedo: String(values['colour']) },
      }),
    },
  });
}

function withGenericOwnItem(col: AnyCollection): AnyCollection {
  if (col.key === 'materials') return materialsWithOwnItem();
  const sample = col.items()[0]!;
  const isHandle = col.key === 'handles';
  return defineCollection({
    key: col.key,
    label: col.label,
    items: col.items,
    idOf: col.idOf,
    labelOf: col.labelOf,
    ...(col.pictureOf ? { pictureOf: col.pictureOf } : {}),
    slots: col.slots,
    ownItem: {
      fields: [{ kind: 'text', key: 'name', label: 'Name', maxLength: 60 }],
      build: (values, id) => {
        if (isHandle) {
          const baseHandle = HANDLES[0]!;
          return { ...baseHandle, key: id, name: String(values['name']) } satisfies HandleDef;
        }
        const clone = { ...(sample as Record<string, unknown>) };
        if ('key' in clone) clone['key'] = id;
        if ('id' in clone) clone['id'] = id;
        if ('name' in clone) clone['name'] = String(values['name']);
        if ('label' in clone) clone['label'] = String(values['name']);
        return clone;
      },
    },
  });
}

function collectionsWithOwnMaterials(): readonly AnyCollection[] {
  return COLLECTIONS.map(c => c.key === 'materials' ? materialsWithOwnItem() : c);
}

function collectionsWithAllOwn(): readonly AnyCollection[] {
  return (COLLECTIONS as readonly AnyCollection[]).map(withGenericOwnItem);
}

const sceneOf = (state: EditorDesign): EditorScene => ({
  wardrobes: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, state, chosen: nothingChosen() }],
  activeWardrobe: 1,
  nextWardrobeId: 2,
});

const zodIssuePaths = (fn: () => unknown): string[] => {
  try { fn(); } catch (error) {
    const issues = (error as { issues?: { path: (string | number)[] }[] }).issues;
    if (issues) return issues.map(i => i.path.join('.'));
    throw error;
  }
  assert.fail('expected parse to throw');
};

test('knownItems · platformStudio is memoized and exposes every platform item', () => {
  const first = platformStudio();
  const second = platformStudio();
  assert.strictEqual(first, second);
  assert.strictEqual(first, studioContext(platformCatalog()));
  assert.equal(first.business, PUBLIC_BUSINESS);
  assert.ok(Object.isFrozen(first));
  for (const col of COLLECTIONS as readonly AnyCollection[]) {
    for (const item of col.items()) {
      const id = col.idOf(item);
      assert.equal(first.has(col.key, id), true, `${col.key}:${id} is known`);
      assert.equal(first.get(col.key, id)?.item, item, `${col.key}:${id} returns registry item`);
    }
    assert.equal(first.has(col.key, '__nonexistent__'), false);
    assert.equal(first.get(col.key, '__nonexistent__'), undefined);
  }
});

test('knownItems · includes own and retired items from a resolved catalog', () => {
  const retiredId = decorCatalog[decorCatalog.length - 1]!.id;
  const resolved = resolveCatalog(completeProfile({
    collections: {
      materials: {
        own: [{ id: 'oak', name: 'Joinery Oak', colour: '#8b6f4e' }],
        retired: [retiredId],
      },
    },
  }, { collections: collectionsWithOwnMaterials() }), { business: 'joinery', registries: { collections: collectionsWithOwnMaterials() } });
  assert.ok(resolved.ok, !resolved.ok ? JSON.stringify(resolved.problems) : '');
  const known = studioContext(resolved.catalog);
  assert.strictEqual(known, studioContext(resolved.catalog), 'memoized per catalog');
  assert.equal(known.business, 'joinery');
  assert.equal(known.has('materials', 'b:joinery:oak'), true);
  assert.equal(known.get('materials', 'b:joinery:oak')?.item.name, 'Joinery Oak');
  assert.equal(known.has('materials', retiredId), true, 'retired items remain known');
  assert.equal(resolved.catalog.collections.get('materials').isOffered(retiredId), false, 'retired items are not offered');
  assert.equal(platformStudio().has('materials', 'b:joinery:oak'), false);
});

test('catalog codec · public loads every golden design and parameterDesigns() byte for byte', () => {
  const known = platformStudio();
  const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: known });
  const { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: known });
  const goldenFiles = readdirSync('tests/fixtures/golden').filter(f => f.startsWith('design-') && f.endsWith('.json'));
  assert.ok(goldenFiles.length >= 6, 'golden design fixtures exist');
  for (const file of goldenFiles) {
    const raw = JSON.parse(readFileSync(`tests/fixtures/golden/${file}`, 'utf8')) as Partial<EditorDesign>;
    const state = { ...createEditorState(platformPort), ...raw } as EditorDesign;
    const project = sceneToProject(createProject('g', file), sceneOf(state));
    const json = serializeProject(project);
    const reopened = projectToScene(deserializeProject(json))!;
    assert.equal(serializeProject(sceneToProject(createProject('g', file), reopened)), json, `${file}: byte-for-byte round-trip`);
  }

  for (const [name, design] of Object.entries(parameterDesigns())) {
    if (name === 'wardrobe:invalid-saved') continue; // intentionally out-of-range thickness for clamping tests
    const state = { ...createEditorState(platformPort), ...design } as EditorDesign;
    const project = sceneToProject(createProject('p', name), sceneOf(state));
    const json = serializeProject(project);
    assert.equal(serializeProject(deserializeProject(json)), json, `${name}: byte-for-byte round-trip`);
  }
});

test('catalog codec · own material saves and loads under its business and is refused by public lookup with path', () => {
  const resolved = resolveCatalog(completeProfile({
    collections: {
      materials: {
        own: [{ id: 'oak', name: 'Joinery Oak', colour: '#8b6f4e' }],
      },
    },
  }, { collections: collectionsWithOwnMaterials() }), { business: 'joinery', registries: { collections: collectionsWithOwnMaterials() } });
  assert.ok(resolved.ok);
  const joineryKnown = studioContext(resolved.catalog);
  const { serializeProject, deserializeProject, parseStoredProject, parseProject } = createProjectCodec({ studioCtx: joineryKnown });

  const state = createEditorState(platformPort);
  state.materials = {
    ...state.materials!,
    carcassDecorId: 'b:joinery:oak',
    frontDecorId: 'b:joinery:oak',
  };
  const project = sceneToProject(createProject('p1', 'Joinery Wardrobe'), sceneOf(state));
  const json = serializeProject(project);
  const loaded = deserializeProject(json);
  assert.equal(loaded.wardrobes[0]!.materials?.carcassDecorId, 'b:joinery:oak');
  assert.equal(loaded.wardrobes[0]!.materials?.frontDecorId, 'b:joinery:oak');
  assert.equal(serializeProject(loaded), json);

  const stored = parseStoredProject({ document: loaded, revision: 1, updatedAt: '2026-12-08T12:00:00.000Z' });
  assert.equal(stored.document.wardrobes[0]!.materials?.carcassDecorId, 'b:joinery:oak');

  // Public lookup refuses the own material with the exact field paths.
  const paths = zodIssuePaths(() => createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(json));
  assert.ok(paths.includes('wardrobes.0.materials.carcassDecorId'), `got ${paths.join(', ')}`);
  assert.ok(paths.includes('wardrobes.0.materials.frontDecorId'), `got ${paths.join(', ')}`);

  // Zone compatibility still enforced for own materials (oak only allows carcass and fronts, not worktop).
  const wrongZone = structuredClone(loaded);
  wrongZone.wardrobes[0]!.materials!.backingDecorId = 'b:joinery:oak';
  const zonePaths = zodIssuePaths(() => parseProject(wrongZone));
  assert.ok(zonePaths.includes('wardrobes.0.materials.backingDecorId'));
});

test('catalog codec · every bound collection field accepts a test-bound own id and refuses unknown ids', () => {
  const resolved = resolveCatalog(completeProfile({
    collections: {
      materials: { own: [{ id: 'oak', name: 'Joinery Oak', colour: '#8b6f4e' }] },
      'handle-finishes': { own: [{ id: 'bronze', name: 'Aged Bronze' }] },
      'accessory-finishes': { own: [{ id: 'pewter', name: 'Pewter' }] },
      handles: { own: [{ id: 'pull', name: 'Workshop Pull' }] },
      hinges: { own: [{ id: 'soft', name: 'Workshop Hinge' }] },
      'front-styles': { own: [{ id: 'bevel', name: 'Bevel' }] },
      'front-overlays': { own: [{ id: 'semi', name: 'Semi' }] },
      'piece-presets': { own: [{ id: 'linen', name: 'Linen Press' }] },
      'kitchen-units': { own: [{ id: 'larder', name: 'Workshop Larder' }] },
    },
  }, { collections: collectionsWithAllOwn() }), { business: 'joinery', registries: { collections: collectionsWithAllOwn() } });
  assert.ok(resolved.ok, !resolved.ok ? JSON.stringify(resolved.problems) : '');
  const joinery = studioContext(resolved.catalog);
  const pub = platformStudio();

  // Wardrobe project with own materials, finishes, handle, hinge, front style, overlay, piecePreset.
  const base = sceneToProject(createProject('p', 'Own fields'), sceneOf(createEditorState(platformPort)));
  const ownWardrobe = structuredClone(base);
  Object.assign(ownWardrobe.wardrobes[0]!, {
    piecePreset: 'b:joinery:linen',
    materials: {
      ...ownWardrobe.wardrobes[0]!.materials!,
      carcassDecorId: 'b:joinery:oak',
      frontDecorId: 'b:joinery:oak',
      handleFinish: 'b:joinery:bronze',
      internalAccessoryFinish: 'b:joinery:pewter',
      handleKind: 'b:joinery:pull',
      handleSize: 128,
    },
    fronts: {
      style: 'b:joinery:bevel',
      overlay: 'b:joinery:semi',
      leaves: { '0.0': { hingeKind: 'b:joinery:soft' } },
    },
  });
  assert.equal(createProjectCodec({ studioCtx: joinery }).parseProject(ownWardrobe).wardrobes[0]!.piecePreset, 'b:joinery:linen');
  const rejectedWardrobePaths = zodIssuePaths(() => createProjectCodec({ studioCtx: pub }).parseProject(ownWardrobe));
  for (const expected of [
    'wardrobes.0.piecePreset',
    'wardrobes.0.materials.carcassDecorId',
    'wardrobes.0.materials.frontDecorId',
    'wardrobes.0.materials.handleFinish',
    'wardrobes.0.materials.internalAccessoryFinish',
    'wardrobes.0.materials.handleKind',
    'wardrobes.0.fronts.style',
    'wardrobes.0.fronts.overlay',
    'wardrobes.0.fronts.leaves.0.0.hingeKind',
  ]) {
    assert.ok(rejectedWardrobePaths.includes(expected), `public rejects ${expected}, got ${rejectedWardrobePaths.join(', ')}`);
  }

  // Kitchen project with an own unit key in `unit`: `unit` holds a platform unit (B73), so nothing builds it.
  const ownKitchen = structuredClone(base);
  Object.assign(ownKitchen.wardrobes[0]!, { product: 'kitchen', unit: 'b:joinery:larder' });
  assert.ok(zodIssuePaths(() => createProjectCodec({ studioCtx: joinery }).parseProject(ownKitchen)).includes('wardrobes.0.unit'));
  assert.ok(zodIssuePaths(() => createProjectCodec({ studioCtx: pub }).parseProject(ownKitchen)).includes('wardrobes.0.unit'));

  // Design spec with own handle kind, handle finish, front style, front overlay and hinge kind.
  const spec = {
    specVersion: 1,
    wardrobes: [{
      width: 120,
      fronts: { style: 'b:joinery:bevel', overlay: 'b:joinery:semi', leaves: { '0.0': { hingeKind: 'b:joinery:soft' } } },
      handle: { kind: 'b:joinery:pull', size: 128, finish: 'b:joinery:bronze' },
    }],
  };
  const parsedSpec = createDesignSpecCodec({ studioCtx: joinery }).parseDesignSpec(spec);
  assert.equal(parsedSpec.wardrobes?.[0]?.handle?.kind, 'b:joinery:pull');
  assert.equal(parsedSpec.wardrobes?.[0]?.handle?.finish, 'b:joinery:bronze');
  assert.throws(() => createDesignSpecCodec({ studioCtx: pub }).parseDesignSpec(spec), /wardrobes\.0\.handle\.kind/);
  assert.throws(() => createDesignSpecCodec({ studioCtx: pub }).parseDesignSpec(spec), /wardrobes\.0\.handle\.finish/);
  assert.throws(() => createDesignSpecCodec({ studioCtx: pub }).parseDesignSpec(spec), /wardrobes\.0\.fronts\.style/);
});

test('catalog codec · retired material loads, renders and appears in pieceBoards while absent from offered', () => {
  const retiredDecor = decorCatalog.find(d => d.allowedZones.includes('carcass') && d.allowedZones.includes('fronts')
    && d.id !== 'egger-h1318-st10' && d.id !== 'egger-w1100-st9')!;
  const resolved = resolveCatalog(completeProfile({
    collections: {
      materials: { retired: [retiredDecor.id] },
    },
  }), { business: 'joinery' });
  assert.ok(resolved.ok, !resolved.ok ? JSON.stringify(resolved.problems) : '');
  const materialsCol = resolved.catalog.collections.get('materials');
  assert.equal(materialsCol.isOffered(retiredDecor.id), false, 'retired material is not offered');
  assert.equal(materialsCol.isRetired(retiredDecor.id), true, 'retired material is marked retired');
  assert.equal(materialsCol.isKnown(retiredDecor.id), true, 'retired material stays known');

  const joineryKnown = studioContext(resolved.catalog);
  const { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: joineryKnown });
  const state = createEditorState(platformPort);
  state.materials = {
    ...state.materials!,
    carcassDecorId: retiredDecor.id,
    frontDecorId: retiredDecor.id,
  };
  const json = serializeProject(sceneToProject(createProject('r1', 'Retired'), sceneOf(state)));
  const loaded = deserializeProject(json);
  const reopened = projectToScene(loaded)!;
  const design = reopened.wardrobes[0]!.state;
  assert.equal(resolveMaterials(design).carcassDecorId, retiredDecor.id);
  const pieces = placePieces(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, design }] });
  const boards = pieceBoards(PLATFORM_STUDIO, pieces[0]!, pieces);
  assert.ok(boards.length > 0, 'retired material piece still produces boards');
  assert.ok(boards.some(b => b.stock === 'carcass'), 'carcass boards present');
});

test('checkRetirement · dropping a previously offered item without retiring it fails; retiring it passes', () => {
  const mat = platformCatalog().collections.get('materials');
  const requiredDefaults = [...new Set([
    mat.defaultFor('carcass', 'wardrobe'),
    mat.defaultFor('fronts', 'wardrobe'),
    mat.defaultFor('carcass', 'kitchen'),
    mat.defaultFor('fronts', 'kitchen'),
    mat.defaultFor('worktop', 'kitchen'),
  ].filter((id): id is string => id !== undefined))];
  const retiredDecor = decorCatalog.find(d => d.allowedZones.includes('carcass') && !requiredDefaults.includes(d.id))!;
  const registries = { collections: collectionsWithOwnMaterials() };

  const v1 = resolveCatalog(completeProfile({
    collections: {
      materials: {
        allow: [...requiredDefaults, retiredDecor.id],
        own: [{ id: 'oak', name: 'Joinery Oak', colour: '#8b6f4e' }],
      },
    },
  }, registries), { business: 'joinery', registries });
  assert.ok(v1.ok, !v1.ok ? JSON.stringify(v1.problems) : '');

  // Dropping both a platform item and an own item without retiring them is refused.
  const dropped = resolveCatalog(completeProfile({
    collections: {
      materials: {
        allow: requiredDefaults,
      },
    },
  }, registries), { business: 'joinery', registries });
  assert.ok(dropped.ok, !dropped.ok ? JSON.stringify(dropped.problems) : '');
  const problems = checkRetirement(v1.catalog, dropped.catalog);
  assert.equal(problems.length, 2);
  assert.ok(problems.some(p => p.collection === 'materials' && p.id === retiredDecor.id));
  assert.ok(problems.some(p => p.collection === 'materials' && p.id === 'b:joinery:oak'));

  // Retiring them instead of dropping them is allowed.
  const retired = resolveCatalog(completeProfile({
    collections: {
      materials: {
        allow: [...requiredDefaults, retiredDecor.id],
        own: [{ id: 'oak', name: 'Joinery Oak', colour: '#8b6f4e' }],
        retired: [retiredDecor.id, 'b:joinery:oak'],
      },
    },
  }, registries), { business: 'joinery', registries });
  assert.ok(retired.ok, !retired.ok ? JSON.stringify(retired.problems) : '');
  assert.deepEqual(checkRetirement(v1.catalog, retired.catalog), []);

  // Dropping an already-retired item in a subsequent version is also refused.
  const droppedRetired = checkRetirement(retired.catalog, dropped.catalog);
  assert.equal(droppedRetired.length, 2);
  assert.ok(droppedRetired.some(p => p.collection === 'materials' && p.id === retiredDecor.id));
  assert.ok(droppedRetired.some(p => p.collection === 'materials' && p.id === 'b:joinery:oak'));
});

// ----- B71: an item's values are fixed under its id. ------------------------------------------------------------------

const JOINERY_PROFILE = JSON.parse(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8')) as BusinessProfile;
const JOINERY_OAK = ownMaterialStock(JOINERY_PROFILE.collections!['materials']!.own as readonly Record<string, unknown>[], 'oak');
const OWN_HINGE = {
  id: 'h-110', name: 'Atelier 110°', code: 'ADB-H110', supplier: 'Atelier du Bois', picture: 'asset:hardware/hinge-110.webp', role: 'standard',
  angleDeg: 110, loadKg: 5, softClose: 'yes', cupDiameterMm: 35, cupDepthMm: 13, cupRimMm: 5, boardMinMm: 16, boardMaxMm: 22,
};

function resolvedVersion(profile: BusinessProfile, assets = 'https://assets.example/joinery/') {
  const resolved = resolveCatalog(profile, { business: 'joinery', assets });
  assert.ok(resolved.ok, !resolved.ok ? JSON.stringify(resolved.problems) : '');
  return resolved.catalog;
}

const withOwnMaterials = (own: readonly Record<string, unknown>[], retired?: readonly string[]) => resolvedVersion(completeProfile({
  collections: { materials: { own, ...(retired ? { retired } : {}) } },
}));

test('checkRetirement · an own material whose thickness changes under the same id is refused', () => {
  const v1 = withOwnMaterials([JOINERY_OAK]);
  const v2 = withOwnMaterials([{ ...JOINERY_OAK, thicknessMm: 22 }]);
  assert.deepEqual(checkRetirement(v1, v2), [{
    path: 'collections.materials.own',
    collection: 'materials',
    id: 'b:joinery:oak',
    message: '"b:joinery:oak" in materials changed under the same id: give the new values a new id and retire this one',
  }]);
  assert.equal(checkRetirement(v2, v1).length, 1, 'either way');
  assert.deepEqual(checkRetirement(v1, withOwnMaterials([JOINERY_OAK])), [], 'the same values built again pass');
});

test('checkRetirement · new values under a new id, with the old item kept and retired, pass', () => {
  const v1 = withOwnMaterials([JOINERY_OAK]);
  const v2 = withOwnMaterials(
    [JOINERY_OAK, { ...JOINERY_OAK, id: 'oak-22', thicknessMm: 22 }],
    ['b:joinery:oak'],
  );
  assert.deepEqual(checkRetirement(v1, v2), []);
  // Changing the retired item's values later is refused too: saved designs still read them.
  const v3 = withOwnMaterials(
    [{ ...JOINERY_OAK, thicknessMm: 25 }, { ...JOINERY_OAK, id: 'oak-22', thicknessMm: 22 }],
    ['b:joinery:oak'],
  );
  assert.deepEqual(checkRetirement(v2, v3).map(p => [p.path, p.id]), [['collections.materials.own', 'b:joinery:oak']]);
});

test('checkRetirement · renaming through labels changes no values and passes', () => {
  const v1 = resolvedVersion(completeProfile({ collections: { 'furniture-categories': { allow: ['wardrobe', 'kitchen'] } } }));
  const v2 = resolvedVersion(completeProfile({
    collections: { 'furniture-categories': { allow: ['wardrobe', 'kitchen'], labels: { wardrobe: 'Armoires' } } },
  }));
  assert.equal(v2.collections.get('furniture-categories').get('wardrobe')?.label, 'Armoires', 'the rename took');
  assert.deepEqual(checkRetirement(v1, v2), []);
});

test('checkRetirement · the joinery fixture against itself passes', () => {
  assert.deepEqual(checkRetirement(resolvedVersion(JOINERY_PROFILE), resolvedVersion(JOINERY_PROFILE)), []);
});

test('checkRetirement · an own hinge whose cup depth changes under the same id is refused', () => {
  const hinges = (hinge: Record<string, unknown>) => resolvedVersion(completeProfile({ collections: { hinges: { own: [hinge] } } }));
  const problems = checkRetirement(hinges(OWN_HINGE), hinges({ ...OWN_HINGE, cupDepthMm: 12 }));
  assert.deepEqual(problems.map(p => [p.path, p.collection, p.id]), [['collections.hinges.own', 'hinges', 'b:joinery:h-110']]);
});

test('checkRetirement · the joinery fixture under two asset hosts passes: pictures and textures are not values', () => {
  const v1 = resolvedVersion(JOINERY_PROFILE, 'https://assets.example/joinery/');
  const v2 = resolvedVersion(JOINERY_PROFILE, 'https://cdn.example/joinery/');
  const textureOf = (catalog: typeof v1) => (catalog.collections.get('materials').get('b:joinery:oak')!.item as BoardDecorSKU).pbr.textureUrl;
  assert.notEqual(textureOf(v1), textureOf(v2), 'the built items differ by their asset host');
  assert.deepEqual(checkRetirement(v1, v2), []);
});

test('checkRetirement · an own hinge whose picture changes passes; a value changed beside it is still refused', () => {
  const hinges = (hinge: Record<string, unknown>) => resolvedVersion(completeProfile({ collections: { hinges: { own: [hinge] } } }));
  const v1 = hinges(OWN_HINGE);
  assert.deepEqual(checkRetirement(v1, hinges({ ...OWN_HINGE, picture: 'asset:other.png' })), []);
  const both = checkRetirement(v1, hinges({ ...OWN_HINGE, picture: 'asset:other.png', cupDepthMm: 12 }));
  assert.deepEqual(both.map(p => [p.path, p.collection, p.id]), [['collections.hinges.own', 'hinges', 'b:joinery:h-110']]);
});
