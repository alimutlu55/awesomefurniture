import type { BusinessEntry, BusinessPageStudio } from '../../application/business/business-directory';

export type PageStudio = BusinessPageStudio;

const DEFAULT_ACCENT = '#0071e3';

const escapeHtml = (value: string) => value
  .replaceAll('&', '&amp;')
  .replaceAll('"', '&quot;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll("'", '&#39;');

function replaceOnce(
  html: string,
  pattern: RegExp,
  replacement: string | ((match: string, ...groups: string[]) => string),
  label: string,
): string {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
  const globalPattern = new RegExp(pattern.source, flags);
  const matches = [...html.matchAll(globalPattern)];
  if (matches.length !== 1) {
    throw new Error(`business page: expected exactly 1 ${label} in editor HTML, found ${matches.length}`);
  }
  // Always use a replacer function so `$` sequences (e.g. `$$`, `$&`) in studio names or profile JSON are inserted literally.
  const replacer = typeof replacement === 'string' ? () => replacement : replacement;
  return html.replace(globalPattern, replacer);
}

/** What a page's entry carries: the record's id, agreement, assets prefix and profile text (`readBusinessCatalogSource`). */
export type PageEntry = Pick<BusinessEntry, 'id' | 'agreement' | 'assets' | 'profile'>;

const PAGE_ENTRY_PATTERN = /<script type="application\/json" id="fd-business">[\s\S]*?<\/script>/;

/** The page's entry as the one `<script type="application/json" id="fd-business">`, with `<` escaped. Every page the
 * build, the dev server and the Worker write carries exactly one (B86). */
export function pageEntryScript(entry: PageEntry): string {
  const payload = JSON.stringify({
    id: entry.id,
    agreement: entry.agreement,
    assets: entry.assets,
    profile: entry.profile,
  }).replaceAll('<', '\\u003c');
  return `<script type="application/json" id="fd-business">${payload}</script>`;
}

/** Inserts the page's entry before `</head>` in a page that has none: the build's and the dev server's pages carry the
 * marketing-site entry (B86). Throws when the page already has an entry or not exactly one `</head>`. */
export function withPageEntry(html: string, entry: PageEntry): string {
  if (PAGE_ENTRY_PATTERN.test(html)) throw new Error('withPageEntry: the page already carries an #fd-business entry');
  return replaceOnce(html, /<\/head>/, `${pageEntryScript(entry)}</head>`, '</head> closing tag');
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
 * accent CSS variable on `<html>`, removes `/llms.txt` help link, and replaces the page's one `#fd-business` with its own.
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
  out = replaceOnce(
    out,
    /<p>The full guide, with every option and allowed name, is at \/llms\.txt\. In a browser that runs JavaScript, call window\.furnidraw\.help\(\)\.<\/p>/,
    '<p>In a browser that runs JavaScript, call window.furnidraw.help() for the full guide, with every option and allowed name.</p>',
    'agent guide /llms.txt paragraph',
  );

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

  // The page carries the marketing-site entry (B86); the business's replaces it, so there is still exactly one.
  out = replaceOnce(out, PAGE_ENTRY_PATTERN, pageEntryScript(entry), '#fd-business entry');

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
