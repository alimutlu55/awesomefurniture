import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decorCatalog, decorCode, getDecor } from '../../src/domain/materials/decor-catalog';
import { stocksOf } from '../../src/domain/materials/material-stocks';
import { substrateOf } from '../../src/domain/engine/physics/substrate';

const DERIVED_SUFFIX = /-(worktop-38|backing-6|backsplash-12|compact-12)$/;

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
      assert.equal(sku.edgeBand.thicknessMm, 1);
      assert.equal(substrateOf(sku.id, sku.thicknessMm / 10).key, substrateOf(panel.id, panel.thicknessMm / 10).key);
    } else if (sku.id.endsWith('-compact-12')) {
      assert.equal(sku.thicknessMm, 12);
      assert.deepEqual(sku.allowedZones, ['worktop']);
      assert.equal(sku.edgeBand.thicknessMm, 0);
      assert.equal(sku.edgeBand.matching, false);
      assert.equal(substrateOf(sku.id, sku.thicknessMm / 10).key, 'compact');
    }
  }

  // Zone filtering on stocksOf returns only stocks allowed in that zone.
  const worktops = stocksOf(decorCatalog, 'egger-h1318-st10', 'worktop');
  assert.deepEqual(worktops.map(s => s.id), ['egger-h1318-st10-worktop-38']);
  assert.deepEqual(stocksOf(decorCatalog, 'unknown-id'), []);
});
