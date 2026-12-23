import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import type { BusinessProfile } from '../../src/setup/domain/business-profile';
import { platformStudio } from '../../src/catalogue/domain/studio-context';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { frontsProblems } from '../../src/furniture/domain/wardrobe/front-styles';
import { businessProfileSchema } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { createFrontsSchema } from '../../src/saving/infrastructure/serialization/fronts-schema';
import { completeProfile } from '../helpers/complete-profile';

/**
 * Own hinges and own handles validation (B21): profile shape checks and `resolveCatalog` refusals.
 * Runs with no catalog installed: resolving and checking a profile read no installed catalog (B87).
 */

const GOOD_HINGE = {
  id: 'h-110',
  name: 'Atelier 110°',
  code: 'ADB-H110',
  supplier: 'Atelier du Bois',
  picture: 'asset:hardware/hinge-110.webp',
  role: 'standard',
  angleDeg: 110,
  loadKg: 5,
  softClose: 'yes',
  cupDiameterMm: 35,
  cupDepthMm: 13,
  cupRimMm: 5,
  boardMinMm: 16,
  boardMaxMm: 22,
};

const GOOD_HANDLE = {
  id: 'oak-bar',
  name: 'Atelier Oak Bar',
  code: 'ADB-HB01',
  supplier: 'Atelier du Bois',
  picture: 'asset:hardware/oak-bar.webp',
  role: 'bar',
  sizes: ['128', '160'],
  projectionMm: 25,
};

const withHinge = (hinge: Record<string, unknown>): BusinessProfile => (completeProfile({
  collections: { hinges: { own: [hinge] } },
}));

const withHandle = (handle: Record<string, unknown>): BusinessProfile => (completeProfile({
  collections: { handles: { own: [handle] } },
}));

const schema = businessProfileSchema();

function expectRefused(profile: BusinessProfile, pathPattern: RegExp, messagePattern: RegExp, label: string) {
  const parsed = schema.safeParse(profile);
  assert.equal(parsed.success, false, `${label}: profile check must refuse`);
  if (!parsed.success) {
    assert.ok(
      parsed.error.issues.some(issue => pathPattern.test(issue.path.join('.')) && messagePattern.test(issue.message)),
      `${label}: profile check issues did not match (${JSON.stringify(parsed.error.issues)})`,
    );
  }
  const resolved = resolveCatalog(profile, { business: 'acme', assets: 'https://assets.example/acme/' });
  assert.equal(resolved.ok, false, `${label}: resolveCatalog must refuse`);
  if (!resolved.ok) {
    assert.ok(
      resolved.problems.some(p => pathPattern.test(p.path) && messagePattern.test(p.message)),
      `${label}: resolveCatalog problems did not match (${JSON.stringify(resolved.problems)})`,
    );
  }
}

test('own hinge: valid concealed hinge and valid glass-role hinge resolve cleanly', () => {
  const glassHinge = {
    id: 'glass-95',
    name: 'Atelier Glass 95°',
    code: 'ADB-HG95',
    supplier: 'Atelier du Bois',
    role: 'glass',
    angleDeg: 95,
    loadKg: 3,
    softClose: 'no',
    boardMinMm: 16,
    boardMaxMm: 22,
  };
  const profile: BusinessProfile = completeProfile({
    collections: { hinges: { own: [GOOD_HINGE, glassHinge] } },
  });
  const parsed = schema.safeParse(profile);
  assert.equal(parsed.success, true, parsed.success ? '' : JSON.stringify(parsed.error.issues));
  const resolved = resolveCatalog(profile, { business: 'acme', assets: 'https://assets.example/acme/' });
  assert.equal(resolved.ok, true, resolved.ok ? '' : JSON.stringify(resolved.problems));
  if (resolved.ok) {
    const hinges = resolved.catalog.collections.get('hinges');
    const h = hinges.get('b:acme:h-110')?.item;
    assert.ok(h);
    assert.deepEqual(h.cup, { d: 35, depth: 13, fromEdge: 22.5 });
    assert.equal(h.picture, 'https://assets.example/acme/hardware/hinge-110.webp');
    assert.equal(hinges.get('b:acme:glass-95')?.item.cup, null);
  }
});

test('own hinge: refuses 45 mm cup, 2 mm rim, 15 mm deep cup on 16 mm door, glass role with cup, and 30 mm board max', () => {
  expectRefused(
    withHinge({ ...GOOD_HINGE, cupDiameterMm: 45 }),
    /cupDiameterMm$/, /26–40 mm.*concealed hinge rules/, '45 mm cup',
  );
  expectRefused(
    withHinge({ ...GOOD_HINGE, cupRimMm: 2 }),
    /cupRimMm$/, /3–7 mm.*concealed hinge rules/, '2 mm rim',
  );
  expectRefused(
    withHinge({ ...GOOD_HINGE, cupDepthMm: 15, boardMinMm: 16 }),
    /cupDepthMm$/, /at least 3 mm.*concealed hinge rules/, '15 mm deep cup on 16 mm door',
  );
  expectRefused(
    withHinge({ ...GOOD_HINGE, role: 'glass' }),
    /cupDiameterMm$/, /glass-role hinge takes no cup.*concealed hinge rules/, 'glass-role hinge with cup',
  );
  expectRefused(
    withHinge({ ...GOOD_HINGE, boardMaxMm: 30 }),
    /boardMaxMm$/, /16–28 mm.*concealed hinge rules/, '30 mm board max',
  );
  const { cupDiameterMm: _d, cupRimMm: _r, ...depthOnly } = GOOD_HINGE;
  expectRefused(
    withHinge(depthOnly),
    /cupDiameterMm$/, /give all three cup values.*concealed hinge rules/, 'partial cup (depth only)',
  );
});

test('fronts.hinges refuses a hinge whose role does not match its rule in both frontsProblems and frontsSchema', () => {
  const mismatched = { hinges: { glass: 'standard', standard: 'glass' } };
  const problems = frontsProblems(platformStudio(), mismatched, undefined);
  assert.equal(problems.length, 2, `expected 2 role mismatch problems, got ${JSON.stringify(problems)}`);
  assert.ok(problems.some(p => /glass.*standard.*role "standard", not "glass"/.test(p)));
  assert.ok(problems.some(p => /standard.*glass.*role "glass", not "standard"/.test(p)));

  const parsed = createFrontsSchema(platformStudio()).safeParse(mismatched);
  assert.equal(parsed.success, false, 'the platform\'s fronts schema must refuse mismatched hinge roles');
  if (!parsed.success) {
    assert.ok(parsed.error.issues.some(i => i.path.join('.') === 'hinges.glass' && /role "standard", not "glass"/.test(i.message)));
    assert.ok(parsed.error.issues.some(i => i.path.join('.') === 'hinges.standard' && /role "glass", not "standard"/.test(i.message)));
  }

  // Also check with an own hinge of the wrong role through a resolved catalog's StudioContext.
  const resolved = resolveCatalog(withHinge(GOOD_HINGE), { business: 'acme', assets: 'https://assets.example/acme/' });
  assert.equal(resolved.ok, true);
  if (resolved.ok) {
    const known = studioContext(resolved.catalog);
    const ownBad = { hinges: { glass: 'b:acme:h-110' } };
    assert.ok(frontsProblems(known, ownBad, undefined).some(p => /role "standard", not "glass"/.test(p)));
    const ownParsed = createFrontsSchema(known).safeParse(ownBad);
    assert.equal(ownParsed.success, false, 'createFrontsSchema must refuse own hinge with mismatched role');
  }
});

test('hinges slots: a profile leaving by-a-wall with no offered wide hinge fails naming the slot', () => {
  const profile: BusinessProfile = completeProfile({
    collections: {
      hinges: {
        allow: ['standard', 'glass', 'zero', 'corner'],
      },
    },
  });
  const resolved = resolveCatalog(profile, { business: 'acme' });
  assert.equal(resolved.ok, false, 'must refuse when by-a-wall has no offered wide hinge');
  if (!resolved.ok) {
    assert.ok(
      resolved.problems.some(p => p.path.includes('defaults.by-a-wall') && /Doors beside another cabinet/i.test(p.message)),
      `expected by-a-wall slot refusal, got ${JSON.stringify(resolved.problems)}`,
    );
  }
});

test('own handle: refuses 320 mm size on recessed role, any size on knob role, and projection on flush role', () => {
  expectRefused(
    withHandle({ ...GOOD_HANDLE, role: 'recessed', sizes: ['128', '320'], projectionMm: 0 }),
    /sizes$/, /96, 128, 160, 192.*handle rules/, '320 mm on recessed role',
  );
  expectRefused(
    withHandle({ ...GOOD_HANDLE, role: 'knob', sizes: ['128'], projectionMm: 20 }),
    /sizes$/, /takes no centre sizes.*handle rules/, 'size on knob role',
  );
  expectRefused(
    withHandle({ ...GOOD_HANDLE, role: 'recessed', sizes: ['128'], projectionMm: 10 }),
    /projectionMm$/, /0 mm projection.*handle rules/, 'projection on recessed role',
  );
});
