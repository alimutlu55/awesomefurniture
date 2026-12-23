import { access, cp, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';
import type { BusinessPageStudio, HostAnswer } from '../src/setup/application/business/business-directory';
import {
  hasHostSuffix,
  hostEntry,
  isBusinessRecordId,
  isHostName,
  isHostSuffix,
  type DevelopmentHosts,
} from '../src/setup/domain/business/business-host';
import { resolveCatalog } from '../src/setup/domain/resolve-catalog';
import { checkPilotAgreement } from '../src/setup/domain/features/features-section';
import type { FeatureKey } from '../src/setup/domain/features/feature-registry';
import {
  BUSINESS_ASSETS_PREFIX,
  businessAssetRelativePath,
  createFileBusinessDirectory,
  type DirectoryFile,
  type DirectoryRecord,
} from '../src/setup/infrastructure/business/file-business-directory';
import {
  businessEditorPage,
  businessManifest,
  unavailablePage,
  withPageEntry,
  type PageEntry,
} from '../src/setup/infrastructure/business/business-page';
import { entryRoute, ROBOTS_DISALLOW } from '../src/setup/infrastructure/business/entry-serving';
import { parseBusinessProfile } from '../src/setup/infrastructure/serialization/business-profile-codec';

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

async function isRegularFile(filePath: string): Promise<boolean> {
  try {
    return (await stat(filePath)).isFile();
  } catch {
    return false;
  }
}

function isPrivateBusinessSourcePath(pathname: string): boolean {
  let decoded: string;
  try { decoded = decodeURIComponent(pathname).toLowerCase(); } catch { return true; }
  const normalized = decoded.replaceAll('\\', '/').replace(/\/+/g, '/');
  return normalized === '/_businesses'
    || normalized.startsWith('/_businesses/')
    || normalized === '/businesses'
    || normalized.startsWith('/businesses/')
    || normalized === '/tests/fixtures/businesses'
    || normalized.startsWith('/tests/fixtures/businesses/')
    || normalized === '/dist/_businesses'
    || normalized.startsWith('/dist/_businesses/');
}

export interface SourceDirectoryFile {
  readonly businesses: readonly SourceDirectoryRecord[];
  /** The development hosts and the entry they serve (B89). Only in `businesses/directory.json`: one source directory at
   * most, never a pilot directory. A source without one serves no development host. */
  readonly development?: DevelopmentHosts | undefined;
}

export interface BuildBusinessDirectoryOptions {
  readonly sourceDirs: readonly string[];
  readonly outputDir: string;
  /** A production (`main`) build: it fails without an active marketing-site entry that lists hosts, because production
   * would otherwise answer 404 on every host (B89). */
  readonly production?: boolean | undefined;
}

/** A record as an operator writes it in a source `directory.json`, before the build normalizes it. */
export interface SourceDirectoryRecord {
  readonly id: string;
  readonly status: 'active' | 'suspended';
  readonly name: string;
  readonly agreement: readonly string[];
  readonly profile: string;
  /** The record's assets folder, relative to its directory. Optional (B86): a record without one may reference no
   * `asset:` file, nothing is copied, and `/business-assets/*` answers 404 on its host. */
  readonly assets?: string | undefined;
  /** Whether B35's pilot limits (`checkPilotAgreement`) hold this record's agreement: true unless the record says
   * `false` (B86, furnidraw's own record). Since B38 they hold only `credits` (and what requires it) and the operator
   * grants; the field stays until B61. */
  readonly pilot?: boolean | undefined;
  /** The record's own exact hosts (B89): served on these only, never on a label. Only a record with `pilot: false` may
   * list them: a pilot business is served on its label only, until B61. */
  readonly hosts?: readonly string[] | undefined;
}

/** The feature only one entry may hold: its pages are the build's (B86). */
export const MARKETING_SITE: FeatureKey = 'marketing-site';

export interface ValidatedBusiness {
  readonly record: DirectoryRecord;
  readonly rawProfile: string;
  /** The record's source assets folder, absent when the record has none. */
  readonly sourceAssetsDir?: string | undefined;
}

/** A profile's refusal as `path: message` lines, one per problem (B91: every setting it leaves out, by its path). */
function profileErrorText(error: unknown): string {
  const issues = error && typeof error === 'object' && 'issues' in error && Array.isArray(error.issues)
    ? error.issues as readonly { readonly path: readonly PropertyKey[]; readonly message: string }[] : undefined;
  if (!issues) return error instanceof Error ? error.message : String(error);
  return issues.map(issue => `${issue.path.map((part, i) => typeof part === 'number' ? `[${part}]` : `${i ? '.' : ''}${String(part)}`).join('') || 'profile'}: ${issue.message}`).join('; ');
}

/**
 * Shared loader and validator used by both `buildBusinessDirectory` and the Vite dev middleware:
 * validates the directory record, the pilot agreement limits, profile schema, `studio.name`,
 * catalog resolution, and every referenced `asset:` file.
 */
export async function loadValidatedBusiness(
  dir: string,
  indexPath: string,
  record: SourceDirectoryRecord,
): Promise<ValidatedBusiness> {
  const id = record.id;
  if (typeof id !== 'string' || !isBusinessRecordId(id)) {
    throw new Error(`Business directory ${indexPath}: invalid business id "${String(id)}"`);
  }
  if (record.status !== 'active' && record.status !== 'suspended') {
    throw new Error(`Business "${id}" (${indexPath}): status must be "active" or "suspended"`);
  }
  if (typeof record.name !== 'string' || !record.name.trim()) {
    throw new Error(`Business "${id}" (${indexPath}): name is required`);
  }
  if (!Array.isArray(record.agreement) || !record.agreement.every((k: unknown) => typeof k === 'string')) {
    throw new Error(`Business "${id}" (${indexPath}): agreement must be a list of feature keys`);
  }

  if (record.pilot !== undefined && typeof record.pilot !== 'boolean') {
    throw new Error(`Business "${id}" (${indexPath}): pilot must be true or false`);
  }
  if (record.assets !== undefined && (typeof record.assets !== 'string' || !record.assets)) {
    throw new Error(`Business "${id}" (${indexPath}): assets must be a folder path when given`);
  }
  const hosts = recordHosts(record, indexPath);

  // B35's pilot limits are a record's own: they hold unless the record says `pilot: false` (B61 lifts them for all).
  const pilotProblems = record.pilot === false ? [] : checkPilotAgreement(record.agreement as readonly FeatureKey[]);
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
    throw new Error(`Business "${id}" (${record.profile}): ${profileErrorText(error)}`);
  }

  if (!profile.studio?.name?.trim()) {
    throw new Error(`Business "${id}" (${record.profile}): studio.name is required for a business served by address`);
  }

  const resolved = resolveCatalog(profile, {
    business: id,
    agreement: record.agreement as readonly FeatureKey[],
    assets: BUSINESS_ASSETS_PREFIX,
  });
  if (!resolved.ok) {
    const detail = resolved.problems.map(p => `${p.path || 'profile'}: ${p.message}`).join('; ');
    throw new Error(`Business "${id}" (${record.profile}): ${detail}`);
  }

  const assetsDir = record.assets === undefined ? undefined : resolve(dir, record.assets);
  const assetRefs: { path: string; ref: string }[] = [];
  collectAssetRefs(profileJson, '', assetRefs);
  for (const { path, ref } of assetRefs) {
    if (assetsDir === undefined) {
      throw new Error(`Business "${id}" (${path}): asset "${ref}" but the record has no assets folder`);
    }
    const rel = ref.slice('asset:'.length);
    const assetFile = resolve(assetsDir, rel);
    if (!assetFile.startsWith(assetsDir + '/') && assetFile !== assetsDir) {
      throw new Error(`Business "${id}" (${path}): asset "${ref}" escapes assets folder`);
    }
    if (!(await isRegularFile(assetFile))) {
      throw new Error(`Business "${id}" (${path}): missing asset file "${rel}" in ${record.assets}`);
    }
  }

  const resolvedStudio = resolved.catalog.studio!;
  const studio: BusinessPageStudio = {
    name: resolvedStudio.name,
    ...(resolvedStudio.logo ? { logo: resolvedStudio.logo } : {}),
    ...(resolvedStudio.accent ? { accent: resolvedStudio.accent } : {}),
  };

  return {
    record: {
      id,
      status: record.status,
      name: record.name,
      agreement: record.agreement as readonly FeatureKey[],
      profile: `${id}/profile.json`,
      assets: `${id}/assets/`,
      studio,
      hosts,
    },
    rawProfile,
    sourceAssetsDir: assetsDir,
  };
}

/** A record's own hosts, checked one by one (B89): exact host names, none twice, and only on a record that is not a
 * pilot's. Across records and against the development mapping is `directoryHosts`'. */
function recordHosts(record: SourceDirectoryRecord, indexPath: string): readonly string[] {
  if (record.hosts === undefined) return [];
  const where = `Business "${record.id}" (${indexPath})`;
  if (!Array.isArray(record.hosts)) throw new Error(`${where}: hosts must be a list of host names`);
  if (record.pilot !== false) {
    throw new Error(`${where}: a pilot record may not list hosts: a pilot business is served on its label only, until B61`);
  }
  const seen = new Set<string>();
  for (const host of record.hosts as readonly unknown[]) {
    if (!isHostName(host)) {
      throw new Error(`${where}: "${String(host)}" is not a host name (lowercase, no scheme, port, path or wildcard)`);
    }
    if (seen.has(host)) throw new Error(`${where}: host "${host}" is listed twice`);
    seen.add(host);
  }
  return [...seen];
}

/** What the directories say about hosts (B89): each record's id, status and own hosts, and the development mapping. */
export interface DirectoryHosts {
  readonly records: readonly { readonly id: string; readonly status: string; readonly hosts: readonly string[] }[];
  readonly development?: DevelopmentHosts | undefined;
}

function developmentMapping(value: unknown, indexPath: string): DevelopmentHosts {
  const where = `Business directory ${indexPath}: development`;
  const mapping = value as Partial<Record<keyof DevelopmentHosts, unknown>> | null;
  if (!mapping || typeof mapping !== 'object' || Array.isArray(mapping)) throw new Error(`${where} must be an object`);
  if (typeof mapping.entry !== 'string') throw new Error(`${where}.entry must name a record`);
  const hosts = mapping.hosts ?? [];
  const hostSuffixes = mapping.hostSuffixes ?? [];
  if (!Array.isArray(hosts)) throw new Error(`${where}.hosts must be a list of host names`);
  if (!Array.isArray(hostSuffixes)) throw new Error(`${where}.hostSuffixes must be a list of host suffixes`);
  const seen = new Set<string>();
  for (const host of hosts as readonly unknown[]) {
    if (!isHostName(host)) throw new Error(`${where}: "${String(host)}" is not a host name`);
    if (seen.has(host)) throw new Error(`${where}: host "${host}" is listed twice`);
    seen.add(host);
  }
  for (const suffix of hostSuffixes as readonly unknown[]) {
    if (!isHostSuffix(suffix)) throw new Error(`${where}: "${String(suffix)}" is not a host suffix (a dot, then a host name)`);
    if (seen.has(suffix)) throw new Error(`${where}: suffix "${suffix}" is listed twice`);
    seen.add(suffix);
  }
  return { entry: mapping.entry, hosts: hosts as readonly string[], hostSuffixes: hostSuffixes as readonly string[] };
}

/**
 * Reads every source directory's hosts and checks them together (B89), as the build and the dev server both read them:
 * each record's own hosts (`recordHosts`), no host listed by two records, one `development` mapping at most and never in
 * a pilot directory (one that holds a pilot record: the fixtures), its entry an active record, and no development host
 * (exact, or under a development suffix) listed as a record's own. Profiles are not read: the dev server validates only
 * the record a host names.
 */
export async function directoryHosts(sourceDirs: readonly string[]): Promise<DirectoryHosts> {
  const records: { id: string; status: string; hosts: readonly string[] }[] = [];
  const owners = new Map<string, string>();
  let development: { mapping: DevelopmentHosts; indexPath: string } | undefined;
  for (const dir of sourceDirs) {
    const indexPath = resolve(dir, 'directory.json');
    if (!(await exists(indexPath))) continue;
    const parsed = JSON.parse(await readFile(indexPath, 'utf8')) as Partial<SourceDirectoryFile>;
    if (!Array.isArray(parsed.businesses)) throw new Error(`Business directory ${indexPath}: "businesses" must be an array`);
    for (const record of parsed.businesses) {
      const hosts = recordHosts(record, indexPath);
      for (const host of hosts) {
        const owner = owners.get(host);
        if (owner !== undefined) throw new Error(`Business directory: host "${host}" is listed by both ${owner} and ${record.id}`);
        owners.set(host, record.id);
      }
      records.push({ id: record.id, status: record.status, hosts });
    }
    if (parsed.development === undefined) continue;
    if (development) {
      throw new Error(`Business directory: only one source directory may map the development hosts: ${development.indexPath}, ${indexPath}`);
    }
    if (parsed.businesses.some(record => record.pilot !== false)) {
      throw new Error(`Business directory ${indexPath}: a pilot directory may not map the development hosts`);
    }
    development = { mapping: developmentMapping(parsed.development, indexPath), indexPath };
  }
  if (!development) return { records };
  const { mapping } = development;
  const entry = records.find(record => record.id === mapping.entry);
  if (!entry || entry.status !== 'active') {
    throw new Error(`Business directory ${development.indexPath}: development.entry "${mapping.entry}" names no active record`);
  }
  for (const [host, owner] of owners) {
    if (mapping.hosts.includes(host) || mapping.hostSuffixes.some(suffix => hasHostSuffix(host, suffix))) {
      throw new Error(`Business directory: "${host}" is a development host and may not be ${owner}'s own`);
    }
  }
  return { records, development: mapping };
}

/** A record as it stands in its source dir, before validation. */
interface SourceRecordAt {
  readonly dir: string;
  readonly indexPath: string;
  readonly record: SourceDirectoryRecord;
}

/**
 * The one rule for who holds the marketing site, read by the build and by the page stamp alike (B86): every record in
 * `sourceDirs` that agrees `marketing-site` counts, whatever its status; a second holder is refused, and so is a holder
 * that is not active. Returns the holder unvalidated, or undefined when no record holds it.
 */
async function marketingSiteHolder(sourceDirs: readonly string[]): Promise<SourceRecordAt | undefined> {
  const holders: SourceRecordAt[] = [];
  for (const dir of sourceDirs) {
    const indexPath = resolve(dir, 'directory.json');
    if (!(await exists(indexPath))) continue;
    const parsed = JSON.parse(await readFile(indexPath, 'utf8')) as Partial<SourceDirectoryFile>;
    if (!Array.isArray(parsed.businesses)) continue;
    for (const record of parsed.businesses) {
      if (Array.isArray(record.agreement) && record.agreement.includes(MARKETING_SITE)) holders.push({ dir, indexPath, record });
    }
  }
  if (holders.length > 1) {
    throw new Error(`Business directory: only one entry may hold the marketing site: ${holders.map(h => String(h.record.id)).join(', ')}`);
  }
  const [holder] = holders;
  if (holder && holder.record.status !== 'active') {
    throw new Error(`Business directory: the marketing site's entry must be active: ${String(holder.record.id)}`);
  }
  return holder;
}

/** The record in `sourceDirs` that holds the marketing site (`marketingSiteHolder`), validated as the build validates it,
 * or undefined when no record holds it. */
export async function marketingSiteEntry(sourceDirs: readonly string[]): Promise<ValidatedBusiness | undefined> {
  const holder = await marketingSiteHolder(sourceDirs);
  return holder && loadValidatedBusiness(holder.dir, holder.indexPath, holder.record);
}

/** The page entry of the record that holds the marketing site in `sourceDirs`: what every page the build and the dev
 * server make carries in `#fd-business` (B86). Throws when no record holds it. */
export async function marketingSitePageEntry(sourceDirs: readonly string[]): Promise<PageEntry> {
  const validated = await marketingSiteEntry(sourceDirs);
  if (!validated) throw new Error('Business directory: no entry holds the marketing site, so the pages have no studio entry');
  return {
    id: validated.record.id,
    agreement: validated.record.agreement,
    assets: BUSINESS_ASSETS_PREFIX,
    profile: validated.rawProfile,
  };
}

/**
 * Validates every business profile, agreement and asset file in `sourceDirs`, then emits
 * `<outputDir>/_businesses/{index.json,<id>/profile.json,<id>/assets/**}`.
 * Throws naming the business and path on any problem so bad data fails the build.
 */
export async function buildBusinessDirectory({ sourceDirs, outputDir, production = false }: BuildBusinessDirectoryOptions): Promise<DirectoryFile> {
  const seen = new Set<string>();
  const builtRecords: DirectoryRecord[] = [];
  const staged: ValidatedBusiness[] = [];
  const failures: string[] = [];
  // Who holds the marketing site: the same rule the page stamp reads (one holder at most, and active).
  const site = await marketingSiteHolder(sourceDirs);
  if (production && !(Array.isArray(site?.record.hosts) && site.record.hosts.length > 0)) {
    throw new Error('Business directory: a production build needs an active marketing-site entry that lists hosts, or every host answers 404');
  }
  const { development } = await directoryHosts(sourceDirs);

  for (const dir of sourceDirs) {
    const indexPath = resolve(dir, 'directory.json');
    if (!(await exists(indexPath))) continue;
    const rawIndex = await readFile(indexPath, 'utf8');
    const parsedIndex = JSON.parse(rawIndex) as Partial<SourceDirectoryFile>;
    if (!Array.isArray(parsedIndex.businesses)) {
      throw new Error(`Business directory ${indexPath}: "businesses" must be an array`);
    }

    for (const record of parsedIndex.businesses) {
      if (typeof record.id === 'string' && seen.has(record.id)) {
        throw new Error(`Business "${record.id}" (${indexPath}): duplicate business id`);
      }
      // Every business is checked before the build fails, so a new platform item a developer lands is reported for each
      // profile that does not state it, at once (B91).
      try {
        const validated = await loadValidatedBusiness(dir, indexPath, record);
        seen.add(validated.record.id);
        builtRecords.push(validated.record);
        staged.push(validated);
      } catch (error) {
        if (typeof record.id === 'string') seen.add(record.id);
        failures.push(error instanceof Error ? error.message : String(error));
      }
    }
  }
  if (failures.length) throw new Error(failures.join('\n'));

  const targetRoot = resolve(outputDir, BUSINESSES_DIST_DIR);
  await mkdir(targetRoot, { recursive: true });
  const index: DirectoryFile = development ? { businesses: builtRecords, development } : { businesses: builtRecords };
  await writeFile(join(targetRoot, 'index.json'), JSON.stringify(index, null, 2) + '\n');

  for (const item of staged) {
    const bizRoot = join(targetRoot, item.record.id);
    await mkdir(bizRoot, { recursive: true });
    await writeFile(join(bizRoot, 'profile.json'), item.rawProfile);
    if (item.sourceAssetsDir !== undefined && await exists(item.sourceAssetsDir)) {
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

/**
 * Resolves `host` as the Worker does (B89): the host table from the source directories (`directoryHosts`, the
 * development mapping included) through `hostEntry`, with no base domain. Then loads and validates ONLY the entry it
 * names, with the same `loadValidatedBusiness` check as the build, so an unrelated broken profile never affects
 * localhost or another studio.
 */
export async function resolveDevBusinessHost(
  host: string,
  sourceDirs: readonly string[],
): Promise<{ readonly answer: HostAnswer; readonly assetDir?: string | undefined }> {
  const table = await directoryHosts(sourceDirs);
  const matched = hostEntry(host, table);
  if (matched.kind === 'unknown') return { answer: matched };

  for (const dir of sourceDirs) {
    const indexPath = resolve(dir, 'directory.json');
    if (!(await exists(indexPath))) continue;
    const parsed = JSON.parse(await readFile(indexPath, 'utf8')) as Partial<SourceDirectoryFile>;
    const record = Array.isArray(parsed.businesses)
      ? parsed.businesses.find(entry => entry.id === matched.id)
      : undefined;
    if (!record) continue;

    if (record.status === 'suspended') {
      return { answer: { kind: 'unavailable', name: record.name } };
    }

    const validated = await loadValidatedBusiness(dir, indexPath, record);
    const directory = createFileBusinessDirectory({
      read: async rel => {
        if (rel === 'index.json') {
          return JSON.stringify({ businesses: [validated.record], development: table.development } satisfies DirectoryFile);
        }
        if (rel === validated.record.profile) return validated.rawProfile;
        return null;
      },
    });
    return { answer: await directory.byHost(host), assetDir: validated.sourceAssetsDir };
  }

  return { answer: { kind: 'unknown' } };
}

/**
 * The dev server's host answers (`resolveDevBusinessHost`), each kept until a file under a source directory changes.
 * Resolving reads and validates the directory and the business's profile: too slow to repeat for each of the ~1,300 modules
 * a page loads, which made a page take ~20 s. A failed answer is not kept, so a fixed profile is read again at once.
 */
export function devHostAnswers(dirs: readonly string[], resolveHost: typeof resolveDevBusinessHost = resolveDevBusinessHost) {
  const answers = new Map<string, ReturnType<typeof resolveDevBusinessHost>>();
  return {
    answer(host: string): ReturnType<typeof resolveDevBusinessHost> {
      const kept = answers.get(host);
      if (kept) return kept;
      const answer = resolveHost(host, dirs);
      answers.set(host, answer);
      answer.catch(() => { if (answers.get(host) === answer) answers.delete(host); });
      return answer;
    },
    /** A file was added, changed or removed: one under a source directory forgets every answer. */
    changed(file: string): void {
      if (dirs.some(dir => file === dir || file.startsWith(dir + sep))) answers.clear();
    },
  };
}

const VITE_DEFAULT_FS_DENY = [
  '.env',
  '.env.*',
  '*.{crt,pem,key,p12,pfx,cer,der}',
  '.npmrc',
  '.yarnrc.yml',
  '**/.git/**',
] as const;

const PRIVATE_BUSINESS_FS_DENY = [
  '**/businesses/**',
  '**/tests/fixtures/businesses/**',
  '**/_businesses/**',
] as const;

export interface BusinessDirectoryOptions {
  /** The marketing site's page paths, which a business host answers 404 (`publicPaths` from `marketing-site.ts`). Passed
   * in, not imported, because the marketing site reads its entry through this module (`scripts/lib/site-entry.ts`). */
  readonly marketingPaths: () => readonly string[];
}

/** The directories the dev and preview servers serve hosts from: furnidraw's own and the fixtures. `designImageDev()`
 * resolves the API's host through them too (B90). */
export function devSourceDirs(root: string): readonly string[] {
  return [resolve(root, 'businesses'), resolve(root, 'tests/fixtures/businesses')];
}

export function businessDirectory({ marketingPaths }: BusinessDirectoryOptions): Plugin {
  let root = resolve('.');
  let output = resolve('dist');
  let command: 'build' | 'serve' = 'build';
  // The directories a page's entry is read from: the build's (fixtures only off main), and every one in dev.
  const sourceDirs = () => command === 'serve' || includeFixtureBusinesses()
    ? devSourceDirs(root)
    : [resolve(root, 'businesses')];
  return {
    name: 'furnidraw-business-directory',
    config(userConfig) {
      const existing = userConfig.server?.fs?.deny ?? [...VITE_DEFAULT_FS_DENY];
      return {
        server: {
          fs: {
            deny: [...new Set([...existing, ...PRIVATE_BUSINESS_FS_DENY])],
          },
        },
      };
    },
    configResolved(config) {
      root = config.root;
      output = resolve(config.root, config.build.outDir);
      command = config.command;
    },
    // Every page the build or the dev server makes (index.html, editor.html, the examples; the marketing pages inherit
    // it from the built index.html) carries the marketing-site entry, so the browser installs from the page only (B86).
    // A business's page replaces it with its own (businessEditorPage).
    async transformIndexHtml(html) {
      return withPageEntry(html, await marketingSitePageEntry(sourceDirs()));
    },
    configureServer(server) {
      const marketingPagePaths = new Set(marketingPaths());
      const hosts = devHostAnswers(sourceDirs());
      server.watcher.on('all', (_event, file) => hosts.changed(resolve(file)));
      server.middlewares.use(async (request, response, next) => {
        try {
          const url = new URL(request.url ?? '/', 'http://local.test');
          const path = url.pathname;
          const host = request.headers.host ?? '';
          const { answer, assetDir } = await hosts.answer(host);

          const notFound = () => {
            response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            response.end('Not found');
          };
          if (isPrivateBusinessSourcePath(path) || answer.kind === 'unknown') {
            notFound();
            return;
          }

          if (answer.kind === 'unavailable') {
            response.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
            response.end(unavailablePage(answer.name));
            return;
          }

          // The Worker's rule (B89), adapted: Vite, designImageDev() and marketingSite() serve what is built in production.
          const { entry } = answer;
          const route = entryRoute(path, entry);
          if (route.kind === 'not-found') {
            notFound();
            return;
          }

          if (route.kind === 'entry-asset') {
            const rel = businessAssetRelativePath(path);
            const file = rel && assetDir ? resolve(assetDir, rel) : null;
            if (!file || !assetDir || (!file.startsWith(assetDir + '/') && file !== assetDir) || !(await isRegularFile(file))) {
              notFound();
              return;
            }
            const bytes = await readFile(file);
            response.writeHead(200, { 'Content-Type': ASSET_MIME[extname(file).toLowerCase()] ?? 'application/octet-stream' });
            response.end(bytes);
            return;
          }

          // The agents' server and the API are answered by designImageDev(), as the Worker answers them.
          if (route.kind === 'agent-mcp' || (route.api && path.startsWith('/api/'))) {
            next();
            return;
          }

          switch (route.page) {
            case 'built':
              next();
              return;
            case 'robots-disallow':
              response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
              response.end(ROBOTS_DISALLOW);
              return;
            case 'manifest': {
              const raw = await readFile(resolve(server.config.root, 'public/manifest.json'), 'utf8');
              response.writeHead(200, { 'Content-Type': 'application/manifest+json; charset=utf-8' });
              response.end(businessManifest(raw, entry.studio));
              return;
            }
            case 'editor-page': {
              const raw = await readFile(resolve(server.config.root, 'editor.html'), 'utf8');
              const transformed = await server.transformIndexHtml(request.url ?? '/editor.html', raw);
              response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
              response.end(businessEditorPage(transformed, entry.studio, entry));
              return;
            }
            case 'static': {
              // Vite cannot tell HTML by its response here: the marketing pages are the ones marketingSite() renders.
              const canonical = path.endsWith('/') ? path : `${path}/`;
              if (marketingPagePaths.has(canonical)) {
                notFound();
                return;
              }
              next();
              return;
            }
          }
        } catch (error) {
          next(error);
        }
      });
    },
    writeBundle: {
      sequential: true,
      order: 'post',
      async handler() {
        await buildBusinessDirectory({ sourceDirs: sourceDirs(), outputDir: output, production: !includeFixtureBusinesses() });
      },
    },
  };
}
