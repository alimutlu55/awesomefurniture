import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Workers Builds provides the branch and deploys the top of wrangler.jsonc, which is the live site's. A build of develop
 * puts the development site's settings (`env.dev`) there, in its disposable checkout; `env.dev` names every binding of
 * its own (tests/cloudflare-build.test.cjs), as `wrangler deploy --env dev` needs it to. Every other build keeps the file: main, local ones, and the branches Cloudflare only previews. */
export async function prepareCloudflareBuild(branch, configPath = resolve('wrangler.jsonc')) {
  if (branch !== 'develop') return;
  const config = JSON.parse((await readFile(configPath, 'utf8')).replace(/^\s*\/\/.*$/gm, ''));
  const site = { ...config, ...config.env.dev };
  await writeFile(configPath, JSON.stringify(site, null, 2) + '\n');
  console.log(`Cloudflare branch ${branch}: ${site.name}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await prepareCloudflareBuild(process.env.WORKERS_CI_BRANCH);
}
