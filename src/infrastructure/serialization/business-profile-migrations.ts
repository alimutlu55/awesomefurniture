import { CURRENT_PROFILE_VERSION } from '../../domain/catalog/business-profile';
import { PROFILE_SECTIONS, profileRegistries, type AnyProfileSection, type ProfileRegistries } from '../../domain/catalog/profile-sections';
import { prefixProblems } from '../../domain/catalog/profile-shape';
import type { FieldProblem } from '../../domain/construction/field-descriptors';
import { registryItems } from '../../domain/catalog/registry-items';

export { CURRENT_PROFILE_VERSION };

export interface ProfileMigration {
  readonly from: number;
  migrate(raw: Record<string, unknown>): Record<string, unknown>;
}

export const PROFILE_MIGRATIONS: readonly ProfileMigration[] = [];

interface MigrationOptions {
  readonly registries?: ProfileRegistries;
  readonly sections?: readonly AnyProfileSection[];
  readonly migrations?: readonly ProfileMigration[];
  readonly current?: number;
}

type MigrationResult =
  | { readonly ok: true; readonly value: Record<string, unknown> }
  | { readonly ok: false; readonly problems: readonly FieldProblem[]; readonly value?: Record<string, unknown> };

function isProfileObject(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw);
}

export function migrateBusinessProfile(raw: unknown, {
  registries, sections = PROFILE_SECTIONS, migrations = PROFILE_MIGRATIONS, current = CURRENT_PROFILE_VERSION,
}: MigrationOptions = {}): MigrationResult {
  const profile = isProfileObject(raw) ? raw : undefined;
  const version = profile?.['schemaVersion'];
  if (!profile || typeof version !== 'number' || !Number.isInteger(version) || version < 1 || version > current) {
    return { ok: false, problems: [{ path: 'schemaVersion', message: 'unknown profile version' }] };
  }

  // A structural migration gets a private copy, including nested values it may change.
  let value = version < current ? structuredClone(profile) : profile;
  for (let from = version; from < current; from += 1) {
    const step = migrations.find(step => step.from === from);
    if (!step) throw new Error(`Missing business profile migration from version ${from}`);
    value = step.migrate(value);
    if (value['schemaVersion'] !== from + 1) {
      throw new Error(`Business profile migration from version ${from} must produce version ${from + 1}`);
    }
  }

  const all = profileRegistries(registries);
  const context = { business: 'platform', registries: all, studioCtx: registryItems('platform', all.collections) };
  const problems: FieldProblem[] = [];
  for (const { key, renames } of sections) {
    if (!renames || !Object.hasOwn(value, key)) continue;
    const choice = value[key];
    const renamed = renames(choice, context);
    problems.push(...prefixProblems(key, renamed.problems));
    if (!Object.is(renamed.value, choice)) value = { schemaVersion: value['schemaVersion'], ...value, [key]: renamed.value };
  }

  return problems.length ? { ok: false, problems, value } : { ok: true, value };
}
