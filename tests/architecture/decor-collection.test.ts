import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { collectionDecors } from '../../src/catalogue/domain/materials/decor-collection';
import { decorCatalog } from '../../src/catalogue/domain/materials/decor-catalog';
import { browseMaterials, materialFilters } from '../../src/catalogue/domain/materials/material-browser';

const readme = readFileSync(new URL('../../public/textures/decors/README.md', import.meta.url), 'utf8');

test('wider collection: every decor has its own manufacturer scan, listed with its source', () => {
  assert.ok(collectionDecors.length >= 140, `${collectionDecors.length} decors`);
  for (const sku of collectionDecors) {
    const url = sku.pbr.textureUrl ?? sku.pbr.swatchUrl;
    assert.ok(url, `${sku.id}: has a scan`);
    assert.ok(existsSync(new URL(`../../public${url}`, import.meta.url)), `${sku.id}: ${url} is in public/`);
    assert.ok(readme.includes('`' + url.split('/').pop() + '`'), `${sku.id}: the scan's source is in the README`);
    assert.match(sku.sourceUrl, /^https:\/\/www\.(egger|kronospan)\.com\//, `${sku.id}: the manufacturer's own page`);
    assert.match(sku.pbr.baseHex, /^#[0-9a-f]{6}$/);
    assert.ok(decorCatalog.some(s => s.id === sku.id), `${sku.id}: in the catalog`);
  }
});

test('wider collection: Egger structures, PerfectSense lacquers and Kronospan tiles keep their own physics', () => {
  const egger = (id: string) => collectionDecors.find(s => s.id === id)!;
  assert.equal(egger('egger-u968-pm').construction, 'lacquered_mdf');
  assert.match(egger('egger-u968-pm').aiPromptDescriptor, /PerfectSense Matt lacquer, anti-fingerprint/);
  assert.doesNotMatch(egger('egger-u968-st9').aiPromptDescriptor, /PerfectSense|anti-fingerprint/);
  assert.match(egger('egger-h1145-st10').aiPromptDescriptor, /Deepskin Rough/);
  assert.deepEqual(egger('kronospan-k107-pw').pbr.textureSizeCm, [130, 195]);
  assert.equal(egger('kronospan-k107-pw').pbr.textureGrainAxis, 'v');
  assert.ok(egger('egger-f229-st75').allowedZones.every(z => z === 'fronts'));
});

test('every wood lands in exactly one of light or dark, and each filter offers something on fronts', () => {
  const light = new Set(browseMaterials(decorCatalog, 'fronts', '', 'oak').map(s => s.id)), dark = new Set(browseMaterials(decorCatalog, 'fronts', '', 'dark').map(s => s.id));
  for (const sku of browseMaterials(decorCatalog, 'fronts').filter(s => s.category === 'wood_melamine' || s.category === 'natural_veneer'))
    assert.ok(light.has(sku.id) !== dark.has(sku.id), sku.id);
  for (const id of ['egger-h3734-st9', 'egger-h1199-st12', 'egger-h3043-st12']) assert.ok(dark.has(id), id);
  for (const id of ['egger-h1318-st10', 'egger-h3860-st9', 'kronospan-k022-sn']) assert.ok(light.has(id), id);
  for (const filter of materialFilters) assert.ok(browseMaterials(decorCatalog, 'fronts', '', filter.id).length, filter.id);
  assert.ok(browseMaterials(decorCatalog, 'fronts', 'egger st10').every(s => s.manufacturer === 'Egger' && s.surfaceStructure === 'ST10'));
});
