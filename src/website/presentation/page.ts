import type { MarketingCopy } from './copy';
import { guides, type Guide } from './guides';
import { informationPages } from './information-pages';
import { homePath, languages } from './translations';
import { escapeHtml as e } from './seo';
import { studyMeasure, studySvg, type StudyFinish, type StudyShape } from './study';
import { STARTER_WARDROBE_SHAPES, STARTER_WARDROBE_WIDTH, starterDesignHref } from '../../ideas/domain/project/starter-design';
import { stageSvg } from './stage-art';
import { homeCopy } from './home-copy';
import { assistantsPath } from './assistants-copy';
import { languageMenu } from './language-menu';
import { wardrobeHero, wardrobeStartHref } from './wardrobe-hero';
import { pageVersions, pagesInLanguage, type PageVersion } from './translated-pages';
import { categoryPath, roomCopy, type Category } from './room-catalog';

const arrow = '<span aria-hidden="true">↗</span>';

const stageLabels: Record<string, string> = {
  hero: 'A furnished room in the FurniDraw studio',
  studio: 'Switching between the room plan and 3D studio',
  parametric: 'Exploring the furniture sizing controls',
  autolayout: 'Creating a layout from a storage list',
  make: 'Exploring furniture parts, hardware and cutting information',
  drawings: 'Reviewing dimensional technical drawings',
  render: 'Choosing an AI image style',
};

export function stageHtml(slug: string, lang = 'en'): string {
  const h = homeCopy(lang);
  const fallback = `<div class="fb">${stageSvg(slug)}</div>`;
  if (slug === 'render') return `<div class="kitchen-comparison">
    <picture>
      <source srcset="/assets/kitchen/render.webp" type="image/webp">
      <img src="/assets/kitchen/render.jpg" alt="${e(h.kitchenRenderAlt)}" width="1600" height="1000" loading="lazy">
    </picture>
    <picture class="model-layer">
      <source srcset="/assets/kitchen/model.webp" type="image/webp">
      <img class="model-layer" src="/assets/kitchen/model.jpg" alt="${e(h.kitchenModelAlt)}" width="1600" height="1000" loading="lazy">
    </picture>
    <span class="compare-line" aria-hidden="true"><b>‹ ›</b></span>
    <span class="compare-tag model-tag">${e(h.model)}</span><span class="compare-tag render-tag">${e(h.render)}</span>
    <input type="range" min="0" max="100" value="50" aria-label="${e(h.compare)}">
  </div>`;
  const index = FEATURES.findIndex(feature => feature.s === slug);
  const label = h.features[index]?.t || stageLabels[slug] || stageLabels.hero!;
  return fallback
    + `<video muted loop playsinline preload="none" poster="/assets/video/${slug}.jpg" aria-label="${e(label)}">`
    + `<source src="/assets/video/${slug}.mp4" type="video/mp4"></video>`;
}

interface FeaturePillar {
  s: string;
  t: string;
  p: string;
  b: readonly string[];
}

export const FEATURES: readonly FeaturePillar[] = [
  {
    s: 'studio',
    t: 'Set the room once. Switch 2D to 3D in a click.',
    p: 'Draw walls, set dimensions and mark constraints. Your floor plan and 3D space stay perfectly in sync.',
    b: ['2D/3D Sync', 'Exact dimensions', 'Room constraints'],
  },
  {
    s: 'parametric',
    t: 'Furniture that resizes to the millimetre.',
    p: 'Design wardrobes, cabinetry and modular pieces with real material swatches. Change a width and every panel follows.',
    b: ['Parametric', 'mm precision', 'Real materials'],
  },
  {
    s: 'autolayout',
    t: 'Tell us what you store. Get the furniture.',
    p: 'List shoes, shirts, coats and boxes. The engine proposes an optimised layout and interior to hold them all.',
    b: ['Auto-Layout', 'Storage lists', 'Optimised interior'],
  },
  {
    s: 'make',
    t: 'Open it up. Configure every part.',
    p: 'Choose shelves, drawers, doors and hardware, then review how the parts fit before anything is cut.',
    b: ['Assembly', 'Hardware', 'Cut lists'],
  },
  {
    s: 'drawings',
    t: 'Technical drawings in one click.',
    p: 'Clean plans, elevations and dimension annotations your carpenter or contractor can build from.',
    b: ['CAD-Ready Schematics', 'Elevations', 'Annotated'],
  },
  {
    s: 'render',
    t: 'See your kitchen as a finished room.',
    p: 'Drag the handle to compare the studio model with the render. Follow the wood grain, white cabinets and countertop from one view to the other.',
    b: ['AI Render', 'Finish-aware', 'Share-ready'],
  },
];

const STUDY_FINISHES: readonly StudyFinish[] = ['oak', 'smoked', 'chalk'];

function fittingRoom(c: MarketingCopy, shape: StudyShape = 'regular'): string {
  const { initial, min, max, step } = STARTER_WARDROBE_WIDTH;
  const measure = studyMeasure(initial, false, c.lang);
  const href = starterDesignHref(c.lang, { kind: 'wardrobe', width: initial, shape });
  return `<div class="fitting-room" data-nosnippet data-shape="${shape}" data-view="drawing" data-finish="oak" data-units="cm">
    <div class="assembly-stage">
      <div class="study-canvas" id="study-canvas">
        <div class="study-fallback">${studySvg({ width: initial, shape, finish: 'oak', inches: false }, c.lang)}</div>
      </div>
    </div>
    <div class="study-bottomline">
      <div class="study-shapes" role="group" aria-label="${e(c.shapes[0])}">
        ${STARTER_WARDROBE_SHAPES.map((id, i) => `<button type="button" data-shape="${id}" aria-pressed="${id === shape}">${e(c.shapes[i]!)}</button>`).join('')}
      </div>
      <div class="study-finishes" role="group" aria-label="${e(c.finish)}">
        ${STUDY_FINISHES.map((id, i) => `<button type="button" data-finish="${id}" aria-pressed="${id === 'oak'}"><i class="swatch swatch-${id}" aria-hidden="true"></i><span>${e(c.finishes[i]!)}</span></button>`).join('')}
      </div>
    </div>
    <div class="study-controls">
      <div class="width-control"><div class="width-top"><label for="study-width">${e(c.width)}</label>
        <div class="width-meta"><div class="width-value"><output for="study-width" id="width-output" aria-label="${e(measure)}">${measure}</output></div>
        <div class="unit-toggle" role="group" aria-label="${e(c.units)}">
          <button type="button" data-unit="cm" aria-pressed="true">cm</button>
          <button type="button" data-unit="in" aria-pressed="false">in</button>
        </div></div></div>
        <input id="study-width" type="range" min="${min}" max="${max}" step="${step}" value="${initial}" aria-valuetext="${e(measure)}">
      </div>
    </div>
    <div class="study-handoff"><a id="study-start" class="btn sm" rel="nofollow" href="${e(href)}">${e(c.dimensionCta)} ${arrow}</a>
      <p>${e(c.illustration)}</p></div>
  </div>`;
}

function kitchenStudy(c: MarketingCopy): string {
  const h = homeCopy(c.lang), p = h.page;
  return `<div class="fitting-room" data-nosnippet data-shape="regular" data-view="model">`
    + `<div class="assembly-stage kitchen-stage"><div class="kitchen-comparison">`
    + `<picture><source srcset="/assets/kitchen/render.webp" type="image/webp">`
    + `<img src="/assets/kitchen/render.jpg" alt="${e(p.kitchenRenderAlt)}" width="1600" height="1000" loading="lazy"></picture>`
    + `<picture class="model-layer"><source srcset="/assets/kitchen/model.webp" type="image/webp">`
    + `<img class="model-layer" src="/assets/kitchen/model.jpg" alt="${e(p.kitchenModelAlt)}" width="1600" height="1000" loading="lazy"></picture>`
    + `<span class="compare-line" aria-hidden="true"><b>‹ ›</b></span>`
    + `<span class="compare-tag model-tag">${e(p.kitchenModel)}</span><span class="compare-tag render-tag">${e(p.kitchenRender)}</span>`
    + `<input type="range" min="0" max="100" value="50" aria-label="${e(h.compare)}">`
    + `</div></div>`
    + `<div class="study-bottomline">`
    + `<ul class="classes kitchen-badges">${p.kitchenBadges.map(badge => `<li>${e(badge)}</li>`).join('')}</ul></div>`
    + `<div class="study-handoff"><a id="study-start" class="text-link" rel="nofollow" href="${e(starterDesignHref(c.lang, { kind: 'kitchen' }))}">${e(p.kitchenOpen)} ${arrow}</a>`
    + `<p>${e(p.kitchenNote)}</p></div>`
    + `</div>`;
}

const themeToggle = (h: ReturnType<typeof homeCopy>) =>
  `<button class="theme-toggle" type="button" aria-label="${e(h.switchDark)}" title="${e(h.switchDark)}">`
  + '<svg class="theme-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">'
  + '<circle cx="12" cy="12" r="4"/>'
  + '<path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>'
  + '<svg class="theme-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M20.4 14.4A8.5 8.5 0 0 1 9.6 3.6a8.5 8.5 0 1 0 10.8 10.8Z"/></svg>'
  + `<span class="theme-toggle-label">${e(h.dark)}</span></button>`;

export function footerHtml(c: MarketingCopy, versions: readonly PageVersion[] = []): string {
  const h = homeCopy(c.lang);
  const guideLinks = `<a href="/guides/">${e(h.guidesLabel)}</a><a href="${assistantsPath(c.lang)}">${e(h.assistantsLabel)}</a>`;
  const langLinks = languages.map(l =>
    `<a href="${versions.find(v => v.lang === l.lang)?.path ?? homePath(l.lang)}" lang="${l.lang}" hreflang="${l.lang}">${e(l.name)}</a>`).join(' ');
  return `<footer><div class="wrap"><span>© 2026 FurniDraw</span>`
    + `<span class="footer-links">${guideLinks}<a href="/about/" hreflang="en">${e(h.aboutLabel)}</a>`
    + `<a href="/pricing/" hreflang="en">${e(h.pricingLabel)}</a><a href="/contact/" hreflang="en">${e(h.contactLabel)}</a>`
    + `<a href="/privacy/" hreflang="en">${e(h.privacyLabel)}</a><a href="/terms/" hreflang="en">${e(h.termsLabel)}</a>`
    + `<a href="/llms.txt" title="FurniDraw LLM / AI agent documentation">AI Agents (llms.txt)</a></span></div>`
    + `<div class="wrap footer-strip">`
    + `<span>${e(c.language)}</span><span class="footer-languages">${langLinks}</span>${themeToggle(h)}</div>`
    + `<p class="wordmark wordmark-close" aria-hidden="true"><span>FurniDraw<i>.</i></span></p></footer>`;
}

const longDate = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));

function renderBody(text: string): string {
  return e(text).replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
}

/** The skip link and the header of every page but the home pages and the room pages. */
export function siteHeader(c: MarketingCopy, guide: Guide, studio: { href: string; wardrobe?: boolean } = { href: `/editor/?lang=${c.lang}` }): string {
  const h = homeCopy(c.lang), home = homePath(c.lang);
  // Links to a page that is English only say so to the browser and to search engines on a translated page.
  const english = guide.translationOf ? ' hreflang="en"' : '';
  return `<a class="skip-link" href="#main">${e(c.skip)}</a><header><div class="wrap nav"><a class="logo" href="${home}">FurniDraw<i>.</i></a>`
    + `<nav aria-label="FurniDraw"><a class="l" href="${home}">${e(h.page.home)}</a><a class="l" href="${assistantsPath(c.lang)}">${e(h.assistantsLabel)}</a>`
    + `<a class="l" href="/pricing/"${english}>${e(h.pricingLabel)}</a>`
    + `<a class="guides-nav" href="/guides/"${english}>${e(h.guidesLabel)}</a>${languageMenu(c, pageVersions(guide))}`
    + `<a class="btn sm"${studio.wardrobe ? ' data-wardrobe-open' : ''} rel="nofollow" href="${e(studio.href)}">${e(h.page.openStudio)} ↗</a></nav></div></header>`;
}

/** Maps commercial & guide pages to matching visual /designs/<category>/ room galleries for stronger internal linking. */
const RELATED_ROOMS: Readonly<Record<string, readonly Category[]>> = {
  'wardrobe-designer': ['bedroom', 'dressing'],
  'custom-closet-designer': ['dressing', 'bedroom'],
  'walk-in-closet-planner': ['dressing', 'bedroom'],
  'sliding-door-wardrobe-designer': ['bedroom', 'dressing'],
  'alcove-wardrobe-designer': ['bedroom', 'living'],
  'sloped-ceiling-wardrobe-designer': ['bedroom', 'under-stairs'],
  'under-stairs-wardrobe': ['under-stairs', 'hallway'],
  'kitchen-cabinet-design-software': ['kitchen', 'dining'],
  'guides/kitchen-layout-planning': ['kitchen', 'laundry'],
  'custom-cabinet-designer': ['living', 'hallway', 'dining'],
  '3d-furniture-configurator': ['bedroom', 'living', 'kitchen'],
  '2d-3d-room-planner': ['bedroom', 'kitchen', 'office'],
  'cabinet-cut-list-generator': ['bedroom', 'kitchen'],
  'furniture-making-software': ['bedroom', 'kitchen', 'garage'],
  'furniture-technical-drawings': ['bedroom', 'kitchen'],
  'guides/measure-for-a-fitted-wardrobe': ['bedroom', 'dressing'],
  'guides/standard-wardrobe-dimensions': ['bedroom', 'dressing'],
  'guides/closet-vs-wardrobe': ['dressing', 'bedroom'],
  'guides/custom-wardrobe-vs-modular-systems': ['bedroom', 'dressing', 'under-stairs'],
};

export function guideBody(c: MarketingCopy, guide: Guide): string {
  const informational = informationPages.some(page => page.slug === guide.slug);
  // A translated page is laid out as the English page it translates (`translationOf`).
  const base = guide.translationOf ?? guide.slug, translated = !!guide.translationOf;
  const kitchen = base === 'kitchen-cabinet-design-software' || base === 'guides/kitchen-layout-planning';
  const wardrobe = base === 'wardrobe-designer';
  // The page's buttons open the editor on what the page is about, not on the welcome's questions: 28 of 31 people
  // who saw the welcome left it at its first question (analytics, November 2026).
  const starter = guide.starter ?? (kitchen ? { kind: 'kitchen' as const } : { kind: 'wardrobe' as const, width: STARTER_WARDROBE_WIDTH.initial, shape: guide.shape });
  const editorHref = informational ? `/editor/?lang=${c.lang}` : starterDesignHref(c.lang, starter);
  const studioHref = wardrobe ? wardrobeStartHref(c.lang) : editorHref;
  const h = homeCopy(c.lang), p = h.page, home = homePath(c.lang);
  const isGuideArticle = guide.slug.startsWith('guides/');
  const breadcrumb = `<nav class="breadcrumb" aria-label="Breadcrumb"><a href="${home}">FurniDraw</a><span aria-hidden="true"> / </span>`
    + (isGuideArticle ? `<a href="/guides/">${e(h.guidesLabel)}</a><span aria-hidden="true"> / </span>` : '')
    + `<span aria-current="page">${e(guide.label)}</span></nav>`;
  const dated = guide.updated ?? guide.published;
  const bylineHtml = isGuideArticle
    ? `<p class="guide-byline">`
      + `By the FurniDraw team${dated ? ` · ${guide.updated ? 'Updated' : 'Published'} <time datetime="${dated}">${longDate(dated)}</time>` : ''}</p>`
    : '';
  const hubGrid = guide.slug === 'guides'
    ? `<section class="guide-hub-grid"><h2>All Guides &amp; References</h2><div class="guide-cards">`
      + guides.filter(g => g.slug.startsWith('guides/')).map(g => `<a href="/${g.slug}/"><h3 lang="en">${e(g.label)}</h3><p lang="en">${e(g.description)}</p><span>Read guide ${arrow}</span></a>`).join('')
      + `</div></section>`
    : '';

  const roomCategories = RELATED_ROOMS[base] ?? [];
  const rooms = roomCopy(c.lang);
  const roomLinksHtml = roomCategories.length
    ? `<section class="related related-rooms"><div class="eyebrow">${e(h.studio.workTitle)}</div><div class="related-links">`
      + roomCategories.map(key => `<a href="${categoryPath(c.lang, key)}">${e(rooms.groups[key])} ${arrow}</a>`).join('')
      + `</div></section>`
    : '';

  const endCtaHtml = informational ? ''
    : `<section class="guide-cta"><div class="guide-cta-copy"><p class="eyebrow">${e(h.ready)}</p>`
      + `<h2>${e(h.closing)}</h2><p class="fine">${e(c.note)}</p></div>`
      + `<div class="guide-cta-actions"><a class="btn" rel="nofollow" href="${e(studioHref)}">${e(kitchen ? p.kitchenOpen : c.start)} ${arrow}</a></div></section>`;

  // Siblings in the page's own language first; on a translated page, the English pages after them, marked as English.
  const siblings = translated ? pagesInLanguage(c.lang).filter(g => g.slug !== guide.slug) : [];
  const related = guides.filter(g => g.slug !== base && g.slug !== 'guides');
  const relatedHtml = translated
    ? `<section class="related"><div class="eyebrow">${e(p.keepExploring)}</div><div class="related-links">${siblings.map(g =>
      `<a href="/${g.slug}/">${e(g.label)} ${arrow}</a>`).join('')}<a href="${home}">FurniDraw ${arrow}</a></div></section>`
      + `<section class="related"><div class="eyebrow">${e(p.moreInEnglish)}</div><div class="related-links">${related.map(g =>
        `<a href="/${g.slug}/" hreflang="en" lang="en">${e(g.label)} ${arrow}</a>`).join('')}</div></section>`
    : `<section class="related"><div class="eyebrow">${e(p.keepExploring)}</div><div class="related-links">${related.map(g =>
      `<a href="/${g.slug}/">${e(g.label)} ${arrow}</a>`).join('')}</div></section>`;

  return siteHeader(c, guide, { href: studioHref, wardrobe })
    + `<main id="main" class="guide-page wrap">`
    + (wardrobe ? wardrobeHero(c, h, guide, breadcrumb)
      : `<section class="guide-hero">${breadcrumb}`
        + `<div class="eyebrow">${e(guide.eyebrow)}</div><h1>${e(guide.heading).replace('\n', '<br>')}</h1><p class="sub">${e(guide.intro)}</p>`
        + bylineHtml + `<div class="guide-hero-actions"><a class="btn" rel="nofollow" href="${e(editorHref)}">${e(kitchen ? p.kitchenOpen : c.start)} ${arrow}</a>`
        + (!informational ? `<span class="hero-note">${e(c.note)}</span>` : '') + `</div></section>`)
    + `<div class="guide-content${informational ? ' information-content' : ''}"><article class="guide-article">${guide.sections.map(s =>
      `<section><h2>${e(s.title)}</h2><p>${renderBody(s.body)}</p>${s.list ? `<ul>${s.list.map(t => `<li>${renderBody(t)}</li>`).join('')}</ul>` : ''}</section>`).join('')}`
    + hubGrid
    + (guide.faqs && guide.faqs.length ? `<section class="guide-faq"><h2>${e(p.faq)}</h2>`
      + `${guide.faqs.map(([q, a]) => `<details><summary>${e(q)}</summary><p>${e(a)}</p></details>`).join('')}</section>` : '')
    + `<a class="text-link" href="mailto:support@furnidraw.com">${e(p.contact)} support@furnidraw.com ${arrow}</a></article>`
    + `${informational ? '<div class="fitting-room" data-nosnippet style="display:none"></div>'
      : `<aside id="fitting-room" aria-label="${e(c.study)}">${kitchen ? kitchenStudy(c) : fittingRoom(c, guide.shape)}</aside>`}</div>`
    + endCtaHtml
    + roomLinksHtml
    + relatedHtml
    + `</main>${footerHtml(c)}`;
}
