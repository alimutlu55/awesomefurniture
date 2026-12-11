import type { BusinessDirectory, BusinessPageStudio, HostAnswer } from '../../application/business/business-directory';
import { businessHost, type DevelopmentHosts } from '../../domain/business/business-host';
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

/**
 * File-backed BusinessDirectory adapter used by the Worker (over ASSETS) and Vite dev (over the filesystem).
 * Never parses or resolves profiles: the build validates every profile before publishing.
 */
export function createFileBusinessDirectory({
  read,
  baseDomain = '',
  indexFile = 'index.json',
}: FileBusinessDirectoryOptions): BusinessDirectory {
  return {
    async byHost(host: string): Promise<HostAnswer> {
      const matched = businessHost(host, baseDomain);
      if (matched.kind === 'platform') return { kind: 'platform' };
      if (matched.kind === 'unknown') return { kind: 'unknown' };

      const rawIndex = await read(indexFile);
      if (rawIndex === null) return { kind: 'unknown' };

      const parsed = JSON.parse(rawIndex) as DirectoryFile;
      const record = parsed.businesses.find(entry => entry.id === matched.id);
      if (!record) return { kind: 'unknown' };

      if (record.status === 'suspended') {
        return { kind: 'unavailable', name: record.name };
      }

      const profile = await read(record.profile);
      if (profile === null) return { kind: 'unknown' };

      return {
        kind: 'business',
        business: {
          id: record.id,
          agreement: record.agreement,
          assets: BUSINESS_ASSETS_PREFIX,
          studio: record.studio ?? { name: record.name },
          profile,
        },
      };
    },
  };
}
