import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER } from './platform-offer';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createAgentApi, registerWebMcpTools } from '../../src/assistants/app/agent-api';
import { sessionAudience } from '../../src/setup/domain/features/session-audience';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { creditFeature } from '../../src/catalogue/domain/credits/credit-catalog';
import { featureOn, featuresOn, featuresPort } from '../../src/setup/domain/features/feature-on';
import { checkPilotAgreement } from '../../src/setup/domain/features/features-section';
import {
  CORE_ACTIONS, CORE_PANELS, defineFeature, FEATURES, feature, featureForEndpoint, featureRegistry,
} from '../../src/setup/domain/features/feature-registry';
import { FURNITURE } from '../../src/furniture/domain/furniture';
import { PIECE_PRESET_IDS } from '../../src/furniture/domain/piece-presets';
import { nextStep } from '../../src/design/domain/project/next-step';
import { readyMadeOffer } from '../../src/ideas/domain/ready-made-offer';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { starterDesignFromUrl, starterDesignHref, STARTER_WARDROBE_SHAPES, STARTER_WARDROBE_WIDTH } from '../../src/ideas/domain/project/starter-design';
import { designToSketch } from '../../src/furniture/domain/sketch/sketch-read';
import {
  contextualActions, furnitureMoreActionsFor, furnitureMoreFor, installationMoreActions, itemMoreActions,
  makeViewActions, makeViewActionsFor, studioMoreActions,
} from '../../src/layout/domain/pieces/contextual-actions.js';
import { businessProfileSchema, parseBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { actionKeyIssues, panelIssues, readDeclaredSurfaces } from '../../scripts/architecture/features.mjs';
import { parseSource } from '../../scripts/architecture/source.mjs';
import { completeProfile } from '../helpers/complete-profile';
const { projectToScene, sceneToProject } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());
const platformFeatures = featuresPort(platformCatalog(), 'clients');

const publicSurfaces = JSON.parse(readFileSync('tests/fixtures/public-surfaces.json', 'utf8'));

test('public catalog surfaces match the recorded public-surfaces fixture', () => {
  for (const [selection, expected] of Object.entries(publicSurfaces.contextual) as [string, { wide: unknown; compact: unknown }][]) {
    assert.deepEqual(contextualActions(selection, undefined, false), expected.wide, `${selection} wide`);
    assert.deepEqual(contextualActions(selection, undefined, true), expected.compact, `${selection} compact`);
  }

  for (const entry of publicSurfaces.roomPieces) {
    assert.deepEqual(contextualActions(entry.selection, entry.capabilities, false), entry.wide, `${entry.selection} ${entry.label} wide`);
    assert.deepEqual(contextualActions(entry.selection, entry.capabilities, true), entry.compact, `${entry.selection} ${entry.label} compact`);
  }

  for (const module of FURNITURE) {
    assert.deepEqual(furnitureMoreFor(module.key, false), publicSurfaces.furnitureMore[module.key].wide, `${module.key} more wide`);
    assert.deepEqual(furnitureMoreFor(module.key, true), publicSurfaces.furnitureMore[module.key].compact, `${module.key} more compact`);
  }

  assert.deepEqual({
    installationMore: installationMoreActions,
    itemMore: itemMoreActions,
    studioMore: studioMoreActions,
    makeView: makeViewActions,
  }, publicSurfaces.menus);

  const tools: string[] = [];
  const api = createAgentApi(PLATFORM_STUDIO, () => null, { href: 'https://example.test/' }, () => {}, () => platformFeatures);
  assert.equal(registerWebMcpTools(api, { modelContext: { registerTool: (tool: { name: string }) => tools.push(tool.name) } }, {}, platformFeatures), true);
  assert.deepEqual(tools, publicSurfaces.agentTools);

  const starterSpecs = [
    ...STARTER_WARDROBE_SHAPES.map(shape => ({ kind: 'wardrobe' as const, width: STARTER_WARDROBE_WIDTH.initial, shape })),
    { kind: 'kitchen' as const },
    ...PIECE_PRESET_IDS.map(preset => ({ kind: 'piece' as const, preset })),
  ];
  assert.deepEqual(starterSpecs.map(spec => {
    const href = starterDesignHref('en', spec);
    return { href, parsed: starterDesignFromUrl(new URL(href, 'https://example.test'), readyMadeOffer(platformPort)) };
  }), publicSurfaces.starterLinks);
});

test('every feature entry is frozen, valid, and disjoint from core actions and panels', () => {
  for (const entry of FEATURES) {
    assert.strictEqual(feature(entry.key), entry);
    assert.ok(Object.isFrozen(entry));
    assert.ok(Object.isFrozen(entry.defaultFor));
    assert.ok(Object.isFrozen(entry.surfaces));
    assert.ok(entry.label.trim().length > 0);
    assert.ok(entry.help.trim().length > 0);
    if (entry.paidAs !== undefined) assert.ok(creditFeature(entry.paidAs), entry.key);
    for (const action of entry.surfaces.actions) assert.ok(!(action in CORE_ACTIONS), `overlap on action ${action}`);
    for (const panel of entry.surfaces.panels) assert.ok(!(panel in CORE_PANELS), `overlap on panel ${panel}`);
  }
});

test('featureRegistry rejects duplicate keys, unknown or cyclic requires, and overlapping surfaces', () => {
  const a = defineFeature({ key: 'alpha', label: 'Alpha', help: 'Alpha.', defaultFor: { clients: true, staff: true }, surfaces: { actions: ['x'] } });
  const b = defineFeature({ key: 'beta', label: 'Beta', help: 'Beta.', defaultFor: { clients: true, staff: true }, surfaces: { actions: ['x'] } });
  assert.throws(() => featureRegistry([a, a]), /share a key/);
  assert.throws(() => featureRegistry([a, b]), /Surface actions:x/);
  assert.throws(() => featureRegistry([
    defineFeature({ key: 'broken', label: 'Broken', help: 'Broken.', requires: ['missing'], defaultFor: { clients: true, staff: true }, surfaces: {} }),
  ]), /unknown required feature missing/);
  assert.throws(() => featureRegistry([
    defineFeature({ key: 'one', label: 'One', help: 'One.', requires: ['two'], defaultFor: { clients: true, staff: true }, surfaces: {} }),
    defineFeature({ key: 'two', label: 'Two', help: 'Two.', requires: ['one'], defaultFor: { clients: true, staff: true }, surfaces: {} }),
  ]), /cycle/);
});

test('featureOn checks platform, appliesTo, agreement, audience and requires', () => {
  const catalog = platformCatalog();
  const wardrobe = FURNITURE.find(m => m.key === 'wardrobe')!.newDesign(PLATFORM_STUDIO);
  const kitchen = FURNITURE.find(m => m.key === 'kitchen')!.newDesign(PLATFORM_STUDIO);

  for (const audience of ['clients', 'staff'] as const) {
    const on = featuresOn(catalog, audience);
    assert.equal(on.size, FEATURES.length);
    assert.equal(featureOn(catalog, 'auto-design', audience, wardrobe), true);
    assert.equal(featureOn(catalog, 'sketch', audience, wardrobe), true);
    assert.equal(featureOn(catalog, 'auto-design', audience, kitchen), false);
    assert.equal(featureOn(catalog, 'sketch', audience, kitchen), false);
  }
  assert.equal(featureOn(catalog, 'nonexistent' as never, 'clients'), false);

  const noCredits = resolveCatalog(completeProfile({ features: { credits: { clients: false, staff: true } } }), { business: 'biz' });
  assert.ok(noCredits.ok);
  assert.equal(featureOn(noCredits.catalog, 'credits', 'clients'), false);
  assert.equal(featureOn(noCredits.catalog, 'ai-images', 'clients'), false);
  assert.equal(featureOn(noCredits.catalog, 'drawings', 'clients'), false);
  assert.equal(featureOn(noCredits.catalog, 'credits', 'staff'), true);
  assert.equal(featureOn(noCredits.catalog, 'ai-images', 'staff'), true);
  assert.equal(featureOn(noCredits.catalog, 'drawings', 'staff'), true);

  const limitedAgreement = resolveCatalog(completeProfile({
    features: { make: { clients: true, staff: true }, assembly: { clients: true, staff: true } },
  }), { business: 'biz', agreement: ['auto-design', 'sketch'] });
  assert.ok(limitedAgreement.ok);
  assert.equal(featureOn(limitedAgreement.catalog, 'make', 'clients'), false);
  assert.equal(featureOn(limitedAgreement.catalog, 'assembly', 'staff'), false);
  assert.ok(limitedAgreement.catalog.notes.some(n => n.path === 'features.make.clients'));
  assert.ok(limitedAgreement.catalog.notes.some(n => n.path === 'features.assembly.staff'));
});

test('featureOn resolves diamond dependency graphs when two requirements share a dependency', () => {
  const shared = defineFeature({ key: 'base', label: 'Base', help: 'Base.', defaultFor: { clients: true, staff: true }, surfaces: {} });
  const branch = defineFeature({ key: 'branch', label: 'Branch', help: 'Branch.', requires: ['base'], defaultFor: { clients: true, staff: true }, surfaces: {} });
  const combined = defineFeature({ key: 'combined', label: 'Combined', help: 'Combined.', requires: ['base', 'branch'], defaultFor: { clients: true, staff: true }, surfaces: {} });
  const registry = featureRegistry([shared, branch, combined]).FEATURES;

  const allOn = resolveCatalog(completeProfile({}, { features: registry }), { business: 'biz', registries: { features: registry } });
  assert.ok(allOn.ok);
  assert.equal(featureOn(allOn.catalog, 'combined', 'clients', undefined, registry), true);

  const baseOff = resolveCatalog(completeProfile({ features: { base: { clients: false } } }, { features: registry }), { business: 'biz', registries: { features: registry } });
  assert.ok(baseOff.ok);
  assert.equal(featureOn(baseOff.catalog, 'combined', 'clients', undefined, registry), false);
});

test('switching on a feature while something it requires is off is a profile problem naming both', () => {
  const result = resolveCatalog(completeProfile({
    features: { credits: { clients: false }, 'ai-images': { clients: true } },
  }), { business: 'biz' });
  assert.ok(!result.ok);
  assert.deepEqual(result.problems, [{ path: 'features.ai-images.clients', message: 'ai-images needs credits' }]);

  const parsed = businessProfileSchema().safeParse(completeProfile({
    features: { make: { staff: false }, assembly: { staff: true } },
  }));
  assert.equal(parsed.success, false);
  assert.deepEqual(parsed.error.issues.map(i => ({ path: i.path, message: i.message })), [
    { path: ['features', 'assembly', 'staff'], message: 'assembly needs make' },
  ]);
  assert.throws(() => parseBusinessProfile(completeProfile({
    features: { credits: { clients: false }, drawings: { clients: true } },
  })), /drawings needs credits/);
});

test('a test-only feature works through schema, resolveCatalog and featureOn with no other code', () => {
  const custom = defineFeature({
    key: 'custom-quote', label: 'Custom quote', help: 'Quotes.',
    defaultFor: { clients: false, staff: true },
    surfaces: { actions: ['custom-quote'] },
  });
  const registry = [...FEATURES, custom] as const;
  const parsed = businessProfileSchema({ features: registry }).parse(completeProfile({
    features: { 'custom-quote': { clients: true } },
  }, { features: registry }));
  const resolved = resolveCatalog(parsed, { business: 'biz', registries: { features: registry } });
  assert.ok(resolved.ok);
  assert.equal(featureOn(resolved.catalog, 'custom-quote', 'clients', undefined, registry), true);
  assert.equal(featureOn(resolved.catalog, 'custom-quote', 'staff', undefined, registry), true);

  const defaulted = resolveCatalog(completeProfile({}, { features: registry }), { business: 'biz', registries: { features: registry } });
  assert.ok(defaulted.ok);
  assert.equal(featureOn(defaulted.catalog, 'custom-quote', 'clients', undefined, registry), false);
  assert.equal(featureOn(defaulted.catalog, 'custom-quote', 'staff', undefined, registry), true);
});

test('every surface filters disabled features through featuresPort and the registry', () => {
  assert.equal(sessionAudience({}), 'clients');

  const resolved = resolveCatalog(completeProfile({
    features: {
      'auto-design': { clients: false },
      sketch: { clients: false },
      make: { clients: false },
      credits: { clients: false },
      studio: { clients: false },
      'design-check': { clients: false },
    },
  }), { business: 'biz' });
  assert.ok(resolved.ok);
  const port = featuresPort(resolved.catalog, 'clients');
  const allowed = (actionKey: string) => port.action(actionKey);

  const wardrobeKeys = (compact: boolean) => contextualActions('wardrobe', undefined, compact, allowed).map(([k]) => k);
  assert.deepEqual(wardrobeKeys(false), ['add-item', 'resize', 'fronts', 'handles', 'legs-top', 'open-fronts', 'more', 'undo', 'redo']);
  assert.deepEqual(wardrobeKeys(true), ['add-item', 'resize', 'fronts', 'handles', 'legs-top', 'more', 'undo', 'redo']);
  assert.ok(!(furnitureMoreFor('wardrobe', true, allowed) ?? []).some(([k]) => k === 'auto'));
  assert.deepEqual((furnitureMoreActionsFor('wardrobe', allowed) ?? []).map(([k]) => k), ['duplicate', 'reset', 'remove']);
  assert.ok(!contextualActions('wall', undefined, false, allowed).some(([k]) => k === 'more'), 'a wall has no More: Split is on its bar, Remove on the bin');

  const creditsOnlyOff = resolveCatalog(completeProfile({ features: { assembly: { clients: false }, make: { clients: true } } }), { business: 'biz' });
  assert.ok(creditsOnlyOff.ok);
  const noAssemblyPort = featuresPort(creditsOnlyOff.catalog, 'clients');
  assert.ok(!contextualActions('make', undefined, false, k => noAssemblyPort.action(k)).some(([k]) => k === 'make-assembly'));
  assert.equal(makeViewActionsFor(k => noAssemblyPort.action(k)).length, makeViewActions.length);

  const tools: string[] = [];
  const api = createAgentApi(PLATFORM_STUDIO, () => null, { href: 'https://example.test/' }, undefined, () => port);
  registerWebMcpTools(api, { modelContext: { registerTool: (tool: { name: string }) => tools.push(tool.name) } }, {}, port);
  assert.ok(!tools.includes('inspect_design'), 'inspect_design omitted from WebMCP tools');
  assert.deepEqual(api.inspect(), { ok: false, problems: [{ path: '', message: 'Design check is not available here' }] });

  const layoutSpec = {
    specVersion: 1,
    wardrobes: [{ width: 110, height: 220, depth: 60, layout: { fill: 'empty', front: 'open' } }],
  } as const;
  const refused = buildFromSpec(layoutSpec, 'preview', { offer: PLATFORM_OFFER, sketch: port.on('sketch') });
  assert.equal(refused.ok, false);
  if (!refused.ok) {
    assert.deepEqual(refused.problems, [{ path: 'wardrobes[0].layout', message: 'Sketch is not available here.' }]);
  }
  assert.equal(buildFromSpec(layoutSpec, 'preview', { offer: PLATFORM_OFFER, sketch: true }).ok, true);

  const noSteps = nextStep({ wardrobes: [{ id: 1, state: FURNITURE[0]!.newDesign(PLATFORM_STUDIO) }] } as never, () => 2, s => s === 'add-furniture');
  assert.equal(noSteps, 'add-furniture');

  const testFeature = defineFeature({
    key: 'no-duplicate', label: 'Duplicate lock', help: 'Switches duplicate.',
    defaultFor: { clients: false, staff: true },
    surfaces: { actions: ['duplicate'] },
  });
  const testRegistry = [...FEATURES, testFeature] as const;
  const customResolved = resolveCatalog(completeProfile({}, { features: testRegistry }), { business: 'biz', registries: { features: testRegistry } });
  assert.ok(customResolved.ok);
  const customPort = featuresPort(customResolved.catalog, 'clients', testRegistry);
  assert.ok(!(furnitureMoreFor('wardrobe', false, k => customPort.action(k)) ?? []).some(([k]) => k === 'duplicate'));
});

test('architecture guard fails on unclassified action keys and panels', () => {
  const declared = readDeclaredSurfaces();
  const badActions = parseSource('src/layout/domain/pieces/contextual-actions.js', "export const extra = [['invented-tool', 'Invented']];");
  assert.match(actionKeyIssues(badActions, declared.actions)[0] ?? '', /invented-tool/);

  const badHtml = '<aside id="unregistered-drawer" aria-label="Mystery"></aside>';
  assert.match(panelIssues(badHtml, [], declared.panels)[0] ?? '', /unregistered-drawer/);

  const badDialog = parseSource('src/unknown/presentation/secret-modal.ts', 'export const m = \'<div role="dialog"></div>\';');
  assert.match(panelIssues('', [badDialog], declared.panels)[0] ?? '', /secret-modal\.ts/);
});

test('business fixtures resolve client and staff feature switches accurately', () => {
  const loadFixture = (name: string) => {
    const profile = parseBusinessProfile(JSON.parse(readFileSync(`tests/fixtures/businesses/${name}.json`, 'utf8')));
    const resolved = resolveCatalog(profile, { business: name, assets: `/businesses/${name}/` });
    assert.ok(resolved.ok);
    return resolved.catalog;
  };

  const minimal = loadFixture('minimal');
  assert.equal(featureOn(minimal, 'auto-design', 'clients'), false);
  assert.equal(featureOn(minimal, 'sketch', 'clients'), false);
  // On since B81, so a client sees and sizes the walk-in room the session starts in.
  assert.equal(featureOn(minimal, 'studio', 'clients'), true);
  assert.equal(featureOn(minimal, 'studio', 'staff'), true);
  assert.equal(featureOn(minimal, 'ai-images', 'clients'), false);
  assert.equal(featureOn(minimal, 'welcome', 'clients'), false);
  assert.equal(featureOn(minimal, 'make', 'clients'), true);
  assert.equal(featureOn(minimal, 'drawings', 'clients'), true);

  const joinery = loadFixture('joinery');
  for (const key of ['make', 'assembly', 'drawings', 'ai-images'] as const) {
    assert.equal(featureOn(joinery, key, 'clients'), false, `joinery client ${key}`);
    assert.equal(featureOn(joinery, key, 'staff'), true, `joinery staff ${key}`);
  }
  assert.equal(featureOn(joinery, 'studio', 'clients'), true);

  const kitchen = loadFixture('kitchen-studio');
  for (const key of ['credits', 'ai-images', 'drawings', 'auto-design', 'sketch'] as const) {
    assert.equal(featureOn(kitchen, key, 'clients'), false, `kitchen-studio client ${key}`);
    assert.equal(featureOn(kitchen, key, 'staff'), false, `kitchen-studio staff ${key}`);
  }
});

test('designs keep switched-off feature data (room, sketch, stored revision) byte-for-byte', () => {
  const built = buildFromSpec({
    specVersion: 1,
    room: { template: 'bedroom' },
    wardrobes: [{ width: 110, height: 220, depth: 60, layout: { fill: 'empty', front: 'open' } }],
  }, 'drawn', { offer: PLATFORM_OFFER });
  assert.ok(built.ok);
  const original = createProjectCodec({ studioCtx: platformStudio() }).serializeProject(built.project);

  const minimalProfile = parseBusinessProfile(JSON.parse(readFileSync('tests/fixtures/businesses/minimal.json', 'utf8')));
  // minimal turned the room on in B81 (its sessions start in the walk-in): here it is switched off again, as a business may,
  // with the ready-made rooms that need it.
  const off = { clients: false, staff: false };
  const roomOff = { ...minimalProfile, features: { ...minimalProfile.features, studio: off, 'room-templates': off } };
  const resolved = resolveCatalog(roomOff, { business: 'minimal' });
  assert.ok(resolved.ok);
  const port = featuresPort(resolved.catalog, 'clients');
  assert.equal(port.on('sketch'), false);
  assert.equal(port.on('studio'), false);

  const reopened = createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(original);
  const scene = projectToScene(reopened);
  assert.ok(scene && scene.studio && scene.wardrobes[0]);
  assert.equal(designToSketch(PLATFORM_STUDIO, scene.wardrobes[0].state, PLATFORM_OFFER.offersFitting).ok, true);
  const resaved = createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(reopened, scene));
  assert.equal(resaved, original);
});

test('operator-granted features (price-estimates) are on for the public app and agreed only when an agreement lists them', () => {
  const pub = platformCatalog();
  assert.equal(featureOn(pub, 'price-estimates', 'clients'), true);
  assert.equal(featureOn(pub, 'price-estimates', 'staff'), true);

  const biz = resolveCatalog(completeProfile(), { business: 'biz', agreement: ['design-check', 'make'] });
  assert.ok(biz.ok);
  assert.equal(featureOn(biz.catalog, 'price-estimates', 'clients'), false);
  assert.equal(featureOn(biz.catalog, 'price-estimates', 'staff'), false);

  const granted = resolveCatalog(completeProfile(), { business: 'biz', agreement: ['design-check', 'price-estimates'] });
  assert.ok(granted.ok);
  assert.equal(granted.catalog.features.get('price-estimates').agreed, true);
  assert.equal(featureOn(granted.catalog, 'price-estimates', 'clients'), true);
  assert.equal(biz.catalog.features.get('price-estimates').agreed, false);

  // The pilot directory cannot agree it (until B61).
  assert.ok(checkPilotAgreement(['design-check', 'price-estimates'])
    .some(p => /Price estimates is granted by the operator only and cannot be agreed in the pilot directory \(B61\)/.test(p.message)));
  assert.deepEqual(checkPilotAgreement(['design-check', 'make']), []);

  const spec = { specVersion: 1, wardrobes: [{ width: 120, height: 220, depth: 60 }] } as const;
  const publicApi = createAgentApi(PLATFORM_STUDIO, () => null, { href: 'https://example.test/' }, () => {}, () => platformFeatures);
  const publicReport = publicApi.inspect(spec);
  assert.ok(publicReport && 'prices' in publicReport);
  assert.ok(publicReport.prices.length > 0);

  const bizPort = featuresPort(biz.catalog, 'clients');
  const bizApi = createAgentApi(PLATFORM_STUDIO, () => null, { href: 'https://example.test/' }, undefined, () => bizPort);
  const bizReport = bizApi.inspect(spec);
  assert.ok(bizReport && 'prices' in bizReport);
  assert.deepEqual(bizReport.prices, []);
  assert.equal(bizReport.pricesAsOf, '');

  // Agent guide and inspect_design tool description align with price-estimates (D9).
  assert.match(String(publicApi.help()), /price built yourself/);
  assert.doesNotMatch(String(bizApi.help()), /price built yourself|want the price/i);
  const bizTools: { name: string; description: string }[] = [];
  registerWebMcpTools(bizApi, { modelContext: { registerTool: (tool: { name: string; description: string }) => bizTools.push(tool) } }, {}, bizPort);
  const inspectTool = bizTools.find(t => t.name === 'inspect_design');
  assert.ok(inspectTool);
  assert.doesNotMatch(inspectTool.description, /price three ways/i);
});

test('marketing-site is granted by the operator, and since B38 a pilot may agree analytics, sharing and account (B88)', () => {
  const site = feature('marketing-site');
  assert.equal(site.operatorGrant, true);
  assert.equal(site.requiresBusinessId, undefined);
  assert.deepEqual(site.defaultFor, { clients: true, staff: true });
  assert.deepEqual(Object.values(site.surfaces).flat(), []);

  const analytics = feature('analytics');
  assert.equal(analytics.requiresBusinessId, undefined);
  assert.equal(feature('credits').requiresBusinessId, true);
  for (const key of ['sharing', 'account'] as const) assert.equal(feature(key).requiresBusinessId, undefined);
  assert.deepEqual(checkPilotAgreement(['sharing', 'account', 'analytics']), []);
  assert.deepEqual(checkPilotAgreement(['credits', 'drawings', 'ai-images']).map(p => p.message), [
    'Credits requires per-business credits (B61) and cannot be agreed yet',
    'Technical drawings requires Credits, which requires per-business credits (B61) and cannot be agreed yet',
    'AI images requires Credits, which requires per-business credits (B61) and cannot be agreed yet',
  ]);
  assert.equal(analytics.operatorGrant, undefined);
  assert.deepEqual(analytics.defaultFor, { clients: true, staff: true });
  assert.equal(featureForEndpoint('/api/analytics'), analytics);

  // The public app (no agreement) agrees both; a business agreement without them leaves them off.
  const pub = platformCatalog();
  assert.equal(pub.features.get('marketing-site').agreed, true);
  assert.equal(pub.features.get('analytics').agreed, true);
  const biz = resolveCatalog(completeProfile(), { business: 'biz', agreement: ['design-check'] });
  assert.ok(biz.ok);
  assert.equal(biz.catalog.features.get('marketing-site').agreed, false);
  assert.equal(biz.catalog.features.get('analytics').agreed, false);
  assert.equal(checkPilotAgreement(['marketing-site']).length, 1);
  assert.equal(checkPilotAgreement(['analytics']).length, 0);
});
