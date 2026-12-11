import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { completeProfile } from '../helpers/complete-profile';

/**
 * B87: the editor exposes its agent API only after a successful install. `installPage(document, window, createAgents)`
 * (src/app/page-install.ts) is the editor's first step: it installs the page's entry, then makes the agents and puts them on
 * `window.furnidraw` and `window.wardrobeForge`. Checked with a fake document and window; a runtime installs one catalog
 * for good, so each case runs in its own process.
 */
interface Outcome { error: string | null; globals: string[]; same: boolean; madeAfterInstall: boolean | null }

function installPageWith(page: string): Outcome {
  const code = `
    import { readFileSync } from 'node:fs';
    import { installPage } from './src/app/page-install.ts';
    import { activeCatalog } from './src/domain/catalog/active-catalog.ts';
    const html = ${page};
    const match = html.match(/<script type="application\\/json" id="fd-business">([\\s\\S]*?)<\\/script>/);
    const doc = { getElementById: id => id === 'fd-business' && match ? { textContent: match[1] } : null };
    const win = {};
    let madeAfterInstall = null, error = null;
    try {
      installPage(doc, win, () => {
        try { madeAfterInstall = activeCatalog().business === JSON.parse(match[1]).id; } catch { madeAfterInstall = false; }
        return { help: () => 'guide' };
      });
    } catch (e) { error = e.message; }
    process.stdout.write(JSON.stringify({ error, globals: Object.keys(Object.getOwnPropertyDescriptors(win)).sort(),
      same: win.furnidraw !== undefined && win.furnidraw === win.wardrobeForge, madeAfterInstall }));
  `;
  const run = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

const furnidrawPage = `(await import('./src/infrastructure/business/business-page.ts')).withPageEntry(readFileSync('editor.html', 'utf8'),
  await (await import('./scripts/business-directory.ts')).marketingSitePageEntry(['businesses']))`;

test('a page without an entry has no agent API: the install throws first', () => {
  assert.deepEqual(installPageWith(`readFileSync('editor.html', 'utf8')`), {
    error: 'This page has no studio entry.', globals: [], same: false, madeAfterInstall: null,
  });
});

test('a page whose entry does not install has no agent API', () => {
  // A complete profile (B91) whose only problem is its studio's name.
  const profile = JSON.stringify(completeProfile({ studio: { name: '<broken>' } }));
  const broken = `readFileSync('editor.html', 'utf8').replace('</head>',
    '<script type="application/json" id="fd-business">' + JSON.stringify({ id: 'broken', agreement: [], assets: '/business-assets/', profile: ${JSON.stringify(profile)} }) + '</script></head>')`;
  const outcome = installPageWith(broken);
  // The studio's name is refused: the profile does not install.
  assert.match(outcome.error ?? '', /must be plain text/);
  assert.deepEqual({ ...outcome, error: null }, { error: null, globals: [], same: false, madeAfterInstall: null });
});

test('a page whose install succeeds has window.furnidraw and window.wardrobeForge, made after the install', () => {
  assert.deepEqual(installPageWith(furnidrawPage), { error: null, globals: ['furnidraw', 'wardrobeForge'], same: true, madeAfterInstall: true });
});

test('the editor installs and exposes its agents before it mounts, so they stay when WebGL fails', () => {
  const editor = readFileSync(new URL('../../src/app/editor.ts', import.meta.url), 'utf8');
  const install = editor.indexOf('installPage(document,window,');
  assert.ok(install > editor.indexOf('async function main()'), 'inside main(), after nothing else is installed');
  assert.ok(install < editor.indexOf('createDesignWorkspace('), 'before the editor mounts');
  assert.ok(!editor.includes('defineProperty(window'), 'the window gets the agents only through installPage');
  assert.ok(!editor.includes('installCatalog('), 'the page installs only through installPage');
});
