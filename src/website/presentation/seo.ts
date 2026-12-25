import { homePath, languages } from './translations';
import type { MarketingCopy } from './copy';
import type { Guide } from './guides';
import type { PageVersion } from './translated-pages';

/** Exact durations and upload date of the five studio showcase clips on the home pages (`public/assets/video/*.mp4`). */
const HOME_VIDEOS: readonly { readonly slug: string; readonly duration: string }[] = [
  { slug: 'studio', duration: 'PT9S' },
  { slug: 'parametric', duration: 'PT10S' },
  { slug: 'autolayout', duration: 'PT9S' },
  { slug: 'make', duration: 'PT10S' },
  { slug: 'drawings', duration: 'PT9S' },
];
const HOME_VIDEO_UPLOAD_DATE = '2026-12-20T00:00:00Z';

export const escapeHtml = (value: string) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
  .replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll("'", '&#39;');
export const jsonLd = (value: unknown) => JSON.stringify(value).replaceAll('<', '\\u003c');

type PageMetadata = Pick<Guide, 'title' | 'slug' | 'description' | 'label' | 'translationOf' | 'published' | 'updated' | 'faqs'> & {
  items?: readonly { id: string; name: string; image: string }[];
};

/** The marketing page's head. `siteOrigin` is the marketing-site entry's (`https://` and its first host, B89), passed
 * in by the build. */
/** `versions`: a page's language versions (`pageVersions`), given by the build, so this module, which the browser's
 * drawing also reads, never brings the translated pages with it. */
export function seoHead(siteOrigin: string, copy: MarketingCopy, guide?: PageMetadata, indexable = true,
  versions: readonly PageVersion[] = [],
  homeVideos: readonly { readonly t: string; readonly p: string }[] = []): string {
  const path = guide ? `/${guide.slug}/` : homePath(copy.lang), url = siteOrigin + path;
  const title = guide?.title ?? copy.title, description = guide?.description ?? copy.description;
  const preview = guide?.items?.[0]?.image;
  const graph: object[] = [
    {
      '@type': 'Organization',
      '@id': `${siteOrigin}/#organization`,
      name: 'FurniDraw',
      url: siteOrigin,
      logo: { '@type': 'ImageObject', url: `${siteOrigin}/assets/furnidraw-mark.png`, width: 512, height: 512 },
      contactPoint: {
        '@type': 'ContactPoint',
        email: 'support@furnidraw.com',
        contactType: 'customer service',
        availableLanguage: languages.map(c => c.lang),
      },
    },
    {
      '@type': 'WebSite',
      '@id': `${siteOrigin}/#website`,
      name: 'FurniDraw',
      alternateName: 'furnidraw.com',
      url: siteOrigin + '/',
      inLanguage: languages.map(c => c.lang),
      publisher: { '@id': `${siteOrigin}/#organization` },
    },
    {
      '@type': 'WebPage',
      '@id': url,
      url,
      name: title,
      description,
      inLanguage: copy.lang,
      isPartOf: { '@id': `${siteOrigin}/#website` },
      ...(preview ? { primaryImageOfPage: siteOrigin + preview, mainEntity: { '@id': url + '#layouts' } } : {}),
      about: { '@id': `${siteOrigin}/#app` },
      ...(guide ? { breadcrumb: { '@id': url + '#breadcrumb' } } : {}),
    },
    {
      '@type': 'WebApplication',
      '@id': `${siteOrigin}/#app`,
      name: 'FurniDraw',
      url: `${siteOrigin}/editor/`,
      applicationCategory: 'DesignApplication',
      operatingSystem: 'Web browser',
      browserRequirements: 'Modern browser with JavaScript and WebGL enabled',
      description: 'Browser-based 3D design software for custom furniture, fitted wardrobes '
        + 'and modular kitchen cabinets, with AI visualisations and dimensioned technical drawings.',
      inLanguage: languages.map(c => c.lang),
      offers: {
        '@type': 'Offer',
        name: 'Browser design workspace',
        price: 0,
        priceCurrency: 'USD',
        url: `${siteOrigin}/editor/`,
        description: 'Begin designing without buying credits. AI images and drawing exports use the in-app credit system.',
      },
      featureList: [
        '2D/3D room and floor planner',
        '3D custom furniture designer',
        'Online custom closet & wardrobe planner',
        'Sliding door wardrobe designer',
        'Free 3D kitchen planner & cabinet design software',
        'Cabinet cutlist & cutting list generator',
        'Sloped ceiling & under-stairs storage designer',
        'Walk-in closet & dressing room planner',
        'Dimensioned technical drawings & door drilling sheets',
        'AI room renders & AI assistant MCP integration (Claude, ChatGPT, Gemini)',
      ],
      publisher: { '@id': `${siteOrigin}/#organization` },
    },
  ];

  if (guide?.items) {
    graph.push({
      '@type': 'ItemList', '@id': url + '#layouts', name: guide.label, numberOfItems: guide.items.length,
      itemListElement: guide.items.map((item, index) => ({
        '@type': 'ListItem', position: index + 1, name: item.name, image: siteOrigin + item.image,
        url: url + '#design-' + item.id,
      })),
    });
  }

  if (guide) {
    const isGuideArticle = guide.slug.startsWith('guides/');
    const itemListElement = [
      { '@type': 'ListItem', position: 1, name: 'FurniDraw', item: siteOrigin + homePath(copy.lang) },
    ];
    if (isGuideArticle) {
      itemListElement.push({ '@type': 'ListItem', position: 2, name: 'Guides', item: siteOrigin + '/guides/' });
      itemListElement.push({ '@type': 'ListItem', position: 3, name: guide.label, item: url });
    } else {
      itemListElement.push({ '@type': 'ListItem', position: 2, name: guide.label, item: url });
    }
    graph.push({
      '@type': 'BreadcrumbList',
      '@id': url + '#breadcrumb',
      itemListElement,
    });
    if (isGuideArticle) {
      graph.push({
        '@type': 'Article',
        '@id': `${url}#article`,
        isPartOf: { '@id': url },
        headline: title,
        description,
        inLanguage: copy.lang,
        mainEntityOfPage: url,
        ...(guide.published ? { datePublished: guide.published } : {}),
        ...(guide.updated ? { dateModified: guide.updated } : {}),
        author: { '@id': `${siteOrigin}/#organization` },
        publisher: { '@id': `${siteOrigin}/#organization` },
      });
    }
  }

  if (!guide && homeVideos.length > 0) {
    HOME_VIDEOS.forEach((video, index) => {
      const feature = homeVideos[index];
      if (!feature) return;
      graph.push({
        '@type': 'VideoObject',
        '@id': `${url}#video-${video.slug}`,
        name: feature.t,
        description: feature.p,
        thumbnailUrl: `${siteOrigin}/assets/video/${video.slug}.jpg`,
        contentUrl: `${siteOrigin}/assets/video/${video.slug}.mp4`,
        uploadDate: HOME_VIDEO_UPLOAD_DATE,
        duration: video.duration,
        inLanguage: copy.lang,
        publisher: { '@id': `${siteOrigin}/#organization` },
      });
    });
  }

  const faqs = guide?.faqs ?? (!guide ? copy.faqs : undefined);
  if (faqs && faqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${url}#faq`,
      mainEntity: faqs.map(([q, a]) => ({
        '@type': 'Question',
        name: q,
        acceptedAnswer: { '@type': 'Answer', text: a },
      })),
    });
  }

  // The home pages, and a page written in several languages, name every version of themselves, English the default.
  const alternateVersions = guide ? versions : languages.map(c => ({ lang: c.lang, path: homePath(c.lang) }));
  const alternates = alternateVersions.length ? alternateVersions.map(v =>
    `<link rel="alternate" hreflang="${v.lang}" href="${siteOrigin + v.path}">`).join('\n')
    + `\n<link rel="alternate" hreflang="x-default" href="${siteOrigin + alternateVersions[0]!.path}">` : '';

  const base = guide?.translationOf ?? guide?.slug;
  const isKitchen = base === 'kitchen-cabinet-design-software' || base === 'guides/kitchen-layout-planning';
  const socialImage = preview ? siteOrigin + preview : isKitchen ? `${siteOrigin}/assets/kitchen/render.jpg` : `${siteOrigin}/assets/furnidraw-design-social.png`;

  return `<title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}">
    <meta name="robots" content="${indexable ? 'index,follow,max-image-preview:large' : 'noindex,follow'}">
    <link rel="canonical" href="${url}">
    ${alternates}
    <meta property="og:type" content="${guide?.slug.startsWith('guides/') ? 'article' : 'website'}">
    <meta property="og:site_name" content="FurniDraw">
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(description)}">
    <meta property="og:url" content="${url}">
    <meta property="og:locale" content="${socialLocales[copy.lang]}">
    ${alternateVersions.filter(v => v.lang !== copy.lang).map(v =>
      `<meta property="og:locale:alternate" content="${socialLocales[v.lang]}">`).join('\n')}
    <meta property="og:image" content="${socialImage}">
    <meta property="og:image:type" content="${preview || isKitchen ? 'image/jpeg' : 'image/png'}">
    <meta property="og:image:width" content="${preview ? '800' : isKitchen ? '1600' : '1200'}"><meta property="og:image:height" content="${preview ? '500' : isKitchen ? '1000' : '630'}">
    <meta property="og:image:alt" content="${escapeHtml(title)}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escapeHtml(title)}">
    <meta name="twitter:description" content="${escapeHtml(description)}">
    <meta name="twitter:image" content="${socialImage}">
    <meta name="twitter:image:alt" content="${escapeHtml(title)}">
    <meta name="theme-color" content="#e7e3da">
    <link rel="preload" href="/assets/fonts/ibm-plex-sans-latin-600-normal.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="/assets/fonts/ibm-plex-sans-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="icon" href="/favicon.ico" sizes="any">
    <link rel="icon" type="image/svg+xml" href="/favicon.svg">
    <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png">
    <link rel="icon" type="image/png" sizes="96x96" href="/favicon-96x96.png">
    <link rel="icon" type="image/png" sizes="192x192" href="/favicon-192x192.png">
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
    <link rel="manifest" href="/manifest.json">
    <link rel="help" type="text/markdown" href="/llms.txt" title="Guide for AI agents">
    <script type="application/ld+json">${jsonLd({ '@context': 'https://schema.org', '@graph': graph })}</script>`;
}

const socialLocales: Readonly<Record<string, string>> = {
  en: 'en_US', de: 'de_DE', fr: 'fr_FR', es: 'es_ES', pl: 'pl_PL', pt: 'pt_BR', tr: 'tr_TR',
};
