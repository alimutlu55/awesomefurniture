import '../helpers/install-platform';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ZodError } from 'zod';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { stampNewPiece } from '../../src/domain/catalog/stamp';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { decorCatalog, decorCode, getDecor } from '../../src/domain/materials/decor-catalog';
import { designerPalettes, offeredPalettes } from '../../src/domain/materials/designer-palettes';
import { browseMaterials, materialFilters } from '../../src/domain/materials/material-browser';
import { stocksOf } from '../../src/domain/materials/material-stocks';
import type { TargetZone } from '../../src/domain/materials/decor-types';
import { substrateOf } from '../../src/domain/engine/physics/substrate';
import { glassDecor } from '../../src/domain/sketch/sketch-design';
import { deserializeBusinessProfile, parseBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { businessCodeIssues, publicBusinessId } from '../../scripts/architecture/business-code.mjs';
import { parseSource } from '../../scripts/architecture/source.mjs';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { completeProfile } from '../helpers/complete-profile';
const platformPort = catalogPort(platformCatalog());

const DERIVED_SUFFIX = /-(worktop-38|backing-6|backsplash-12|compact-12)$/;
const ALL_ZONES: readonly TargetZone[] = ['carcass', 'fronts', 'worktop', 'backing', 'drawers', 'backsplash'];

const validOwnOak = () => ({
  id: 'custom-oak',
  name: 'Custom Oak',
  code: 'OAK-18',
  supplier: 'Atelier',
  surface: 'Matt',
  category: 'natural_veneer',
  construction: 'plywood',
  zones: ['carcass', 'fronts'],
  thicknessMm: 18,
  edgeBandMm: 1,
  edgeBandMatching: 'matching',
  edgeBanding: '1mm matching oak veneer lipping',
  grain: 'vertical',
  colour: '#b38b5d',
  texture: 'asset:textures/oak.webp',
  description: 'Atelier custom oiled oak birch plywood',
});

function codecPaths(profile: unknown): string[] {
  try {
    parseBusinessProfile(profile);
    return [];
  } catch (error) {
    assert.ok(error instanceof ZodError);
    return error.issues.map(issue => issue.path.join('.'));
  }
}

test('every derived platform id resolves with expected stock, zones, edge banding, substrate and stocksOf grouping', () => {
  const nonDerived = decorCatalog.filter(sku => !DERIVED_SUFFIX.test(sku.id));
  const derived = decorCatalog.filter(sku => DERIVED_SUFFIX.test(sku.id));

  assert.equal(new Set(nonDerived.map(decorCode)).size, nonDerived.length, 'every non-derived platform code is unique');
  assert.ok(derived.length > 0);

  for (const sku of decorCatalog) {
    assert.equal(new Set(sku.allowedZones).size, sku.allowedZones.length, `${sku.id} has no duplicate zones`);
    assert.ok(sku.edgeBand.thicknessMm >= 0 && typeof sku.edgeBand.matching === 'boolean', `${sku.id} has structured edgeBand`);
  }

  for (const sku of derived) {
    const resolved = getDecor(sku.id);
    assert.equal(resolved, sku);
    const baseId = sku.id.replace(DERIVED_SUFFIX, '');
    const panel = getDecor(baseId);
    assert.equal(decorCode(sku), decorCode(panel), `${sku.id} shares code with its panel ${baseId}`);
    assert.deepEqual(sku.pbr, panel.pbr, `${sku.id} keeps its panel appearance`);

    const grouped = stocksOf(decorCatalog, sku.id);
    assert.ok(grouped.some(item => item.id === sku.id), `stocksOf includes ${sku.id}`);
    assert.ok(grouped.some(item => item.id === panel.id), `stocksOf groups ${sku.id} with ${panel.id}`);
    for (let i = 1; i < grouped.length; i++) {
      assert.ok(grouped[i - 1]!.thicknessMm <= grouped[i]!.thicknessMm, 'stocksOf sorts by thickness');
    }

    if (sku.id.endsWith('-worktop-38')) {
      assert.equal(sku.thicknessMm, 38);
      assert.deepEqual(sku.allowedZones, ['worktop']);
      assert.ok(sku.edgeBandingSpec.length > 0);
      assert.equal(substrateOf(sku.id, sku.thicknessMm / 10).key, substrateOf(panel.id, panel.thicknessMm / 10).key);
    } else if (sku.id.endsWith('-backing-6')) {
      assert.equal(sku.thicknessMm, 6);
      assert.deepEqual(sku.allowedZones, ['backing']);
      assert.equal(sku.edgeBand.thicknessMm, 0);
      assert.equal(substrateOf(sku.id, sku.thicknessMm / 10).key, 'hdf');
    } else if (sku.id.endsWith('-backsplash-12')) {
      assert.equal(sku.thicknessMm, 12);
      assert.deepEqual(sku.allowedZones, ['backsplash']);
      assert.equal(sku.edgeBand.thicknessMm, 0);
      assert.equal(substrateOf(sku.id, sku.thicknessMm / 10).key, substrateOf(panel.id, panel.thicknessMm / 10).key);
    } else if (sku.id.endsWith('-compact-12')) {
      assert.equal(sku.thicknessMm, 12);
      assert.deepEqual(sku.allowedZones, ['worktop']);
      assert.equal(sku.edgeBand.thicknessMm, 0);
      assert.equal(sku.edgeBand.matching, false);
      assert.equal(substrateOf(sku.id, sku.thicknessMm / 10).key, 'compact');
    }
  }

  const worktops = stocksOf(decorCatalog, 'egger-h1318-st10', 'worktop');
  assert.deepEqual(worktops.map(s => s.id), ['egger-h1318-st10-worktop-38']);
  assert.deepEqual(stocksOf(decorCatalog, 'unknown-id'), []);
});

test('public app lists and palettes are unchanged through CatalogPort', () => {
  const offered = platformPort.offered('materials').map(entry => entry.item);
  assert.deepEqual(offered, decorCatalog);
  for (const zone of ALL_ZONES) {
    for (const filter of materialFilters) {
      assert.deepEqual(
        browseMaterials(offered, zone, '', filter.id),
        browseMaterials(decorCatalog, zone, '', filter.id),
        `${zone}/${filter.id}`,
      );
    }
  }
  assert.deepEqual(offeredPalettes(offered), designerPalettes);
  assert.equal(offeredPalettes(offered).length, 6);
});

test('kitchen-studio offers only its allowed materials in every zone and stamps its defaults', () => {
  const json = readFileSync(new URL('../fixtures/businesses/kitchen-studio.json', import.meta.url), 'utf8');
  const resolved = resolveCatalog(deserializeBusinessProfile(json), { business: 'kitchen-studio' });
  assert.ok(resolved.ok);
  const offered = catalogPort(resolved.catalog).offered('materials').map(entry => entry.item);
  const allowed = new Set(['egger-u708-st9', 'egger-f237-st76-worktop-38']);

  for (const zone of ALL_ZONES) {
    const listed = browseMaterials(offered, zone);
    for (const item of listed) assert.ok(allowed.has(item.id), `${zone} should only list allowed items, got ${item.id}`);
  }
  assert.deepEqual(browseMaterials(offered, 'carcass').map(s => s.id), ['egger-u708-st9']);
  assert.deepEqual(browseMaterials(offered, 'fronts').map(s => s.id), ['egger-u708-st9']);
  assert.deepEqual(browseMaterials(offered, 'worktop').map(s => s.id), ['egger-f237-st76-worktop-38']);
  assert.deepEqual(browseMaterials(offered, 'backing'), []);
  assert.deepEqual(offeredPalettes(offered), []);
  assert.equal(glassDecor('glass', offered), undefined);
  assert.equal(glassDecor('mirror', offered), undefined);

  const stamped = stampNewPiece(createKitchenDesign('base', 'drawers'), resolved.catalog).design;
  assert.equal(stamped.materials?.carcassDecorId, 'egger-u708-st9');
  assert.equal(stamped.materials?.frontDecorId, 'egger-u708-st9');
  assert.equal(stamped.materials?.worktopDecorId, 'egger-f237-st76-worktop-38');
});

test('own material profile problems are refused with their field paths in both codec and resolveCatalog', () => {
  const withOwn = (override: Record<string, unknown>) => completeProfile({
    collections: { materials: { own: [{ ...validOwnOak(), ...override }] } },
  });

  const bothCases: readonly [string, Record<string, unknown>, string, string][] = [
    ['traversal asset', { texture: 'asset:../x.webp' }, 'collections.materials.own.0.texture', 'collections.materials.own[0].texture'],
    ['URL asset', { texture: 'https://example.com/oak.webp' }, 'collections.materials.own.0.texture', 'collections.materials.own[0].texture'],
    ['empty zones', { zones: [] }, 'collections.materials.own.0.zones', 'collections.materials.own[0].zones'],
    ['duplicate zone', { zones: ['carcass', 'carcass'] }, 'collections.materials.own.0.zones.1', 'collections.materials.own[0].zones[1]'],
    ['glass in carcass', { construction: 'glass', category: 'glass_mirror', zones: ['carcass'] }, 'collections.materials.own.0.zones', 'collections.materials.own[0].zones'],
  ];

  for (const [label, override, codecPath, resolvePath] of bothCases) {
    const profile = withOwn(override);
    assert.ok(codecPaths(profile).includes(codecPath), `${label}: codec should report ${codecPath}`);
    const resolved = resolveCatalog(profile, { business: 'acme', assets: '/businesses/acme/' });
    assert.ok(!resolved.ok, `${label}: resolveCatalog should refuse`);
    assert.ok(resolved.problems.some(p => p.path === resolvePath), `${label}: resolveCatalog should report ${resolvePath}, got ${JSON.stringify(resolved.problems)}`);
  }

  // Valid asset without an assets prefix on the catalog source is refused by resolveCatalog at the asset field path.
  const withoutAssets = resolveCatalog(withOwn({}), { business: 'acme' });
  assert.ok(!withoutAssets.ok);
  assert.ok(
    withoutAssets.problems.some(p => p.path === 'collections.materials.own[0].texture'),
    `expected missing assets problem at texture path, got ${JSON.stringify(withoutAssets.problems)}`,
  );

  // Non-string or empty allow/retired entries are refused cleanly without crashing.
  const badLists = resolveCatalog(completeProfile({
    collections: { materials: { allow: [5] as unknown as string[], retired: [''] } },
  }), { business: 'acme' });
  assert.ok(!badLists.ok);
  assert.deepEqual(badLists.problems, [
    { path: 'collections.materials.allow[0]', message: 'must be a non-empty string' },
    { path: 'collections.materials.retired[0]', message: 'must be a non-empty string' },
  ]);
});

test('useInstalledItems is refused outside active-catalog.ts by the business-code guard', () => {
  const publicId = publicBusinessId();
  const snippet = "import { useInstalledItems } from './installed-items'; useInstalledItems(known);";
  assert.match(
    businessCodeIssues(parseSource('src/domain/materials/decor-catalog.ts', snippet), publicId).join('\n'),
    /Only installCatalog may call useInstalledItems/,
  );
  assert.deepEqual(
    businessCodeIssues(parseSource('src/domain/catalog/active-catalog.ts', snippet), publicId),
    [],
  );
});

test('whileResolving is refused outside registry-items.ts by the business-code guard (B87)', () => {
  const publicId = publicBusinessId();
  const snippet = "import { whileResolving } from './installed-items'; whileResolving(known, () => resolve());";
  assert.match(
    businessCodeIssues(parseSource('src/domain/catalog/resolve-catalog.ts', snippet), publicId).join('\n'),
    /Resolve with withRegistryItems \(B87\)/,
  );
  assert.deepEqual(businessCodeIssues(parseSource('src/domain/catalog/registry-items.ts', snippet), publicId), []);
});
