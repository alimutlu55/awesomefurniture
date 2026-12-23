import type { BusinessDirectory, BusinessPageStudio, HostAnswer } from '../../application/business/business-directory';
import { hostEntry, type DevelopmentHosts } from '../../domain/business/business-host';
import type { FeatureKey } from '../../domain/features/feature-registry';

export const BUSINESS_ASSETS_PREFIX = '/business-assets/';

/** Decodes and validates a `/business-assets/<rel>` path; returns null on traversal, empty segments or bad encoding. */
export function businessAssetRelativePath(pathname: string): string | null {
  if (!pathname.startsWith(BUSINESS_ASSETS_PREFIX)) return null;
  let decoded: string;
  try { decoded = decodeURIComponent(pathname.slice(BUSINESS_ASSETS_PREFIX.length)); } catch { return null; }
  if (!decoded || decoded.startsWith('/') || decoded.includes('\\')) return null;
  const parts = decoded.split('/');
  if (parts.some(part => !part || part === '.' || part === '..')) return null;
  return parts.join('/');
}

export interface DirectoryRecord {
  readonly id: string;
  readonly status: 'active' | 'suspended';
  readonly name: string;
  readonly agreement: readonly FeatureKey[];
  readonly profile: string;
  readonly assets: string;
  /** Pre-resolved branding emitted into the built index by `businessDirectory()`. */
  readonly studio?: BusinessPageStudio | undefined;
  /** The record's own exact hosts (B89). A record with hosts is served on them only, never on a label; the build writes
   * an empty list for a record served on its label. */
  readonly hosts?: readonly string[] | undefined;
}

export interface DirectoryFile {
  readonly businesses: readonly DirectoryRecord[];
  /** The development hosts and the entry they serve (B89), when a source directory maps them. */
  readonly development?: DevelopmentHosts | undefined;
}

export interface FileBusinessDirectoryOptions {
  /** Reads a UTF-8 file relative to the business directory root, or returns null when absent. */
  readonly read: (path: string) => Promise<string | null>;
  readonly baseDomain?: string | undefined;
  /** File name of the index inside the directory root (default `'index.json'`). */
  readonly indexFile?: string | undefined;
}

/** The built index, or null when it is missing or cannot be read as one: every host then answers unknown. */
function parseIndex(raw: string | null): DirectoryFile | null {
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<DirectoryFile> | null;
    return parsed && Array.isArray(parsed.businesses) ? parsed as DirectoryFile : null;
  } catch {
    return null;
  }
}

/** Remembers what `load` gives for a key, but only a good result (not null): a missing or unreadable file and a load
 * that throws are not remembered, so the next call reads again (a transient ASSETS failure never sticks to an isolate). */
function remembered<T>(load: (key: string) => Promise<T | null>): (key: string) => Promise<T | null> {
  const results = new Map<string, Promise<T | null>>();
  return key => {
    let result = results.get(key);
    if (!result) {
      result = load(key);
      results.set(key, result);
      result.then(value => { if (value === null) results.delete(key); }, () => results.delete(key));
    }
    return result;
  };
}

/**
 * File-backed BusinessDirectory adapter used by the Worker (over ASSETS) and Vite dev (over the filesystem).
 * Never parses or resolves profiles: the build validates every profile before publishing. Every host is looked up in the
 * index (B89): a record's own hosts, the development mapping, then a record's label. The index and each profile are read
 * once per directory (only a good read is remembered), so a Worker isolate that keeps one directory reads them once.
 */
export function createFileBusinessDirectory({
  read,
  baseDomain = '',
  indexFile = 'index.json',
}: FileBusinessDirectoryOptions): BusinessDirectory {
  const readIndex = remembered(async file => parseIndex(await read(file)));
  const readProfile = remembered(read);
  return {
    async byHost(host: string): Promise<HostAnswer> {
      const index = await readIndex(indexFile);
      if (index === null) return { kind: 'unknown' };

      const matched = hostEntry(host, { records: index.businesses, development: index.development }, baseDomain);
      if (matched.kind === 'unknown') return { kind: 'unknown' };
      const record = index.businesses.find(entry => entry.id === matched.id);
      if (!record) return { kind: 'unknown' };

      if (record.status === 'suspended') {
        return { kind: 'unavailable', name: record.name };
      }

      const profile = await readProfile(record.profile);
      if (profile === null) return { kind: 'unknown' };

      return {
        kind: 'entry',
        entry: {
          id: record.id,
          agreement: record.agreement,
          assets: BUSINESS_ASSETS_PREFIX,
          studio: record.studio ?? { name: record.name },
          profile,
        },
        ...(matched.canonicalHost ? { canonicalHost: matched.canonicalHost } : {}),
      };
    },
  };
}
