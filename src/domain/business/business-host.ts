import { PUBLIC_BUSINESS } from '../catalog/platform-catalog';

export const SITE_ORIGIN = 'https://furnidraw.com';

const PRIMARY_HOST = new URL(SITE_ORIGIN).hostname;

/** Hosts that always serve FurniDraw's own public app and marketing site. */
export const PLATFORM_HOSTS: ReadonlySet<string> = new Set([
  PRIMARY_HOST,
  `www.${PRIMARY_HOST}`,
  'localhost',
  '127.0.0.1',
  '[::1]',
]);

/** Host labels that never name a business host: `furnidraw.<base>` and `furnidraw.localhost` stay unknown hosts (B86). A
 * directory record may still be named `furnidraw`: the reservation is the host's, not the record's. */
const RESERVED_HOST_LABELS: ReadonlySet<string> = new Set([PUBLIC_BUSINESS]);

/** Lowercase letters, digits and single hyphens, 1–40 characters (never leading, trailing or double hyphen). The
 * `businesses` table checks the same pattern (supabase/migrations/20261210120000_businesses.sql, business-database.test.ts). */
export const BUSINESS_ID_PATTERN = /^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,39}$/;

export type BusinessHostMatch =
  | { readonly kind: 'platform' }
  | { readonly kind: 'business'; readonly id: string }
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
  if (!BUSINESS_ID_PATTERN.test(label) || RESERVED_HOST_LABELS.has(label)) return null;
  return label;
}

/** Whether a directory record's id is well formed: `BUSINESS_ID_PATTERN` alone, so `furnidraw` is a valid record id
 * (B86). Whether a host label may name a business is `matchSingleLabel`'s, which refuses the reserved labels. */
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

/**
 * Maps an HTTP Host header to either the public platform, a candidate business id, or unknown.
 * Pure: does not consult the directory.
 */
export function businessHost(host: string, baseDomain = ''): BusinessHostMatch {
  const hostname = stripPort(host);
  if (!hostname) return { kind: 'unknown' };

  if (PLATFORM_HOSTS.has(hostname)) return { kind: 'platform' };
  if (hostname.endsWith('.workers.dev') && hostname.length > '.workers.dev'.length) {
    return { kind: 'platform' };
  }

  const normalizedBase = baseDomain.trim().toLowerCase().replace(/^\.+|\.+$/g, '');
  const suffixes = normalizedBase ? ['localhost', normalizedBase] : ['localhost'];
  for (const suffix of suffixes) {
    const id = matchSingleLabel(hostname, suffix);
    if (id) return { kind: 'business', id };
  }

  return { kind: 'unknown' };
}
