import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildBusinessDirectory, marketingSitePageEntry, resolveDevBusinessHost } from '../../scripts/business-directory';
import { pageEntryScript, withPageEntry } from '../../src/setup/infrastructure/business/business-page';
import { auditBuiltBusinessDist } from '../../scripts/check-business-build.mjs';
import { startDevServer } from '../../scripts/vite-dev-server.mjs';
import { auditPublicAssets } from '../../scripts/security-build';
import { completeProfile } from '../helpers/complete-profile';

function withTempDir(fn: (dir: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'furnidraw-biz-build-'));
  return fn(dir).finally(() => rmSync(dir, { recursive: true, force: true }));
}

test('buildBusinessDirectory validates and copies the fixture folder and passes auditPublicAssets', async () => {
  await withTempDir(async out => {
    const index = await buildBusinessDirectory({
      sourceDirs: [resolve('businesses'), resolve('tests/fixtures/businesses')],
      outputDir: out,
    });
    assert.deepEqual(index.businesses.map(b => b.id), ['furnidraw', 'joinery', 'kitchen-studio', 'minimal', 'closed']);

    const emittedIndex = JSON.parse(readFileSync(join(out, '_businesses/index.json'), 'utf8'));
    assert.equal(emittedIndex.businesses.length, 5);
    // furnidraw's own record (B86): its profile is copied, it has no assets folder, and nothing is copied for one.
    assert.equal(emittedIndex.businesses[0].profile, 'furnidraw/profile.json');
    assert.equal(emittedIndex.businesses[0].assets, 'furnidraw/assets/');
    assert.deepEqual(emittedIndex.businesses[0].studio, { name: 'FurniDraw' });
    assert.equal(
      readFileSync(join(out, '_businesses/furnidraw/profile.json'), 'utf8'),
      readFileSync(resolve('businesses/furnidraw/profile.json'), 'utf8'),
    );
    assert.equal(existsSync(join(out, '_businesses/furnidraw/assets')), false);
    // Every record carries its own hosts, and the index the development mapping (B89).
    assert.deepEqual(emittedIndex.businesses.map((b: { id: string; hosts: string[] }) => [b.id, b.hosts]), [
      ['furnidraw', ['furnidraw.com', 'www.furnidraw.com']],
      ['joinery', []], ['kitchen-studio', []], ['minimal', []], ['closed', []],
    ]);
    assert.deepEqual(emittedIndex.development, {
      entry: 'furnidraw', hosts: ['localhost', '127.0.0.1', '[::1]'], hostSuffixes: ['.workers.dev'],
    });
    assert.equal(emittedIndex.businesses[1].profile, 'joinery/profile.json');
    assert.equal(emittedIndex.businesses[1].assets, 'joinery/assets/');
    assert.deepEqual(emittedIndex.businesses[1].studio, {
      name: 'Atelier du Bois',
      logo: '/business-assets/studio/atelier-du-bois.png',
      accent: '#315d49',
    });
    assert.deepEqual(emittedIndex.businesses[2].studio, {
      name: 'Nordic Kitchen Studio',
      accent: '#b45309',
    });

    const joineryProfile = readFileSync(join(out, '_businesses/joinery/profile.json'), 'utf8');
    assert.equal(joineryProfile, readFileSync(resolve('tests/fixtures/businesses/joinery.json'), 'utf8'));

    // Every joinery asset file is copied.
    for (const rel of [
      'studio/atelier-du-bois.png',
      'textures/oak.webp',
      'hardware/hinge-110.webp',
      'hardware/oak-bar.webp',
    ]) {
      assert.ok(readFileSync(join(out, '_businesses/joinery/assets', rel)).byteLength > 0, rel);
    }

    // auditPublicAssets accepts the emitted _businesses folder.
    await auditPublicAssets(out);
  });
});

test('buildBusinessDirectory fails naming the business and path on bad profile, missing studio name, missing asset, and platform-only agreement', async () => {
  const validBase = completeProfile({
    studio: { name: 'Test Woodwork' },
  });

  // 1. Bad profile
  await withTempDir(async dir => {
    const src = join(dir, 'src'), out = join(dir, 'out');
    mkdirSync(src, { recursive: true });
    writeFileSync(join(src, 'bad.json'), JSON.stringify(completeProfile({ studio: { name: 'Bad', unknownField: 123 } })));
    writeFileSync(join(src, 'directory.json'), JSON.stringify({
      businesses: [{ id: 'badbiz', status: 'active', name: 'Bad', agreement: ['studio'], profile: 'bad.json', assets: 'assets/badbiz/' }],
    }));
    await assert.rejects(
      () => buildBusinessDirectory({ sourceDirs: [src], outputDir: out }),
      (error: Error) => /badbiz/.test(error.message) && /unknownField/.test(error.message),
    );
  });

  // 2. Missing studio.name
  await withTempDir(async dir => {
    const src = join(dir, 'src'), out = join(dir, 'out');
    mkdirSync(src, { recursive: true });
    writeFileSync(join(src, 'nameless.json'), JSON.stringify(completeProfile()));
    writeFileSync(join(src, 'directory.json'), JSON.stringify({
      businesses: [{ id: 'nameless', status: 'active', name: 'Nameless', agreement: ['studio'], profile: 'nameless.json', assets: 'assets/nameless/' }],
    }));
    await assert.rejects(
      () => buildBusinessDirectory({ sourceDirs: [src], outputDir: out }),
      (error: Error) => /nameless/.test(error.message) && /studio\.name/.test(error.message),
    );
  });

  // 3. Missing asset file
  await withTempDir(async dir => {
    const src = join(dir, 'src'), out = join(dir, 'out');
    mkdirSync(src, { recursive: true });
    writeFileSync(join(src, 'logo.json'), JSON.stringify(completeProfile({
      studio: { name: 'Missing Logo Co', logo: 'asset:studio/missing.png' },
    })));
    writeFileSync(join(src, 'directory.json'), JSON.stringify({
      businesses: [{ id: 'nologo', status: 'active', name: 'Missing Logo Co', agreement: ['studio'], profile: 'logo.json', assets: 'assets/nologo/' }],
    }));
    await assert.rejects(
      () => buildBusinessDirectory({ sourceDirs: [src], outputDir: out }),
      (error: Error) => /nologo/.test(error.message) && /studio\.logo/.test(error.message) && /missing\.png/.test(error.message),
    );
  });

  // 3b. Asset pointing to a directory instead of a regular file
  await withTempDir(async dir => {
    const src = join(dir, 'src'), out = join(dir, 'out');
    mkdirSync(join(src, 'assets/dirlogo/studio/logo.png'), { recursive: true });
    writeFileSync(join(src, 'dirlogo.json'), JSON.stringify(completeProfile({
      studio: { name: 'Directory Logo Co', logo: 'asset:studio/logo.png' },
    })));
    writeFileSync(join(src, 'directory.json'), JSON.stringify({
      businesses: [{ id: 'dirlogo', status: 'active', name: 'Directory Logo Co', agreement: ['studio'], profile: 'dirlogo.json', assets: 'assets/dirlogo/' }],
    }));
    await assert.rejects(
      () => buildBusinessDirectory({ sourceDirs: [src], outputDir: out }),
      (error: Error) => /dirlogo/.test(error.message) && /studio\.logo/.test(error.message),
    );
  });

  // 4. Operator-granted agreement keys
  for (const [granted, label] of [['price-estimates', 'Price estimates'], ['marketing-site', 'Marketing site']] as const) {
    await withTempDir(async dir => {
      const src = join(dir, 'src'), out = join(dir, 'out');
      mkdirSync(src, { recursive: true });
      writeFileSync(join(src, 'ok.json'), JSON.stringify(validBase));
      writeFileSync(join(src, 'directory.json'), JSON.stringify({
        businesses: [{ id: 'priced', status: 'active', name: 'Priced', agreement: ['studio', granted], profile: 'ok.json', assets: 'assets/priced/' }],
      }));
      await assert.rejects(
        () => buildBusinessDirectory({ sourceDirs: [src], outputDir: out }),
        (error: Error) => /priced/.test(error.message)
          && error.message.includes(`${label} is granted by the operator only and cannot be agreed in the pilot directory (B61)`),
        `expected buildBusinessDirectory to reject operator-granted feature "${granted}"`,
      );
    });
  }

  // 5. Pilot feature limits (credits and what requires it: drawings, ai-images) rejected via feature registry for any new
  //    business, with B38's message.
  for (const [forbidden, message] of [
    ['credits', 'Credits requires per-business credits (B61) and cannot be agreed yet'],
    ['drawings', 'Technical drawings requires Credits, which requires per-business credits (B61) and cannot be agreed yet'],
    ['ai-images', 'AI images requires Credits, which requires per-business credits (B61) and cannot be agreed yet'],
  ] as const) {
    await withTempDir(async dir => {
      const src = join(dir, 'src'), out = join(dir, 'out');
      mkdirSync(src, { recursive: true });
      writeFileSync(join(src, 'newbiz.json'), JSON.stringify(validBase));
      writeFileSync(join(src, 'directory.json'), JSON.stringify({
        businesses: [{ id: 'newbiz', status: 'active', name: 'New Biz', agreement: ['studio', forbidden], profile: 'newbiz.json', assets: 'assets/newbiz/' }],
      }));
      await assert.rejects(
        () => buildBusinessDirectory({ sourceDirs: [src], outputDir: out }),
        (error: Error) => /newbiz/.test(error.message) && error.message.includes(message),
        `expected buildBusinessDirectory to reject pilot-disallowed feature "${forbidden}"`,
      );
    });
  }

  // 6. B38: a pilot record may agree sharing, account and analytics (its designs and events belong to its business).
  await withTempDir(async dir => {
    const src = join(dir, 'src'), out = join(dir, 'out');
    mkdirSync(src, { recursive: true });
    writeFileSync(join(src, 'newbiz.json'), JSON.stringify(validBase));
    writeFileSync(join(src, 'directory.json'), JSON.stringify({
      businesses: [{ id: 'newbiz', status: 'active', name: 'New Biz', agreement: ['studio', 'sharing', 'account', 'analytics'], profile: 'newbiz.json', assets: 'assets/newbiz/' }],
    }));
    const index = await buildBusinessDirectory({ sourceDirs: [src], outputDir: out });
    assert.deepEqual(index.businesses[0]!.agreement, ['studio', 'sharing', 'account', 'analytics']);
  });
});

test('a record\'s pilot limits are its own: pilot false may agree price-estimates, pilot omitted may not (B86)', async () => {
  const profile = completeProfile({ studio: { name: 'Operator Woodwork' } });
  // pilot: false holds an operator grant and the features that need a business id.
  await withTempDir(async dir => {
    const src = join(dir, 'src'), out = join(dir, 'out');
    mkdirSync(src, { recursive: true });
    writeFileSync(join(src, 'op.json'), JSON.stringify(profile));
    writeFileSync(join(src, 'directory.json'), JSON.stringify({
      businesses: [{ id: 'operator', status: 'active', name: 'Operator', pilot: false, agreement: ['studio', 'price-estimates', 'account', 'analytics'], profile: 'op.json' }],
    }));
    const index = await buildBusinessDirectory({ sourceDirs: [src], outputDir: out });
    assert.deepEqual(index.businesses.map(b => b.id), ['operator']);
    assert.deepEqual(index.businesses[0]!.agreement, ['studio', 'price-estimates', 'account', 'analytics']);
  });
  // pilot omitted (and pilot: true) keep the pilot limits.
  for (const pilot of [undefined, true]) {
    await withTempDir(async dir => {
      const src = join(dir, 'src'), out = join(dir, 'out');
      mkdirSync(src, { recursive: true });
      writeFileSync(join(src, 'op.json'), JSON.stringify(profile));
      writeFileSync(join(src, 'directory.json'), JSON.stringify({
        businesses: [{ id: 'piloted', status: 'active', name: 'Piloted', ...(pilot === undefined ? {} : { pilot }), agreement: ['studio', 'price-estimates'], profile: 'op.json' }],
      }));
      await assert.rejects(
        () => buildBusinessDirectory({ sourceDirs: [src], outputDir: out }),
        (error: Error) => /piloted/.test(error.message)
          && error.message.includes('Price estimates is granted by the operator only and cannot be agreed in the pilot directory (B61)'),
        `expected pilot ${String(pilot)} to refuse price-estimates`,
      );
    });
  }
  // pilot must be a boolean.
  await withTempDir(async dir => {
    const src = join(dir, 'src'), out = join(dir, 'out');
    mkdirSync(src, { recursive: true });
    writeFileSync(join(src, 'op.json'), JSON.stringify(profile));
    writeFileSync(join(src, 'directory.json'), JSON.stringify({
      businesses: [{ id: 'odd', status: 'active', name: 'Odd', pilot: 'no', agreement: ['studio'], profile: 'op.json' }],
    }));
    await assert.rejects(
      () => buildBusinessDirectory({ sourceDirs: [src], outputDir: out }),
      (error: Error) => /odd/.test(error.message) && /pilot must be true or false/.test(error.message),
    );
  });
});

test('assets is optional: a record without it copies nothing and may reference no asset (B86)', async () => {
  await withTempDir(async dir => {
    const src = join(dir, 'src'), out = join(dir, 'out');
    mkdirSync(src, { recursive: true });
    writeFileSync(join(src, 'plain.json'), JSON.stringify(completeProfile({ studio: { name: 'Plain Woodwork' } })));
    writeFileSync(join(src, 'directory.json'), JSON.stringify({
      businesses: [{ id: 'plain', status: 'active', name: 'Plain Woodwork', agreement: ['studio'], profile: 'plain.json' }],
    }));
    const index = await buildBusinessDirectory({ sourceDirs: [src], outputDir: out });
    assert.equal(index.businesses[0]!.assets, 'plain/assets/');
    assert.equal(existsSync(join(out, '_businesses/plain/assets')), false, 'nothing is copied');
    assert.equal(readFileSync(join(out, '_businesses/plain/profile.json'), 'utf8'), readFileSync(join(src, 'plain.json'), 'utf8'));
  });
  await withTempDir(async dir => {
    const src = join(dir, 'src'), out = join(dir, 'out');
    mkdirSync(src, { recursive: true });
    writeFileSync(join(src, 'logo.json'), JSON.stringify(completeProfile({ studio: { name: 'Logo Woodwork', logo: 'asset:studio/logo.png' } })));
    writeFileSync(join(src, 'directory.json'), JSON.stringify({
      businesses: [{ id: 'logoless', status: 'active', name: 'Logo Woodwork', agreement: ['studio'], profile: 'logo.json' }],
    }));
    await assert.rejects(
      () => buildBusinessDirectory({ sourceDirs: [src], outputDir: out }),
      (error: Error) => /logoless/.test(error.message) && /studio\.logo/.test(error.message) && /no assets folder/.test(error.message),
    );
  });
});

test('only one entry may hold the marketing site, across every source directory (B86)', async () => {
  await withTempDir(async dir => {
    const first = join(dir, 'first'), second = join(dir, 'second'), out = join(dir, 'out');
    for (const [src, id] of [[first, 'site-a'], [second, 'site-b']] as const) {
      mkdirSync(src, { recursive: true });
      writeFileSync(join(src, 'site.json'), JSON.stringify(completeProfile({ studio: { name: `Site ${id}` } })));
      writeFileSync(join(src, 'directory.json'), JSON.stringify({
        businesses: [{ id, status: 'active', name: `Site ${id}`, pilot: false, agreement: ['studio', 'marketing-site'], profile: 'site.json' }],
      }));
    }
    // One holder builds.
    const one = await buildBusinessDirectory({ sourceDirs: [first], outputDir: out });
    assert.deepEqual(one.businesses.map(b => b.id), ['site-a']);
    // A second holder in another source directory is refused, by the build and by the page stamp alike.
    await assert.rejects(
      () => buildBusinessDirectory({ sourceDirs: [first, second], outputDir: out }),
      (error: Error) => error.message.includes('only one entry may hold the marketing site: site-a, site-b'),
    );
    await assert.rejects(
      () => marketingSitePageEntry([first, second]),
      (error: Error) => error.message.includes('only one entry may hold the marketing site: site-a, site-b'),
    );
  });
  // A suspended holder counts: beside an active one it is a second holder, and alone it is refused as not active.
  await withTempDir(async dir => {
    const active = join(dir, 'active'), suspended = join(dir, 'suspended'), out = join(dir, 'out');
    for (const [src, id, status] of [[active, 'site-a', 'active'], [suspended, 'site-z', 'suspended']] as const) {
      mkdirSync(src, { recursive: true });
      writeFileSync(join(src, 'site.json'), JSON.stringify(completeProfile({ studio: { name: `Site ${id}` } })));
      writeFileSync(join(src, 'directory.json'), JSON.stringify({
        businesses: [{ id, status, name: `Site ${id}`, pilot: false, agreement: ['studio', 'marketing-site'], profile: 'site.json' }],
      }));
    }
    for (const run of [
      () => buildBusinessDirectory({ sourceDirs: [active, suspended], outputDir: out }),
      () => marketingSitePageEntry([active, suspended]),
    ]) {
      await assert.rejects(run, (error: Error) => error.message.includes('only one entry may hold the marketing site: site-a, site-z'));
    }
    for (const run of [
      () => buildBusinessDirectory({ sourceDirs: [suspended], outputDir: out }),
      () => marketingSitePageEntry([suspended]),
    ]) {
      await assert.rejects(run, (error: Error) => error.message.includes("the marketing site's entry must be active: site-z"));
    }
  });
});

/** Writes a source directory with `directory.json` and one shared profile, for the host refusals below. */
function writeSource(src: string, directory: object): void {
  mkdirSync(src, { recursive: true });
  writeFileSync(join(src, 'p.json'), JSON.stringify(completeProfile({ studio: { name: 'Hosted Woodwork' } })));
  writeFileSync(join(src, 'directory.json'), JSON.stringify(directory));
}
const hosted = (id: string, hosts: unknown, extra: object = {}) =>
  ({ id, status: 'active', name: id, pilot: false, agreement: ['studio'], profile: 'p.json', hosts, ...extra });
const labelled = (id: string, extra: object = {}) => ({ id, status: 'active', name: id, agreement: ['studio'], profile: 'p.json', ...extra });
const DEVELOPMENT = { entry: 'site', hosts: ['localhost', '127.0.0.1', '[::1]'], hostSuffixes: ['.workers.dev'] };

test('a record\'s own hosts and the development mapping are written to the index (B89)', async () => {
  await withTempDir(async dir => {
    const src = join(dir, 'src'), out = join(dir, 'out');
    writeSource(src, { businesses: [hosted('site', ['site.example', 'www.site.example']), labelled('plain', { pilot: false })], development: DEVELOPMENT });
    const index = await buildBusinessDirectory({ sourceDirs: [src], outputDir: out });
    assert.deepEqual(index.businesses.map(b => [b.id, b.hosts]), [['site', ['site.example', 'www.site.example']], ['plain', []]]);
    assert.deepEqual(index.development, DEVELOPMENT);
    assert.deepEqual(JSON.parse(readFileSync(join(out, '_businesses/index.json'), 'utf8')).development, DEVELOPMENT);
  });
  // A source with no development mapping serves no development host: the index has none.
  await withTempDir(async dir => {
    const src = join(dir, 'src'), out = join(dir, 'out');
    writeSource(src, { businesses: [labelled('plain')] });
    assert.equal((await buildBusinessDirectory({ sourceDirs: [src], outputDir: out })).development, undefined);
  });
});

test('the build refuses bad hosts and a bad development mapping (B89 decisions 1 and 2)', async () => {
  const cases: [string, (dir: string) => string[], RegExp][] = [
    ['a host that is not a host name', dir => { writeSource(join(dir, 'a'), { businesses: [hosted('site', ['https://site.example'])] }); return [join(dir, 'a')]; },
      /"https:\/\/site\.example" is not a host name/],
    ['a host with a port', dir => { writeSource(join(dir, 'a'), { businesses: [hosted('site', ['site.example:443'])] }); return [join(dir, 'a')]; },
      /"site\.example:443" is not a host name/],
    ['a wildcard host', dir => { writeSource(join(dir, 'a'), { businesses: [hosted('site', ['*.site.example'])] }); return [join(dir, 'a')]; },
      /"\*\.site\.example" is not a host name/],
    ['an uppercase host', dir => { writeSource(join(dir, 'a'), { businesses: [hosted('site', ['Site.example'])] }); return [join(dir, 'a')]; },
      /"Site\.example" is not a host name/],
    ['hosts that are not a list', dir => { writeSource(join(dir, 'a'), { businesses: [hosted('site', 'site.example')] }); return [join(dir, 'a')]; },
      /hosts must be a list of host names/],
    ['a host twice in one record', dir => { writeSource(join(dir, 'a'), { businesses: [hosted('site', ['site.example', 'site.example'])] }); return [join(dir, 'a')]; },
      /host "site\.example" is listed twice/],
    ['a host in two records', dir => {
      writeSource(join(dir, 'a'), { businesses: [hosted('site', ['site.example'])] });
      writeSource(join(dir, 'b'), { businesses: [hosted('other', ['site.example'])] });
      return [join(dir, 'a'), join(dir, 'b')];
    }, /host "site\.example" is listed by both site and other/],
    ['a development host as a record\'s own', dir => {
      writeSource(join(dir, 'a'), { businesses: [hosted('site', ['localhost'])], development: DEVELOPMENT });
      return [join(dir, 'a')];
    }, /"localhost" is a development host and may not be site's own/],
    ['a host under a development suffix as a record\'s own', dir => {
      writeSource(join(dir, 'a'), { businesses: [hosted('site', ['preview.site.workers.dev'])], development: DEVELOPMENT });
      return [join(dir, 'a')];
    }, /"preview\.site\.workers\.dev" is a development host and may not be site's own/],
    ['hosts on a pilot record (the fixtures)', dir => {
      writeSource(join(dir, 'a'), { businesses: [labelled('pilot', { hosts: ['pilot.example'] })] });
      return [join(dir, 'a')];
    }, /"pilot".*a pilot record may not list hosts/],
    ['development in two source directories', dir => {
      writeSource(join(dir, 'a'), { businesses: [hosted('site', [])], development: DEVELOPMENT });
      writeSource(join(dir, 'b'), { businesses: [hosted('other', [])], development: { ...DEVELOPMENT, hosts: [], hostSuffixes: [] } });
      return [join(dir, 'a'), join(dir, 'b')];
    }, /only one source directory may map the development hosts/],
    ['development in a pilot directory (the fixtures)', dir => {
      writeSource(join(dir, 'a'), { businesses: [hosted('site', [])] });
      writeSource(join(dir, 'b'), { businesses: [labelled('pilot')], development: DEVELOPMENT });
      return [join(dir, 'a'), join(dir, 'b')];
    }, /a pilot directory may not map the development hosts/],
    ['a development entry that names no record', dir => {
      writeSource(join(dir, 'a'), { businesses: [hosted('other', [])], development: DEVELOPMENT });
      return [join(dir, 'a')];
    }, /development\.entry "site" names no active record/],
    ['a development entry that is suspended', dir => {
      writeSource(join(dir, 'a'), { businesses: [hosted('site', [], { status: 'suspended' })], development: DEVELOPMENT });
      return [join(dir, 'a')];
    }, /development\.entry "site" names no active record/],
    ['a development host that is not a host name', dir => {
      writeSource(join(dir, 'a'), { businesses: [hosted('site', [])], development: { ...DEVELOPMENT, hosts: ['localhost:5173'] } });
      return [join(dir, 'a')];
    }, /"localhost:5173" is not a host name/],
    ['a development suffix without its dot', dir => {
      writeSource(join(dir, 'a'), { businesses: [hosted('site', [])], development: { ...DEVELOPMENT, hostSuffixes: ['workers.dev'] } });
      return [join(dir, 'a')];
    }, /"workers\.dev" is not a host suffix/],
  ];
  for (const [name, setUp, message] of cases) {
    await withTempDir(async dir => {
      const sourceDirs = setUp(dir);
      await assert.rejects(() => buildBusinessDirectory({ sourceDirs, outputDir: join(dir, 'out') }),
        (error: Error) => message.test(error.message), `expected the build to refuse ${name}`);
    });
  }
});

test('a production build fails without an active marketing-site entry that lists hosts (B89 decision 7)', async () => {
  const site = (hosts?: string[]) => ({
    id: 'site', status: 'active', name: 'Site', pilot: false, agreement: ['studio', 'marketing-site'], profile: 'p.json', ...(hosts ? { hosts } : {}),
  });
  for (const businesses of [[labelled('plain')], [site()], [site([])]]) {
    await withTempDir(async dir => {
      writeSource(join(dir, 'src'), { businesses });
      await assert.rejects(() => buildBusinessDirectory({ sourceDirs: [join(dir, 'src')], outputDir: join(dir, 'out'), production: true }),
        (error: Error) => /a production build needs an active marketing-site entry that lists hosts/.test(error.message));
      // A preview build still builds: production alone needs the site's hosts.
      await buildBusinessDirectory({ sourceDirs: [join(dir, 'src')], outputDir: join(dir, 'out') });
    });
  }
  await withTempDir(async dir => {
    writeSource(join(dir, 'src'), { businesses: [site(['site.example'])] });
    const index = await buildBusinessDirectory({ sourceDirs: [join(dir, 'src')], outputDir: join(dir, 'out'), production: true });
    assert.deepEqual(index.businesses[0]!.hosts, ['site.example']);
  });
  // The repository's own production directory passes.
  await withTempDir(async dir => {
    await buildBusinessDirectory({ sourceDirs: [resolve('businesses')], outputDir: dir, production: true });
  });
});

test('resolveDevBusinessHost isolates broken profiles and enforces the same pilot limits as the build', async () => {
  await withTempDir(async dir => {
    const src = join(dir, 'src');
    mkdirSync(src, { recursive: true });
    writeFileSync(join(src, 'good.json'), JSON.stringify(completeProfile({ studio: { name: 'Good Woodwork', accent: '#123456' } })));
    writeFileSync(join(src, 'broken.json'), '{ invalid json');
    writeFileSync(join(src, 'shared.json'), JSON.stringify(completeProfile({ studio: { name: 'Shared Woodwork' } })));
    writeFileSync(join(src, 'directory.json'), JSON.stringify({
      businesses: [
        { id: 'good', status: 'active', name: 'Good Woodwork', agreement: ['studio'], profile: 'good.json', assets: 'assets/good/' },
        { id: 'broken', status: 'active', name: 'Broken Woodwork', agreement: ['studio'], profile: 'broken.json', assets: 'assets/broken/' },
        { id: 'shared', status: 'active', name: 'Shared Woodwork', agreement: ['studio', 'sharing'], profile: 'shared.json', assets: 'assets/shared/' },
        { id: 'priced', status: 'active', name: 'Priced Woodwork', agreement: ['studio', 'price-estimates'], profile: 'shared.json', assets: 'assets/priced/' },
        { id: 'marketed', status: 'active', name: 'Marketed Woodwork', agreement: ['studio', 'marketing-site'], profile: 'shared.json', assets: 'assets/marketed/' },
        { id: 'tracked', status: 'active', name: 'Tracked Woodwork', agreement: ['studio', 'analytics'], profile: 'shared.json', assets: 'assets/tracked/' },
        { id: 'paid', status: 'active', name: 'Paid Woodwork', agreement: ['studio', 'credits'], profile: 'shared.json', assets: 'assets/paid/' },
      ],
    }));

    // localhost and a healthy studio are unaffected by a sibling broken profile or bad agreement.
    // A source without a development mapping serves no development host (B89).
    assert.deepEqual((await resolveDevBusinessHost('localhost:5173', [src])).answer, { kind: 'unknown' });
    const good = await resolveDevBusinessHost('good.localhost:5173', [src]);
    assert.equal(good.answer.kind, 'entry');
    if (good.answer.kind === 'entry') {
      assert.equal(good.answer.entry.studio.name, 'Good Woodwork');
      assert.equal(good.answer.entry.studio.accent, '#123456');
    }
    // With the repository's own directory, localhost is furnidraw's, as in the Worker, and furnidraw.localhost unknown.
    const local = await resolveDevBusinessHost('localhost:5173', [resolve('businesses'), src]);
    assert.equal(local.answer.kind === 'entry' && local.answer.entry.id, 'furnidraw');
    assert.deepEqual((await resolveDevBusinessHost('furnidraw.localhost:5173', [resolve('businesses'), src])).answer, { kind: 'unknown' });

    // The broken profile fails only on its own host.
    await assert.rejects(
      () => resolveDevBusinessHost('broken.localhost:5173', [src]),
      (error: Error) => /broken/.test(error.message) && /invalid JSON/.test(error.message),
    );

    // The pilot limits are enforced in dev just like in the build; since B38 sharing and analytics are allowed.
    assert.equal((await resolveDevBusinessHost('shared.localhost:5173', [src])).answer.kind, 'entry');
    assert.equal((await resolveDevBusinessHost('tracked.localhost:5173', [src])).answer.kind, 'entry');
    for (const [host, message] of [
      ['priced', 'Price estimates is granted by the operator only and cannot be agreed in the pilot directory (B61)'],
      ['marketed', 'Marketing site is granted by the operator only and cannot be agreed in the pilot directory (B61)'],
      ['paid', 'Credits requires per-business credits (B61) and cannot be agreed yet'],
    ] as const) {
      await assert.rejects(
        () => resolveDevBusinessHost(`${host}.localhost:5173`, [src]),
        (error: Error) => error.message.includes(`"${host}"`) && error.message.includes(message),
        `expected the dev server to refuse ${host}`,
      );
    }
  });
});

test('Vite dev middleware chain enforces business routing before API and static handlers (D13)', async () => {
  const { server, port, request, close } = await startDevServer();
  try {
    // The config the check builds does not watch the file system.
    assert.equal(Object.keys(server.watcher.getWatched()).length, 0, 'the dev server for checks must not watch files');

    // A business host without `account` answers 404 on /api/design-images (never reaches designImageDev).
    const apiRes = await request(`http://minimal.localhost:${port}/api/design-images`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(apiRes.status, 404, 'a business host without account must return 404 on /api/design-images before designImageDev');
    // Since B38 joinery agrees `account`, so its /api/* reaches the API (B89); B90 refuses a feature's endpoint there.
    const joineryApi = await request(`http://joinery.localhost:${port}/api/design-images`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.notEqual(joineryApi.status, 404, 'joinery agrees account: its /api/* is served by the API');

    // Raw studio source files must be blocked on both business and platform hosts, including Vite /@fs/ paths (D13).
    for (const url of [
      `http://joinery.localhost:${port}/tests/fixtures/businesses/kitchen-studio.json`,
      `http://joinery.localhost:${port}/businesses/directory.json`,
      `http://localhost:${port}/businesses/directory.json`,
      `http://localhost:${port}/tests/fixtures/businesses/joinery.json`,
      `http://joinery.localhost:${port}/llms.txt`,
    ]) {
      const res = await request(url);
      assert.equal(res.status, 404, `${url} must return 404`);
    }

    // Vite filesystem layer (server.fs.deny) denies private studio files even via /@fs/ and keeps Vite defaults.
    assert.ok(server.config.server.fs.deny.includes('.env'), 'retains Vite default .env fs.deny rule');
    assert.ok(server.config.server.fs.deny.includes('**/.git/**'), 'retains Vite default .git fs.deny rule');
    for (const absPath of [
      resolve('businesses/directory.json'),
      resolve('tests/fixtures/businesses/joinery.json'),
    ]) {
      const fsRes = await request(`http://localhost:${port}/@fs${absPath}`);
      assert.ok(fsRes.status === 403 || fsRes.status === 404, `/@fs${absPath} must be denied (got ${fsRes.status})`);
    }

    // Business host root still serves the studio page without /llms.txt, with exactly one #fd-business, its own (B86).
    const entryIds = (html: string) => [...html.matchAll(/<script type="application\/json" id="fd-business">([\s\S]*?)<\/script>/g)]
      .map(match => (JSON.parse(match[1]!) as { id: string }).id);
    const pageRes = await request(`http://joinery.localhost:${port}/`);
    assert.equal(pageRes.status, 200);
    const pageHtml = pageRes.text;
    assert.match(pageHtml, /<title>Atelier du Bois<\/title>/);
    assert.ok(!pageHtml.includes('/llms.txt'), 'business page must not reference /llms.txt');
    assert.deepEqual(entryIds(pageHtml), ['joinery']);

    // Every page the dev server makes on localhost carries the marketing-site entry verbatim, once (B86).
    const siteScript = pageEntryScript(await marketingSitePageEntry([resolve('businesses')]));
    for (const path of ['/', '/editor.html', '/editor/', '/guides/', '/examples/multiple-editors.html']) {
      const res = await request(`http://localhost:${port}${path}`);
      assert.equal(res.status, 200, path);
      assert.equal(res.text.split(siteScript).length - 1, 1, `${path} carries furnidraw's entry once`);
      assert.deepEqual(entryIds(res.text), ['furnidraw'], path);
    }

    // The development hosts are furnidraw's entry, as in the Worker (B89): its built pages, robots and API, no business
    // assets; a label for a record with hosts is unknown.
    for (const host of ['localhost', '127.0.0.1', '[::1]']) {
      const headers = { Host: `${host}:${port}` };
      const home = await request(`http://localhost:${port}/`, { headers });
      assert.equal(home.status, 200, host);
      assert.deepEqual(entryIds(home.text), ['furnidraw'], host);
      const robots = await request(`http://localhost:${port}/robots.txt`, { headers });
      assert.equal(robots.status, 200, host);
      assert.match(robots.text, /Sitemap: https:\/\/furnidraw\.com\/sitemap\.xml/, `${host}: the marketing site's robots`);
      const api = await request(`http://localhost:${port}/api/missing`, { headers });
      assert.notEqual(api.text, 'Not found', `${host}: /api/* reaches the API`);
      const asset = await request(`http://localhost:${port}/business-assets/studio/atelier-du-bois.png`, { headers });
      assert.equal(asset.status, 404, `${host}: furnidraw has no business assets`);
    }
    assert.equal((await request(`http://furnidraw.localhost:${port}/`)).status, 404, 'furnidraw.localhost stays unknown');
  } finally {
    await close();
  }
});

test('auditBuiltBusinessDist accepts valid studio names containing HTML entities like Mills & Joinery and literal &lt;', async () => {
  await withTempDir(async dir => {
    const src = join(dir, 'src'), dist = join(dir, 'dist');
    mkdirSync(src, { recursive: true });
    mkdirSync(join(dist, 'editor'), { recursive: true });
    // The built page carries the marketing-site entry (B86).
    writeFileSync(join(dist, 'editor/index.html'),
      withPageEntry(readFileSync(resolve('editor.html'), 'utf8'), await marketingSitePageEntry([resolve('businesses')])));
    writeFileSync(join(dist, 'manifest.json'), readFileSync(resolve('public/manifest.json'), 'utf8'));
    writeFileSync(join(src, 'mills.json'), JSON.stringify(completeProfile({
      studio: { name: 'Mills & Joinery', accent: '#234567' },
    })));
    writeFileSync(join(src, 'literal-entity.json'), JSON.stringify(completeProfile({
      studio: { name: 'Mills &lt; Joinery', accent: '#234567' },
    })));
    writeFileSync(join(src, 'directory.json'), JSON.stringify({
      businesses: [
        { id: 'mills', status: 'active', name: 'Mills & Joinery', agreement: ['studio'], profile: 'mills.json', assets: 'assets/mills/' },
        { id: 'literal-entity', status: 'active', name: 'Mills &lt; Joinery', agreement: ['studio'], profile: 'literal-entity.json', assets: 'assets/literal-entity/' },
      ],
    }));
    await buildBusinessDirectory({ sourceDirs: [resolve('businesses'), src], outputDir: dist });
    assert.equal(auditBuiltBusinessDist(dist), 2);
    // A built page without the marketing-site entry fails the audit.
    writeFileSync(join(dist, 'editor/index.html'), readFileSync(resolve('editor.html'), 'utf8'));
    assert.throws(() => auditBuiltBusinessDist(dist), /furnidraw's entry verbatim/);
  });
});
