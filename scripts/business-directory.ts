import { access, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import type { Plugin } from 'vite';
import type { BusinessPageStudio } from '../src/application/business/business-directory';
import { isValidBusinessId } from '../src/domain/business/business-host';
import { resolveCatalog } from '../src/domain/catalog/resolve-catalog';
import { checkPilotAgreement } from '../src/domain/features/features-section';
import {
  BUSINESS_ASSETS_PREFIX,
  businessAssetRelativePath,
  createFileBusinessDirectory,
  type DirectoryFile,
  type DirectoryRecord,
} from '../src/infrastructure/business/file-business-directory';
import {
  businessEditorPage,
  businessManifest,
  unavailablePage,
} from '../src/infrastructure/business/business-page';
import { parseBusinessProfile } from '../src/infrastructure/serialization/business-profile-codec';
import { publicPaths } from './marketing-site';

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

      const pilotProblems = checkPilotAgreement(record.agreement);
      if (pilotProblems.length > 0) {
        const detail = pilotProblems.map(p => `${p.path}: ${p.message}`).join('; ');
        throw new Error(`Business "${id}" (${indexPath}): ${detail}`);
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

      const resolvedStudio = resolved.catalog.studio!;
      const studio: BusinessPageStudio = {
        name: resolvedStudio.name,
        ...(resolvedStudio.logo ? { logo: resolvedStudio.logo } : {}),
        ...(resolvedStudio.accent ? { accent: resolvedStudio.accent } : {}),
      };

      builtRecords.push({
        id,
        status: record.status,
        name: record.name,
        agreement: record.agreement,
        profile: `${id}/profile.json`,
        assets: `${id}/assets/`,
        studio,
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

const ASSET_MIME: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
};

async function readDevSources(root: string): Promise<{
  readonly index: DirectoryFile;
  readonly profilePaths: ReadonlyMap<string, string>;
  readonly assetDirs: ReadonlyMap<string, string>;
}> {
  const dirs = [resolve(root, 'businesses'), resolve(root, 'tests/fixtures/businesses')];
  const businesses: DirectoryRecord[] = [];
  const profilePaths = new Map<string, string>();
  const assetDirs = new Map<string, string>();
  for (const dir of dirs) {
    const indexPath = resolve(dir, 'directory.json');
    if (!(await exists(indexPath))) continue;
    const parsed = JSON.parse(await readFile(indexPath, 'utf8')) as DirectoryFile;
    for (const record of parsed.businesses) {
      const profileKey = `${record.id}/profile.json`;
      const profileFile = resolve(dir, record.profile);
      let studio: BusinessPageStudio | undefined;
      if (record.status === 'active' && (await exists(profileFile))) {
        const profile = parseBusinessProfile(JSON.parse(await readFile(profileFile, 'utf8')));
        const resolved = resolveCatalog(profile, {
          business: record.id,
          agreement: record.agreement,
          assets: BUSINESS_ASSETS_PREFIX,
        });
        if (resolved.ok && resolved.catalog.studio) {
          studio = {
            name: resolved.catalog.studio.name,
            ...(resolved.catalog.studio.logo ? { logo: resolved.catalog.studio.logo } : {}),
            ...(resolved.catalog.studio.accent ? { accent: resolved.catalog.studio.accent } : {}),
          };
        }
      }
      businesses.push({ ...record, profile: profileKey, assets: `${record.id}/assets/`, ...(studio ? { studio } : {}) });
      profilePaths.set(profileKey, profileFile);
      assetDirs.set(record.id, resolve(dir, record.assets));
    }
  }
  return { index: { businesses }, profilePaths, assetDirs };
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
    configureServer(server) {
      const marketingPaths = new Set(publicPaths());
      server.middlewares.use(async (request, response, next) => {
        try {
          const url = new URL(request.url ?? '/', 'http://local.test');
          const path = url.pathname;
          const host = request.headers.host ?? '';
          const sources = await readDevSources(server.config.root);
          const directory = createFileBusinessDirectory({
            read: async rel => {
              if (rel === 'index.json') return JSON.stringify(sources.index);
              const file = sources.profilePaths.get(rel);
              return file && (await exists(file)) ? readFile(file, 'utf8') : null;
            },
          });
          const answer = await directory.byHost(host);

          if (answer.kind === 'platform') {
            if (path === '/_businesses' || path.startsWith('/_businesses/')
              || path === '/business-assets' || path.startsWith(BUSINESS_ASSETS_PREFIX)) {
              response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
              response.end('Not found');
              return;
            }
            next();
            return;
          }

          if (answer.kind === 'unknown') {
            response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            response.end('Not found');
            return;
          }

          if (answer.kind === 'unavailable') {
            response.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
            response.end(unavailablePage(answer.name));
            return;
          }

          const { business } = answer;
          if (path === '/api' || path.startsWith('/api/')
            || path === '/_businesses' || path.startsWith('/_businesses/')) {
            response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            response.end('Not found');
            return;
          }

          if (path === '/robots.txt') {
            response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
            response.end('User-agent: *\nDisallow: /\n');
            return;
          }

          if (path === '/manifest.json') {
            const raw = await readFile(resolve(server.config.root, 'public/manifest.json'), 'utf8');
            response.writeHead(200, { 'Content-Type': 'application/manifest+json; charset=utf-8' });
            response.end(businessManifest(raw, business.studio));
            return;
          }

          if (path.startsWith(BUSINESS_ASSETS_PREFIX)) {
            const rel = businessAssetRelativePath(path);
            const dir = sources.assetDirs.get(business.id);
            const file = rel && dir ? resolve(dir, rel) : null;
            if (!file || !dir || (!file.startsWith(dir + '/') && file !== dir) || !(await exists(file))) {
              response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
              response.end('Not found');
              return;
            }
            const bytes = await readFile(file);
            response.writeHead(200, { 'Content-Type': ASSET_MIME[extname(file).toLowerCase()] ?? 'application/octet-stream' });
            response.end(bytes);
            return;
          }

          if (path === '/' || path === '/editor' || path === '/editor/' || path === '/editor.html') {
            const raw = await readFile(resolve(server.config.root, 'editor.html'), 'utf8');
            const transformed = await server.transformIndexHtml(request.url ?? '/editor.html', raw);
            response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
            response.end(businessEditorPage(transformed, business.studio, business));
            return;
          }

          const canonical = path.endsWith('/') ? path : `${path}/`;
          if (path === '/sitemap.xml' || path === '/llms.txt' || marketingPaths.has(canonical)) {
            response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            response.end('Not found');
            return;
          }

          next();
        } catch (error) {
          next(error);
        }
      });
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
