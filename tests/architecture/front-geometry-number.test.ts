import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FRONT_GEOMETRIES, type FrontGeometryDef, type FrontNumberField } from '../../src/furniture/domain/wardrobe/front-geometries';

/**
 * B20: a number added to one geometry reaches every reader with no other code: the own-item fields (and their check),
 * the profile codec, styleLabel and the 3D builder's input. The number is added here, before the collections, the codec
 * and the 3D builders are loaded, as an entry in front-geometries.ts would add it. Its own file: it changes the registry
 * for the whole process.
 */
const NIB: FrontNumberField = { kind: 'number', key: 'testNibMm', label: 'Test nib', unit: 'mm', min: 1, max: 9, step: 1, help: 'A test-only number.' };
const slatted = (FRONT_GEOMETRIES as readonly FrontGeometryDef[]).find(g => g.key === 'slatted')!;
(slatted.numbers as FrontNumberField[]).push(NIB);

const OWN = { id: 'nib', name: 'Nibbed slats', code: 'N-1', supplier: 'Acme', geometry: 'slatted', slatWidthMm: 30, gapMm: 10, slatDepthMm: 8,
  direction: 'vertical', backing: 'board', remainder: 'ends', rhythm: 'leaf', testNibMm: 4, decors: ['natural_veneer'] };

test('a test-only geometry number reaches the own-item fields, their check, the codec, styleLabel and the 3D builder', async () => {
  const { FRONT_STYLES_COLLECTION } = await import('../../src/furniture/domain/wardrobe/front-collections');
  const { resolveCatalog } = await import('../../src/setup/domain/resolve-catalog');
  const { studioContext } = await import('../../src/catalogue/domain/studio-context');
  const { deserializeBusinessProfile } = await import('../../src/setup/infrastructure/serialization/business-profile-codec');
  const { styleLabel } = await import('../../src/furniture/domain/wardrobe/made-fronts');
  const { FRONT_BUILDERS, styledFront } = await import('../../src/view-3d/presentation/front-style-geometry');
  // Loaded after the number is added: the helper reads the collections.
  const { completeProfile } = await import('../helpers/complete-profile');
  const profile = (own: Record<string, unknown>) => completeProfile({ collections: { 'front-styles': { own: [own] } } });

  // The own-item fields: shown for its geometry only.
  const field = FRONT_STYLES_COLLECTION.ownItem!.fields.find(f => f.key === 'testNibMm');
  assert.deepEqual(field?.when, { key: 'geometry', values: ['slatted'] });

  // The codec reads it, and the own style is built with it in its numbers; outside its limits, or missing, it is refused.
  const parsed = deserializeBusinessProfile(JSON.stringify(profile(OWN)));
  const resolved = resolveCatalog(parsed, { business: 'acme' });
  assert.ok(resolved.ok, JSON.stringify(!resolved.ok && resolved.problems));
  const style = studioContext(resolved.catalog).get('front-styles', 'b:acme:nib')!.item;
  assert.equal(style.numbers['testNibMm'], 4);
  const refused = (own: Record<string, unknown>) => { const r = resolveCatalog(profile(own) as never, { business: 'acme' }); return r.ok ? [] : r.problems.map(p => p.message); };
  assert.deepEqual(refused({ ...OWN, testNibMm: 12 }), ['must be between 1 and 9']);
  const { testNibMm: _, ...without } = OWN;
  assert.deepEqual(refused(without), ['is required']);
  assert.deepEqual(refused({ ...OWN, geometry: 'louvre', frameMm: 60, angleDeg: 30, slatDepthMm: undefined, direction: undefined, backing: undefined, rhythm: undefined })
    .filter(m => m.includes('louvre')), ['is not a field of a louvre geometry'], 'nor is it a field of another geometry');

  // styleLabel and the 3D builder are given it with the style's numbers.
  const seen: string[] = [], geometryLabel = slatted.label, builder = FRONT_BUILDERS.slatted, parts = builder.parts;
  (slatted as { label: FrontGeometryDef['label'] }).label = n => { seen.push(`label ${n['testNibMm']}`); return geometryLabel(n); };
  builder.parts = (outline, t, n, at) => { seen.push(`3D ${n['testNibMm']}`); return parts(outline, t, n, at); };
  try {
    assert.equal(styleLabel(style), 'Nibbed slats 30/10');
    assert.ok(styledFront([{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 80 }, { x: 0, y: 80 }], 1.8, style)?.face);
    assert.deepEqual(seen, ['label 4', '3D 4']);
  } finally {
    // Put the registry back, so a test added to this file later runs against the geometries as they are.
    (slatted as { label: FrontGeometryDef['label'] }).label = geometryLabel;
    builder.parts = parts;
    (slatted.numbers as FrontNumberField[]).splice((slatted.numbers as FrontNumberField[]).indexOf(NIB), 1);
  }
});
