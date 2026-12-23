const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, readFile, writeFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

/** What `wrangler deploy --env dev` takes from the top of the file, or what is no setting of a site. Everything else, every
 * binding above all, is each site's own: left out of `env.dev`, the development site would get the live one's. */
const SHARED = ['$schema', 'name', 'keep_vars', 'compatibility_date', 'main', 'assets', 'observability', 'triggers', 'env', 'previews'];
const settings = source => JSON.parse(source.replace(/^\s*\/\/.*$/gm, ''));

test('a build of develop deploys the development site with its own settings; every other build keeps the shared config', async () => {
  const { prepareCloudflareBuild } = await import('../scripts/prepare-cloudflare-build.mjs');
  const dir = await mkdtemp(join(tmpdir(), 'wardrobe-cloudflare-'));
  const path = join(dir, 'wrangler.jsonc');
  const source = await readFile(join(__dirname, '../wrangler.jsonc'), 'utf8');
  try {
    await writeFile(path, source);
    for (const branch of ['main', undefined, 'feature/test', 'toString']) {
      await prepareCloudflareBuild(branch, path);
      assert.equal(await readFile(path, 'utf8'), source, 'live, local and preview builds keep their configuration');
    }
    const live = settings(source);
    assert.deepEqual([live.name, live.vars.SUPABASE_URL], ['furnidraw-prod', 'https://yqeimymddjhqeghgpjcl.supabase.co']);
    await prepareCloudflareBuild('develop', path);
    const dev = settings(await readFile(path, 'utf8'));
    assert.deepEqual([dev.name, dev.vars.SUPABASE_URL, dev.main, dev.assets], ['awesomefurniture-dev', 'https://bcsdsuznpgnfyxzsaqzb.supabase.co', live.main, live.assets]);
    // What both sites have by name on one Cloudflare account is never the live one's.
    for (const named of [site => site.r2_buckets[0].bucket_name, site => site.workflows[0].name]) assert.notEqual(named(dev), named(live));
    for (const setting of Object.keys(live).filter(key => !SHARED.includes(key))) assert.deepEqual(dev[setting], live.env.dev[setting], `env.dev names its own ${setting}`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
