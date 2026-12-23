import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { defineProfileSection, PROFILE_SECTIONS, profileSection, profileSectionRegistry } from '../../src/setup/domain/profile-sections';
import { z } from 'zod';
import { migrateBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-migrations';
import { businessProfileSchema, PROFILE_SECTION_SCHEMAS } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { completeProfile } from '../helpers/complete-profile';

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
  const result = businessProfileSchema().safeParse(completeProfile({
    parameters: { plinthHeight: { max: 31 }, frontThickness: { min: 'thick' } },
  }));
  assert.equal(result.success, false);
  assert.deepEqual(result.error?.issues.map(issue => issue.path), [
    ['parameters', 'plinthHeight', 'max'], ['parameters', 'frontThickness', 'min'],
  ]);
});

test('a new profile section works in the codec, migrations and catalog via its entry and schema', () => {
  const notes = defineProfileSection({
    key: 'test-notes', label: 'Notes',
    check: (choice: { text: string }) => choice.text.trim() ? [] : [{ path: 'text', message: 'must not be empty' }],
    resolve: (choice, { business }) => ({ ok: true, value: choice && Object.freeze({ text: choice.text, business }) }),
    renames: choice => {
      if (choice && typeof choice === 'object' && 'note' in choice) {
        return { value: { text: choice.note }, problems: [] };
      }
      return { value: choice, problems: [] };
    },
  });
  const sections = [...PROFILE_SECTIONS, notes] as const;
  const schema = businessProfileSchema({}, sections, {
    ...PROFILE_SECTION_SCHEMAS, 'test-notes': () => z.strictObject({ text: z.string() }),
  });
  const valid = completeProfile({ 'test-notes': { text: 'Hello' } });
  const migrated = migrateBusinessProfile(completeProfile({ 'test-notes': { note: 'Hello' } }), { sections });
  assert.ok(migrated.ok);
  assert.deepEqual(migrated.value, valid);
  const parsedProfile = schema.parse(migrated.value);
  assert.deepEqual(parsedProfile, valid);
  const result = resolveCatalog(parsedProfile, { business: 'biz', sections });
  assert.ok(result.ok);
  assert.deepEqual(result.catalog['test-notes'], { text: 'Hello', business: 'biz' });

  const invalid = { ...valid, 'test-notes': { text: ' ' } };
  const parsed = schema.safeParse(invalid);
  assert.ok(!parsed.success);
  assert.deepEqual(parsed.error.issues.map(issue => issue.path), [['test-notes', 'text']]);
  const resolved = resolveCatalog(invalid, { business: 'biz', sections });
  assert.ok(!resolved.ok);
  assert.deepEqual(resolved.problems.map(problem => problem.path), ['test-notes.text']);
});
