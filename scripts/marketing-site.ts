import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import type { Plugin } from 'vite';
import { english } from '../src/presentation/marketing/copy';
import { languages, homePath } from '../src/presentation/marketing/translations';
import { guides } from '../src/presentation/marketing/guides';
import { informationPages } from '../src/presentation/marketing/information-pages';
import { translatedPages, pageVersions } from '../src/presentation/marketing/translated-pages';
import { guideBody } from '../src/presentation/marketing/page';
import { roomPages, roomPageBody } from '../src/presentation/marketing/room-pages';
import { homeBody } from '../src/presentation/marketing/home-page';
import { homeCopy } from '../src/presentation/marketing/home-copy';
import { seoHead, escapeHtml } from '../src/presentation/marketing/seo';
import { agentGuide } from '../src/app/agent-api';
import { specOffer } from '../src/application/spec/build-from-spec';
import { siteEntry } from './lib/site-entry';
import { installCatalog } from '../src/domain/catalog/active-catalog';
import { knownItems } from '../src/domain/catalog/known-items';
import { parameterLimits } from '../src/domain/catalog/parameter-limits-port';

/** The marketing site is its entry's: its figures and /llms.txt are built under the directory record that agrees
 * `marketing-site` (furnidraw's, B86), the same entry every built page carries in `#fd-business`, and its canonical
 * origin is that entry's first host (B89). */
const { catalog: siteCatalog, origin: siteOrigin, source: siteSource } = await siteEntry();
const siteOffer = specOffer(siteCatalog);
// The home figures build and draw designs, whose lookups read the installed catalog (B87): install the entry the site
// serves. This installs furnidraw in the Vite process, which also serves the dev API; the server reads each request's
// own items (B90) and never the installed catalog.
installCatalog(siteSource);

const contentPages = [...guides, ...informationPages, ...translatedPages];
const collections = new Map(roomPages(siteOffer).map(page => [page.path, page]));
export const publicPaths = () => [...languages.map(c => homePath(c.lang)), ...contentPages.map(g => `/${g.slug}/`), ...collections.keys()];
export const isIndexableBuild = (branch = process.env.WORKERS_CI_BRANCH) => !branch || branch === 'main';
export function renderMarketing(template: string, path: string, indexable = true): string {
  const guide = contentPages.find(g => `/${g.slug}/` === path);
  const collection = collections.get(path);
  const lang = collection?.lang ?? guide?.lang;
  // A translated page is in its own language; the home pages by their address; every other page is English.
  const copy = languages.find(c => lang ? c.lang === lang : homePath(c.lang) === path) ?? english;
  const versions = collection?.versions ?? (guide ? pageVersions(guide) : []);
  const videos = collection || guide ? [] : homeCopy(copy.lang).features;
  const body = collection ? roomPageBody(copy, collection) : guide ? guideBody(copy, guide) : homeBody(copy, siteOffer);
  return template.replace(/<html lang="[^"]+"/, `<html lang="${copy.lang}"`)
    .replace(/<!--fd:head:start-->[\s\S]*?<!--fd:head:end-->/,
      `<!--fd:head:start-->${seoHead(siteOrigin, copy, collection ?? guide, indexable, versions, videos)}<!--fd:head:end-->`)
    .replace(/<!--fd:body:start-->[\s\S]*?<!--fd:body:end-->/,
      `<!--fd:body:start-->${body}<!--fd:body:end-->`);
}

export function sitemap(): string {
  const pages = publicPaths().map(path => {
    const home = languages.some(c => homePath(c.lang) === path);
    const page = contentPages.find(g => `/${g.slug}/` === path);
    // The home pages, and a page written in several languages (pageVersions), list every version, English the default.
    const versions = home ? languages.map(c => ({ lang: c.lang, path: homePath(c.lang) })) : page ? pageVersions(page) : collections.get(path)?.versions ?? [];
    const alternates = versions.length ? [...versions.map(v =>
      `<xhtml:link rel="alternate" hreflang="${v.lang}" href="${siteOrigin + v.path}"/>`),
    `<xhtml:link rel="alternate" hreflang="x-default" href="${siteOrigin + versions[0]!.path}"/>`].join('') : '';
    // Only a page's own date of a change in substance: search engines stop reading lastmod that is not true (a build date).
    const dated = page?.updated ?? page?.published;
    const lastmod = dated ? `<lastmod>${dated}</lastmod>` : '';
    return `<url><loc>${escapeHtml(siteOrigin + path)}</loc>${lastmod}${alternates}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n`
    + `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${pages.join('\n')}</urlset>\n`;
}

/** Emit real HTML per URL; visitors and crawlers receive the same fully rendered content. */
export function marketingSite(): Plugin {
  let output = resolve('dist');
  return {
    name: 'furnidraw-public-site',
    configResolved(config) { output = resolve(config.root, config.build.outDir); },
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const path = new URL(request.url ?? '/', 'http://local.test').pathname;
        if (path === '/robots.txt') {
          response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
          response.end(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${siteOrigin}/sitemap.xml\n`);
          return;
        }
        if (path === '/sitemap.xml') {
          response.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
          response.end(sitemap());
          return;
        }
        if (path === '/cabinet-design-software' || path === '/cabinet-design-software/') {
          response.writeHead(301, { Location: '/kitchen-cabinet-design-software/' });
          response.end();
          return;
        }
        if (path === '/llms.txt') {
          response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); response.end(agentGuide({ known: knownItems(siteCatalog), limits: parameterLimits(siteCatalog) })); return;
        }
        if (path === '/editor/' || path === '/editor') {
          request.url = '/editor.html' + (request.url?.slice(path.length) ?? ''); next(); return;
        }
        const canonical = path.endsWith('/') ? path : path + '/';
        if (path !== '/' && !publicPaths().includes(canonical)) { next(); return; }
        if (path !== canonical) { response.writeHead(301, { Location: canonical }); response.end(); return; }
        try {
          const source = await readFile(resolve(server.config.root, 'index.html'), 'utf8');
          const html = await server.transformIndexHtml(path, renderMarketing(source, path, isIndexableBuild()));
          response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); response.end(html);
        } catch (error) { next(error); }
      });
    },
    transformIndexHtml(html, context) {
      if (!html.includes('<!--fd:head:start-->')) return html;
      const path = new URL(context.originalUrl ?? context.path, 'http://local.test').pathname;
      return renderMarketing(html, path, isIndexableBuild());
    },
    writeBundle: {
      sequential: true, order: 'post',
      async handler() {
        const template = await readFile(resolve(output, 'index.html'), 'utf8');
        for (const path of publicPaths()) {
          const file = resolve(output, path.slice(1), 'index.html');
          await mkdir(dirname(file), { recursive: true });
          await writeFile(file, renderMarketing(template, path, isIndexableBuild()));
        }
        // /editor/ is the canonical editor address; retain /editor.html for old bookmarks.
        await mkdir(resolve(output, 'editor'), { recursive: true });
        await writeFile(resolve(output, 'editor/index.html'), await readFile(resolve(output, 'editor.html'), 'utf8'));
        // Fallback static redirect for renamed /cabinet-design-software/
        await mkdir(resolve(output, 'cabinet-design-software'), { recursive: true });
        await writeFile(resolve(output, 'cabinet-design-software/index.html'),
          `<!DOCTYPE html><html><head><meta http-equiv="refresh" content="0;url=/kitchen-cabinet-design-software/">`
          + `<link rel="canonical" href="${siteOrigin}/kitchen-cabinet-design-software/"></head>`
          + `<body><a href="/kitchen-cabinet-design-software/">Redirecting...</a></body></html>`);
        await writeFile(resolve(output, 'sitemap.xml'), sitemap());
        await writeFile(resolve(output, 'llms.txt'), agentGuide({ known: knownItems(siteCatalog), limits: parameterLimits(siteCatalog) }));
        await writeFile(resolve(output, 'robots.txt'), isIndexableBuild()
          ? `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${siteOrigin}/sitemap.xml\n`
          : 'User-agent: *\nDisallow: /\n');
      },
    },
  };
}
