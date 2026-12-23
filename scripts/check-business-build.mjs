import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { businessEditorPage, businessManifest, pageEntryScript } from '../src/setup/infrastructure/business/business-page.ts';
import { BUSINESS_ASSETS_PREFIX } from '../src/setup/infrastructure/business/file-business-directory.ts';
import { registryProfile } from '../src/setup/domain/registry-profile.ts';

const HTML_ENTITIES = { '&amp;': '&', '&quot;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>' };
const decodeHtml = text => text.replace(/&(?:amp|quot|#39|lt|gt);/g, entity => HTML_ENTITIES[entity]);
const PAGE_ENTRIES = /<script type="application\/json" id="fd-business">([\s\S]*?)<\/script>/g;
const pageEntries = html => [...html.matchAll(PAGE_ENTRIES)].map(match => JSON.parse(match[1]));

/**
 * Post-build audit: verifies businessEditorPage and businessManifest against the actual generated
 * `dist/editor/index.html` and `dist/manifest.json` (never falling back to source `editor.html`).
 * The built page carries the marketing-site record's entry verbatim (B86); that record's page is the build's own, so it
 * is not rewritten. Every other active record's rewrite carries exactly one `#fd-business`, its own. Returns how many
 * business pages were rewritten.
 */
export function auditBuiltBusinessDist(dist = resolve('dist')) {
  const builtEditorPath = resolve(dist, 'editor/index.html');
  const builtManifestPath = resolve(dist, 'manifest.json');
  const builtIndexPath = resolve(dist, '_businesses/index.json');

  assert.ok(existsSync(builtEditorPath), `missing built editor HTML at ${builtEditorPath}`);
  assert.ok(existsSync(builtManifestPath), `missing built manifest at ${builtManifestPath}`);
  assert.ok(existsSync(builtIndexPath), `missing built business index at ${builtIndexPath}`);

  const builtHtml = readFileSync(builtEditorPath, 'utf8');
  const builtManifest = readFileSync(builtManifestPath, 'utf8');
  const index = JSON.parse(readFileSync(builtIndexPath, 'utf8'));

  const readProfile = record => {
    const profilePath = resolve(dist, '_businesses', record.profile);
    assert.ok(existsSync(profilePath), `missing emitted profile ${record.profile}`);
    return readFileSync(profilePath, 'utf8');
  };

  // The built editor page carries the marketing-site record's entry, verbatim and once (B86).
  const sites = index.businesses.filter(record => record.agreement.includes('marketing-site'));
  assert.equal(sites.length, 1, `exactly one record holds the marketing site, found ${sites.length}`);
  const [site] = sites;
  const siteScript = pageEntryScript({ id: site.id, agreement: site.agreement, assets: BUSINESS_ASSETS_PREFIX, profile: readProfile(site) });
  assert.equal(builtHtml.split(siteScript).length - 1, 1, `the built editor page must carry ${site.id}'s entry verbatim, once`);
  assert.equal(pageEntries(builtHtml).length, 1, 'the built editor page must carry exactly one #fd-business');

  // Every host is served from its entry (B89): furnidraw.com and www are the marketing-site entry's own hosts, and the
  // development hosts are mapped once, to an active entry.
  for (const host of ['furnidraw.com', 'www.furnidraw.com']) {
    const owners = index.businesses.filter(record => (record.hosts ?? []).includes(host)).map(record => record.id);
    assert.deepEqual(owners, [site.id], `${host} must be served from the marketing-site entry ${site.id}, found ${owners.join(', ') || 'none'}`);
  }
  const development = index.development;
  assert.ok(development, 'the built index must carry the development mapping');
  assert.ok(index.businesses.some(record => record.id === development.entry && record.status === 'active'),
    `the development mapping's entry ${development.entry} must be an active record`);
  assert.ok(development.hosts.length > 0 && development.hostSuffixes.length > 0, 'the development mapping lists hosts and suffixes');

  let activeCount = 0;
  for (const record of index.businesses) {
    if (record.status !== 'active' || record === site) continue;
    activeCount++;
    const profile = readProfile(record);
    const entry = {
      id: record.id,
      agreement: record.agreement,
      assets: BUSINESS_ASSETS_PREFIX,
      studio: record.studio,
      profile,
    };
    const page = businessEditorPage(builtHtml, record.studio, entry);
    const titleMatch = page.match(/<title>([^<]*)<\/title>/);
    assert.ok(titleMatch, `${record.id}: missing <title> in built page`);
    assert.equal(decodeHtml(titleMatch[1]), record.studio.name, `${record.id}: decoded studio title mismatch in built page`);
    assert.ok(page.includes('<meta name="robots" content="noindex,nofollow">'), `${record.id}: missing noindex in built page`);
    assert.ok(!page.includes('rel="help"'), `${record.id}: rel="help" must be stripped from built page`);
    assert.ok(!page.includes('/llms.txt'), `${record.id}: /llms.txt must not appear in built business page`);
    const entries = pageEntries(page);
    assert.equal(entries.length, 1, `${record.id}: the built page must carry exactly one #fd-business`);
    assert.equal(entries[0].id, record.id, `${record.id}: the page's entry must be its own`);
    assert.equal(entries[0].profile, profile, `${record.id}: embedded profile must match verbatim`);

    const manifest = JSON.parse(businessManifest(builtManifest, record.studio));
    assert.equal(manifest.name, record.studio.name, `${record.id}: manifest name mismatch`);
  }

  // Always verify the built HTML rewrite even on main builds where index.businesses is empty.
  const syntheticStudio = { name: "Mills & Joinery $$ $'", accent: '#315d49' };
  // A complete profile (B91): the registries' own, with the synthetic studio.
  const syntheticProfile = JSON.stringify({ ...registryProfile(), studio: { ...syntheticStudio, lengthUnit: 'cm', startingRoom: null } });
  const syntheticPage = businessEditorPage(builtHtml, syntheticStudio, {
    id: 'synthetic',
    agreement: ['studio'],
    assets: BUSINESS_ASSETS_PREFIX,
    studio: syntheticStudio,
    profile: syntheticProfile,
  });
  const syntheticTitle = syntheticPage.match(/<title>([^<]*)<\/title>/);
  assert.ok(syntheticTitle);
  assert.equal(decodeHtml(syntheticTitle[1]), syntheticStudio.name, 'built HTML rewrite must preserve & and $ sequences literally');
  assert.ok(!syntheticPage.includes('/llms.txt'), 'built business page must not point to /llms.txt');
  const syntheticEntries = pageEntries(syntheticPage);
  assert.equal(syntheticEntries.length, 1, 'the synthetic page must carry exactly one #fd-business');
  assert.equal(syntheticEntries[0].profile, syntheticProfile);

  return activeCount;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const activeCount = auditBuiltBusinessDist();
  console.log(`Built business page audit passed (dist/editor/index.html carries the marketing-site entry + ${activeCount} active businesses).`);
}
