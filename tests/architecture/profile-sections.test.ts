import assert from 'node:assert/strict';
import test from 'node:test';
import { PROFILE_SECTIONS, profileSection, profileSectionRegistry } from '../../src/domain/catalog/profile-sections';
import { businessProfileSchema, PROFILE_SECTION_SCHEMAS } from '../../src/infrastructure/serialization/business-profile-codec';

test('the codec and profile sections use the same keys in registry order', () => {
  const keys = PROFILE_SECTIONS.map(section => section.key);
  assert.deepEqual(Object.keys(PROFILE_SECTION_SCHEMAS), keys);
  assert.deepEqual(Object.keys(businessProfileSchema().shape), ['schemaVersion', ...keys]);
  for (const entry of PROFILE_SECTIONS) assert.equal(profileSection(entry.key), entry);
});

test('profile section keys are unique and cannot replace profile metadata', () => {
  const section = PROFILE_SECTIONS[0];
  assert.throws(() => profileSectionRegistry([section, section]), /studio/);
  for (const key of ['schemaVersion', 'business']) {
    assert.throws(() => profileSectionRegistry([{ ...section, key }]), new RegExp(key));
  }
});

test('a malformed choice does not suppress value problems in a sibling choice', () => {
  const result = businessProfileSchema().safeParse({
    schemaVersion: 1,
    parameters: { plinthHeight: { max: 31 }, frontThickness: { min: 'thick' } },
  });
  assert.equal(result.success, false);
  assert.deepEqual(result.error?.issues.map(issue => issue.path), [
    ['parameters', 'plinthHeight', 'max'], ['parameters', 'frontThickness', 'min'],
  ]);
});
