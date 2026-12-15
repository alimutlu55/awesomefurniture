/** The suffix a label host has in development (`<id>.localhost`), beside the Worker's base domain (`<id>.<base>`). */
const LOCAL_LABEL_SUFFIX = 'localhost';

/** Lowercase letters, digits and single hyphens, 1–40 characters (never leading, trailing or double hyphen). The
 * `businesses` table checks the same pattern (supabase/migrations/20261210120000_businesses.sql, business-database.test.ts). */
export const BUSINESS_ID_PATTERN = /^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,39}$/;

/** Which directory entry a host names (B89), or none. `canonicalHost`: the host is one of a record's own but not its
 * first, which is the record's canonical address (B89), so the host is answered with a redirect there (www to bare). */
export type HostEntryMatch =
  | { readonly kind: 'entry'; readonly id: string; readonly canonicalHost?: string }
  | { readonly kind: 'unknown' };

function stripPort(raw: string): string | null {
  const value = raw.trim().toLowerCase();
  if (!value || /\s/.test(value)) return null;
  if (value.startsWith('[')) {
    const end = value.indexOf(']');
    if (end === -1) return null;
    const rest = value.slice(end + 1);
    if (rest && !/^:\d+$/.test(rest)) return null;
    return value.slice(0, end + 1);
  }
  const colon = value.indexOf(':');
  if (colon === -1) return value;
  const port = value.slice(colon + 1);
  return /^\d+$/.test(port) ? value.slice(0, colon) : null;
}

function matchSingleLabel(hostname: string, suffix: string): string | null {
  const dotSuffix = `.${suffix}`;
  if (!hostname.endsWith(dotSuffix)) return null;
  const label = hostname.slice(0, -dotSuffix.length);
  if (!label || label.includes('.')) return null;
  if (!BUSINESS_ID_PATTERN.test(label)) return null;
  return label;
}

/** Whether a directory record's id is well formed: `BUSINESS_ID_PATTERN` alone, so `furnidraw` is a valid record id
 * (B86). Whether a label host names a record is `hostEntry`'s: never one that lists its own hosts (B89). */
export function isBusinessRecordId(id: string): boolean {
  return BUSINESS_ID_PATTERN.test(id);
}

const HOST_LABEL = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
const DNS_HOST_NAME = new RegExp(`^${HOST_LABEL}(?:\\.${HOST_LABEL})*$`);
const BRACKETED_IPV6 = /^\[[0-9a-f:.]+\]$/;

/** Whether `value` is an exact host as a directory lists it (B89): a lowercase DNS name or IPv4 address, or a bracketed
 * IPv6 address, with no scheme, port, path or wildcard. */
export function isHostName(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 253) return false;
  return DNS_HOST_NAME.test(value) || BRACKETED_IPV6.test(value);
}

/** Whether `value` is a host suffix as the development mapping lists it (B89): a dot, then a host name. */
export function isHostSuffix(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('.') && DNS_HOST_NAME.test(value.slice(1));
}

/** Whether `hostname` ends with `suffix` and has at least one label before it. */
export function hasHostSuffix(hostname: string, suffix: string): boolean {
  return hostname.endsWith(suffix) && hostname.length > suffix.length;
}

/** The development hosts, mapped once to one entry (B89): what `localhost`, a loopback address or a preview host serves.
 * Written only in `businesses/directory.json`. */
export interface DevelopmentHosts {
  /** The id of the active record these hosts serve. */
  readonly entry: string;
  /** Exact hosts (`isHostName`). */
  readonly hosts: readonly string[];
  /** Host suffixes (`isHostSuffix`): any host with a label before one. */
  readonly hostSuffixes: readonly string[];
}

/** The hosts a directory knows (B89): each record's own, and the development mapping. Read from the built index. */
export interface HostTable {
  readonly records: readonly { readonly id: string; readonly hosts?: readonly string[] | undefined }[];
  readonly development?: DevelopmentHosts | undefined;
}

/**
 * Which entry an HTTP Host header names, from the directory's host table (B89). Pure. In this order:
 * 1. a record's own host (any but its first is named with `canonicalHost`, the first);
 * 2. a development host, or a host under a development suffix;
 * 3. a single label before `baseDomain` or `localhost` that names a record without hosts (a record with hosts is served
 *    on them only, so `furnidraw.localhost` stays unknown).
 * Anything else is unknown.
 */
export function hostEntry(host: string, table: HostTable, baseDomain = ''): HostEntryMatch {
  const hostname = stripPort(host);
  if (!hostname) return { kind: 'unknown' };

  const own = table.records.find(record => record.hosts?.includes(hostname));
  if (own) {
    const canonical = own.hosts![0]!;
    return canonical === hostname ? { kind: 'entry', id: own.id } : { kind: 'entry', id: own.id, canonicalHost: canonical };
  }

  const development = table.development;
  if (development && (development.hosts.includes(hostname)
    || development.hostSuffixes.some(suffix => hasHostSuffix(hostname, suffix)))) {
    return { kind: 'entry', id: development.entry };
  }

  const normalizedBase = baseDomain.trim().toLowerCase().replace(/^\.+|\.+$/g, '');
  const suffixes = normalizedBase ? [LOCAL_LABEL_SUFFIX, normalizedBase] : [LOCAL_LABEL_SUFFIX];
  for (const suffix of suffixes) {
    const label = matchSingleLabel(hostname, suffix);
    const record = label === null ? undefined : table.records.find(entry => entry.id === label);
    if (record && !record.hosts?.length) return { kind: 'entry', id: record.id };
  }

  return { kind: 'unknown' };
}
