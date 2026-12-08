import { access, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { isValidBusinessId } from '../src/domain/business/business-host';
import { resolveCatalog } from '../src/domain/catalog/resolve-catalog';
import {
  BUSINESS_ASSETS_PREFIX,
  type DirectoryFile,
  type DirectoryRecord,
} from '../src/infrastructure/business/file-business-directory';
import { parseBusinessProfile } from '../src/infrastructure/serialization/business-profile-codec';

export const BUSINESSES_DIST_DIR = '_businesses';

export function includeFixtureBusinesses(branch = process.env.WORKERS_CI_BRANCH): boolean {
  return branch !== 'main';
}

function collectAssetRefs(value: unknown, path: string, found: { path: string; ref: string }[]): void {
  if (typeof value === 'string') {
    if (value.startsWith('asset:')) found.push({ path, ref: value });
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectAssetRefs(item, `${path}[${index}]`, found));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, inner] of Object.entries(value)) {
      collectAssetRefs(inner, path ? `${path}.${key}` : key, found);
    }
  }
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

export interface BuildBusinessDirectoryOptions {
  readonly sourceDirs: readonly string[];
  readonly outputDir: string;
}

/**
 * Validates every business profile, agreement and asset file in `sourceDirs`, then emits
 * `<outputDir>/_businesses/{index.json,<id>/profile.json,<id>/assets/**}`.
 * Throws naming the business and path on any problem so bad data fails the build.
 */
export async function buildBusinessDirectory({ sourceDirs, outputDir }: BuildBusinessDirectoryOptions): Promise<DirectoryFile> {
  const seen = new Set<string>();
  const builtRecords: DirectoryRecord[] = [];
  const staged: { id: string; rawProfile: string; sourceAssetsDir: string }[] = [];

  for (const dir of sourceDirs) {
    const indexPath = resolve(dir, 'directory.json');
    if (!(await exists(indexPath))) continue;
    const rawIndex = await readFile(indexPath, 'utf8');
    const parsedIndex = JSON.parse(rawIndex) as Partial<DirectoryFile>;
    if (!Array.isArray(parsedIndex.businesses)) {
      throw new Error(`Business directory ${indexPath}: "businesses" must be an array`);
    }

    for (const record of parsedIndex.businesses) {
      const id = record.id;
      if (typeof id !== 'string' || !isValidBusinessId(id)) {
        throw new Error(`Business directory ${indexPath}: invalid business id "${String(id)}"`);
      }
      if (seen.has(id)) {
        throw new Error(`Business "${id}" (${indexPath}): duplicate business id`);
      }
      seen.add(id);

      if (record.status !== 'active' && record.status !== 'suspended') {
        throw new Error(`Business "${id}" (${indexPath}): status must be "active" or "suspended"`);
      }
      if (typeof record.name !== 'string' || !record.name.trim()) {
        throw new Error(`Business "${id}" (${indexPath}): name is required`);
      }
      if (!Array.isArray(record.agreement) || !record.agreement.every((k: unknown) => typeof k === 'string')) {
        throw new Error(`Business "${id}" (${indexPath}): agreement must be a list of feature keys`);
      }

      const profilePath = resolve(dir, record.profile);
      if (!(await exists(profilePath))) {
        throw new Error(`Business "${id}" (${record.profile}): profile file not found`);
      }
      const rawProfile = await readFile(profilePath, 'utf8');
      let profileJson: unknown;
      try {
        profileJson = JSON.parse(rawProfile);
      } catch (error) {
        throw new Error(`Business "${id}" (${record.profile}): invalid JSON (${error instanceof Error ? error.message : String(error)})`);
      }

      let profile;
      try {
        profile = parseBusinessProfile(profileJson);
      } catch (error) {
        throw new Error(`Business "${id}" (${record.profile}): ${error instanceof Error ? error.message : String(error)}`);
      }

      if (!profile.studio?.name?.trim()) {
        throw new Error(`Business "${id}" (${record.profile}): studio.name is required for a business served by address`);
      }

      const resolved = resolveCatalog(profile, {
        business: id,
        agreement: record.agreement,
        assets: BUSINESS_ASSETS_PREFIX,
      });
      if (!resolved.ok) {
        const detail = resolved.problems.map(p => `${p.path || 'profile'}: ${p.message}`).join('; ');
        throw new Error(`Business "${id}" (${record.profile}): ${detail}`);
      }

      const assetsDir = resolve(dir, record.assets);
      const assetRefs: { path: string; ref: string }[] = [];
      collectAssetRefs(profileJson, '', assetRefs);
      for (const { path, ref } of assetRefs) {
        const rel = ref.slice('asset:'.length);
        const assetFile = resolve(assetsDir, rel);
        if (!assetFile.startsWith(assetsDir + '/') && assetFile !== assetsDir) {
          throw new Error(`Business "${id}" (${path}): asset "${ref}" escapes assets folder`);
        }
        if (!(await exists(assetFile))) {
          throw new Error(`Business "${id}" (${path}): missing asset file "${rel}" in ${record.assets}`);
        }
      }

      builtRecords.push({
        id,
        status: record.status,
        name: record.name,
        agreement: record.agreement,
        profile: `${id}/profile.json`,
        assets: `${id}/assets/`,
      });
      staged.push({ id, rawProfile, sourceAssetsDir: assetsDir });
    }
  }

  const targetRoot = resolve(outputDir, BUSINESSES_DIST_DIR);
  await mkdir(targetRoot, { recursive: true });
  const index: DirectoryFile = { businesses: builtRecords };
  await writeFile(join(targetRoot, 'index.json'), JSON.stringify(index, null, 2) + '\n');

  for (const item of staged) {
    const bizRoot = join(targetRoot, item.id);
    await mkdir(bizRoot, { recursive: true });
    await writeFile(join(bizRoot, 'profile.json'), item.rawProfile);
    if (await exists(item.sourceAssetsDir)) {
      await cp(item.sourceAssetsDir, join(bizRoot, 'assets'), { recursive: true });
    }
  }

  return index;
}

export function businessDirectory(): Plugin {
  let root = resolve('.');
  let output = resolve('dist');
  return {
    name: 'furnidraw-business-directory',
    configResolved(config) {
      root = config.root;
      output = resolve(config.root, config.build.outDir);
    },
    writeBundle: {
      sequential: true,
      order: 'post',
      async handler() {
        const sourceDirs = [resolve(root, 'businesses')];
        if (includeFixtureBusinesses()) {
          sourceDirs.push(resolve(root, 'tests/fixtures/businesses'));
        }
        await buildBusinessDirectory({ sourceDirs, outputDir: output });
      },
    },
  };
}
