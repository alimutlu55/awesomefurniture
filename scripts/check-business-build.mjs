import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { businessEditorPage, businessManifest } from '../src/infrastructure/business/business-page.ts';
import { BUSINESS_ASSETS_PREFIX } from '../src/infrastructure/business/file-business-directory.ts';

// Post-build audit: verifies businessEditorPage and businessManifest against the actual generated
// dist/editor/index.html and dist/manifest.json (never falling back to source editor.html).
const dist = resolve('dist');
const builtEditorPath = resolve(dist, 'editor/index.html');
const builtManifestPath = resolve(dist, 'manifest.json');
const builtIndexPath = resolve(dist, '_businesses/index.json');

assert.ok(existsSync(builtEditorPath), `missing built editor HTML at ${builtEditorPath}`);
assert.ok(existsSync(builtManifestPath), `missing built manifest at ${builtManifestPath}`);
assert.ok(existsSync(builtIndexPath), `missing built business index at ${builtIndexPath}`);

const builtHtml = readFileSync(builtEditorPath, 'utf8');
const builtManifest = readFileSync(builtManifestPath, 'utf8');
const index = JSON.parse(readFileSync(builtIndexPath, 'utf8'));

for (const record of index.businesses) {
  if (record.status !== 'active') continue;
  const profilePath = resolve(dist, '_businesses', record.profile);
  assert.ok(existsSync(profilePath), `missing emitted profile ${record.profile}`);
  const profile = readFileSync(profilePath, 'utf8');
  const entry = {
    id: record.id,
    agreement: record.agreement,
    assets: BUSINESS_ASSETS_PREFIX,
    studio: record.studio,
    profile,
  };
  const page = businessEditorPage(builtHtml, record.studio, entry);
  assert.ok(page.includes(`<title>${record.studio.name}</title>`), `${record.id}: missing studio title in built page`);
  assert.ok(page.includes('<meta name="robots" content="noindex,nofollow">'), `${record.id}: missing noindex in built page`);
  assert.ok(!page.includes('rel="help"'), `${record.id}: rel="help" must be stripped from built page`);
  const scriptMatch = page.match(/<script type="application\/json" id="fd-business">([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, `${record.id}: missing #fd-business script in built page`);
  assert.equal(JSON.parse(scriptMatch[1]).profile, profile, `${record.id}: embedded profile must match verbatim`);

  const manifest = JSON.parse(businessManifest(builtManifest, record.studio));
  assert.equal(manifest.name, record.studio.name, `${record.id}: manifest name mismatch`);
}

// Always verify the built HTML rewrite even on main builds where index.businesses is empty.
const syntheticStudio = { name: "Cabinets $$ & $'", accent: '#315d49' };
const syntheticProfile = JSON.stringify({ schemaVersion: 1, studio: syntheticStudio });
const syntheticPage = businessEditorPage(builtHtml, syntheticStudio, {
  id: 'synthetic',
  agreement: ['studio'],
  assets: BUSINESS_ASSETS_PREFIX,
  studio: syntheticStudio,
  profile: syntheticProfile,
});
assert.ok(syntheticPage.includes('<title>Cabinets $$ &amp; $&#39;</title>'), 'built HTML rewrite must preserve $ sequences literally');
const syntheticScript = syntheticPage.match(/<script type="application\/json" id="fd-business">([\s\S]*?)<\/script>/);
assert.ok(syntheticScript);
assert.equal(JSON.parse(syntheticScript[1]).profile, syntheticProfile);

console.log(`Built business page audit passed (dist/editor/index.html + ${index.businesses.filter(b => b.status === 'active').length} active businesses).`);
