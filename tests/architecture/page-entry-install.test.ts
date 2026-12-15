import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { readPageEntryAgreement } from '../../src/app/marketing-entry';
import { withPageEntry } from '../../src/infrastructure/business/business-page';
import { marketingSitePageEntry } from '../../scripts/business-directory';

/**
 * B86: the page is the only source in the browser. The editor's and the marketing client's install step,
 * `installCatalog(readBusinessCatalogSource(document))`, fails closed on a page without an entry: it throws "This page has
 * no studio entry." (the editor's start-up error page shows the message) and installs nothing. A runtime installs one
 * catalog for good, so each case runs in its own process.
 */
function installStep(page: string): { error: string | null; installed: boolean; agrees: boolean; studio: string | null } {
  const code = `
    import { readFileSync } from 'node:fs';
    import { installCatalog, installedCatalogSource } from './src/domain/catalog/active-catalog.ts';
    import { readBusinessCatalogSource } from './src/app/business-entry.ts';
    import { appAgrees } from './src/app/audience.ts';
    const html = ${page};
    const match = html.match(/<script type="application\\/json" id="fd-business">([\\s\\S]*?)<\\/script>/);
    const doc = { getElementById: id => id === 'fd-business' && match ? { textContent: match[1] } : null };
    let error = null;
    try { installCatalog(readBusinessCatalogSource(doc)); } catch (e) { error = e.message; }
    const source = installedCatalogSource();
    process.stdout.write(JSON.stringify({ error, installed: source !== undefined, agrees: appAgrees('analytics'), studio: source?.profile.studio?.name ?? null }));
  `;
  const run = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

test('a page without an entry fails closed: "This page has no studio entry." and nothing installed', () => {
  assert.deepEqual(installStep(`readFileSync('editor.html', 'utf8')`), {
    error: 'This page has no studio entry.', installed: false, agrees: false, studio: null,
  });
});

test('the page the build writes installs furnidraw\'s entry from the page alone', () => {
  const page = `(await import('./src/infrastructure/business/business-page.ts')).withPageEntry(readFileSync('editor.html', 'utf8'),
    await (await import('./scripts/business-directory.ts')).marketingSitePageEntry(['businesses']))`;
  assert.deepEqual(installStep(page), { error: null, installed: true, agrees: true, studio: 'FurniDraw' });
});

test('readPageEntryAgreement reads the page agreement without installing the full catalog and fails closed when absent', async () => {
  const docFrom = (html: string) => {
    const match = html.match(/<script type="application\/json" id="fd-business">([\s\S]*?)<\/script>/);
    return { getElementById: (id: string) => id === 'fd-business' && match ? { textContent: match[1]! } : null };
  };
  assert.throws(() => readPageEntryAgreement(docFrom(readFileSync('index.html', 'utf8'))), /This page has no studio entry\./);
  const built = withPageEntry(readFileSync('index.html', 'utf8'), await marketingSitePageEntry(['businesses']));
  const agreement = readPageEntryAgreement(docFrom(built));
  assert.ok(agreement.includes('analytics'));
  assert.ok(agreement.includes('marketing-site'));
});
