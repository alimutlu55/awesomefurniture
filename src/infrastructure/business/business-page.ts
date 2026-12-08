import type { BusinessEntry } from '../../application/business/business-directory';
import { STUDIO_FIELDS, type StudioSettings } from '../../domain/catalog/business-profile';
import { resolveAssetRef } from '../../domain/catalog/resolve-asset';

export interface PageStudio {
  readonly name: string;
  readonly logo?: string | undefined;
  readonly accent?: string | undefined;
}

const DEFAULT_ACCENT = '#0071e3';

const escapeHtml = (value: string) => value
  .replaceAll('&', '&amp;')
  .replaceAll('"', '&quot;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll("'", '&#39;');

function replaceOnce(html: string, pattern: RegExp, replacement: string | ((match: string, ...groups: string[]) => string), label: string): string {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
  const globalPattern = new RegExp(pattern.source, flags);
  const matches = [...html.matchAll(globalPattern)];
  if (matches.length !== 1) {
    throw new Error(`businessEditorPage: expected exactly 1 ${label} in editor HTML, found ${matches.length}`);
  }
  return html.replace(globalPattern, replacement as string);
}

/**
 * Reads the studio branding values needed for the HTML shell and manifest directly from the profile JSON
 * using `STUDIO_FIELDS`, never installing or resolving a catalog.
 */
export function readPageStudio(profileJson: string, assetsPrefix: string): PageStudio {
  const parsed = JSON.parse(profileJson) as { readonly studio?: Readonly<Record<string, unknown>> };
  const studio = parsed.studio;
  if (!studio || typeof studio !== 'object') {
    throw new Error('Business profile is missing its studio section');
  }
  const values: Record<string, unknown> = {};
  for (const field of STUDIO_FIELDS) {
    if (studio[field.key] !== undefined) values[field.key] = studio[field.key];
  }
  const raw = values as unknown as Partial<StudioSettings>;
  if (typeof raw.name !== 'string' || !raw.name.trim()) {
    throw new Error('Business profile is missing studio.name');
  }
  let logo: string | undefined;
  if (typeof raw.logo === 'string') {
    const resolved = resolveAssetRef(raw.logo, assetsPrefix, 'studio.logo');
    if (resolved.ok === false) throw new Error(`${resolved.problem.path}: ${resolved.problem.message}`);
    logo = resolved.url;
  }
  return {
    name: raw.name,
    logo,
    accent: typeof raw.accent === 'string' ? raw.accent : undefined,
  };
}

/** A clean SVG data URI showing the studio's first letter on its accent colour when it has no logo file. */
export function letterIconDataUri(name: string, accent = DEFAULT_ACCENT): string {
  const letter = (Array.from(name.trim())[0] ?? '?').toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">`
    + `<rect width="64" height="64" rx="14" fill="${escapeHtml(accent)}"/>`
    + `<text x="32" y="43" text-anchor="middle" font-family="system-ui,sans-serif" font-size="34" font-weight="600" fill="#fff">${escapeHtml(letter)}</text>`
    + `</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function imageMimeType(url: string): string {
  if (url.endsWith('.svg')) return 'image/svg+xml';
  if (url.endsWith('.webp')) return 'image/webp';
  if (url.endsWith('.jpg') || url.endsWith('.jpeg')) return 'image/jpeg';
  return 'image/png';
}

/**
 * Rewrites the built editor HTML for a business studio: sets title, description, noindex, studio icon,
 * accent CSS variable on `<html>`, removes `/llms.txt` help link, and embeds `#fd-business`.
 * Every replacement must match its target exactly once or this throws.
 */
export function businessEditorPage(html: string, studio: PageStudio, entry: BusinessEntry): string {
  const escapedName = escapeHtml(studio.name);
  let out = html;

  out = replaceOnce(
    out,
    /<html\b([^>]*)>/,
    (_m, attrs: string) => studio.accent ? `<html${attrs} style="--acc:${escapeHtml(studio.accent)}">` : `<html${attrs}>`,
    '<html> opening tag',
  );
  out = replaceOnce(out, /<title>[^<]*<\/title>/, `<title>${escapedName}</title>`, '<title> element');
  out = replaceOnce(
    out,
    /<meta name="robots" content="[^"]*">/,
    '<meta name="robots" content="noindex,nofollow">',
    'robots meta tag',
  );
  out = replaceOnce(
    out,
    /<meta name="description" content="[^"]*">/,
    `<meta name="description" content="${escapedName}">`,
    'description meta tag',
  );
  out = replaceOnce(out, /<link rel="help"[^>]*>/, '', 'rel="help" link');

  const iconHref = studio.logo ? escapeHtml(studio.logo) : letterIconDataUri(studio.name, studio.accent);
  const iconTags = studio.logo
    ? `<link rel="icon" href="${iconHref}"><link rel="apple-touch-icon" href="${iconHref}">`
    : `<link rel="icon" type="image/svg+xml" href="${iconHref}">`;
  out = replaceOnce(
    out,
    /<link rel="icon"[^>]*>(?:\s*<link rel="(?:icon|apple-touch-icon)"[^>]*>)*/,
    iconTags,
    'icon links block',
  );

  const payload = JSON.stringify({
    id: entry.id,
    agreement: entry.agreement,
    assets: entry.assets,
    profile: entry.profile,
  }).replaceAll('<', '\\u003c');
  out = replaceOnce(
    out,
    /<\/head>/,
    `<script type="application/json" id="fd-business">${payload}</script></head>`,
    '</head> closing tag',
  );

  return out;
}

/** Rewrites public/manifest.json for a business studio. */
export function businessManifest(manifestJson: string, studio: PageStudio): string {
  const manifest = JSON.parse(manifestJson) as Record<string, unknown>;
  const icon = studio.logo
    ? { src: studio.logo, sizes: '192x192', type: imageMimeType(studio.logo) }
    : { src: letterIconDataUri(studio.name, studio.accent), sizes: 'any', type: 'image/svg+xml' };
  const updated: Record<string, unknown> = {
    ...manifest,
    name: studio.name,
    short_name: studio.name,
    description: studio.name,
    start_url: '/',
    icons: [icon],
  };
  if (Array.isArray(manifest['shortcuts'])) {
    updated['shortcuts'] = (manifest['shortcuts'] as Record<string, unknown>[]).map(shortcut => ({
      ...shortcut,
      url: '/?view=designs',
      icons: [icon],
    }));
  }
  return JSON.stringify(updated, null, 2);
}

/** Plain 503 HTML page for a suspended business, with noindex and no FurniDraw branding. */
export function unavailablePage(name: string): string {
  const safe = escapeHtml(name);
  return `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">`
    + `<title>${safe} is unavailable</title><meta name="robots" content="noindex,nofollow">`
    + `<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.5 system-ui,sans-serif;color:#2b2a27;background:#f7f6f2;padding:24px}main{max-width:440px;text-align:center}h1{font-size:22px;margin:0 0 8px}</style>`
    + `</head><body><main><h1>${safe} is unavailable</h1><p>This studio is currently unavailable.</p></main></body></html>`;
}
