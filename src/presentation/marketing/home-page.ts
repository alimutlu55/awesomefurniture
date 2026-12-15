import type { MarketingCopy } from './copy';
import { guides } from './guides';
import { escapeHtml as e } from './seo';
import { homeCopy, type HomeCopy } from './home-copy';
import { languageMenu } from './language-menu';
import { FEATURES, footerHtml, stageHtml } from './page';
import { pagesInLanguage } from './translated-pages';
import { hookFields, hookSketch, wardrobeStartHref } from './wardrobe-hero';
import { wardrobePlannerHref, wardrobeSketchSpec } from './wardrobe-planner-spec';
import { DOOR_STUDY, doorSwing } from './door-swing';
import { FIGURE_FACTS, doorSvg, elevationSvg, figureSize } from './home-figures';
import type { SpecOffer } from '../../application/spec/build-from-spec';
import { SKETCH_CATALOG, SKETCH_CATALOG_GROUPS } from '../../domain/sketch/sketch-catalog';
import { catalogPicture } from '../sketch/sketch-catalog-bar';

/**
 * The home page: the Sketch drawing as its one hook (type a size, draw, Build it in 3D), then what the studio does, set
 * out as an editorial studio sheet: a to-scale drawing, a door study computed as it turns, the studio's features, the
 * ready pieces to start from, guides and questions. Styles: marketing.css; motion: home-motion.ts.
 */
type Studio = HomeCopy['studio'];
const arrow = '<span aria-hidden="true">↗</span>';
const fill = (text: string, values: Record<string, string | number>) =>
  Object.entries(values).reduce((s, [k, v]) => s.split(`{${k}}`).join(String(v)), text);
const label = (text: string) => `<p class="label" data-reveal>${e(text)}</p>`;
const heading = (tag: 'h2', title: string, em: string, id: string) =>
  `<${tag} id="${id}" data-reveal>${e(title)} <em>${e(em)}</em></${tag}>`;

function hero(c: MarketingCopy, h: HomeCopy): string {
  const s = h.studio, [first, second, third] = c.headline;
  return `<section class="hero" data-wardrobe-planner aria-labelledby="hero-title">
    <div class="hero-copy">
      <p class="eyebrow" data-arrive>${e(first)} ${e(second)} <em>${e(third)}</em></p>
      <h1 class="display" id="hero-title" data-arrive>${e(h.headline)}</h1>
      <p class="lede" data-arrive>${e(h.intro)}</p>
      <div class="hero-hook" data-arrive>${hookFields(s)}
        <p class="wardrobe-planner-status" role="status" data-nosnippet data-hint="${e(s.hint)}" data-invalid="${e(s.invalid)}">${e(s.hint)}</p>
      </div>
      <div class="hero-actions" data-arrive>
        <a class="btn" data-wardrobe-open rel="nofollow" href="${e(wardrobeStartHref(c.lang))}">${e(s.build)} <span aria-hidden="true">→</span></a>
        <a class="btn ghost" href="#drawing">${e(s.more)}</a>
      </div>
    </div>
    <div class="wordmark wordmark-upper" aria-hidden="true" data-part="up"><span>Furni</span></div>
    <figure class="hero-subject" data-part="subject">${hookSketch(s)}</figure>
    <div class="wordmark wordmark-lower" aria-hidden="true" data-part="down"><span>Draw<i>.</i></span></div>
    <p class="hero-caption" data-arrive><span>${e(c.eyebrow)}</span><span>${e(s.caption)}</span></p>
  </section>`;
}

function drawingSection(s: Studio, offer: SpecOffer): string {
  const rows = FIGURE_FACTS.map(f => `<div class="ruled-row" data-reveal><dt>${f.code ? `<b>${f.code}</b>` : ''}${e(s[f.key])}</dt>`
    + `<dd>${f.mm} mm</dd></div>`).join('');
  const size = figureSize(offer);
  return `<section class="sheet drawing" id="drawing" aria-labelledby="drawing-title"><div class="wrap split">
    <div class="split-copy">${label(s.drawingLabel)}${heading('h2', s.drawingTitle, s.drawingEm, 'drawing-title')}
      <p class="lede" data-reveal>${e(s.drawingLede)}</p><dl class="ruled">${rows}</dl></div>
    <div class="figures" data-reveal>
      <figure class="figure-plate">${elevationSvg(`${s.figure} · ${size}`, offer)}<figcaption>${e(s.figure)} · ${e(size)}</figcaption></figure>
      <figure class="figure-built"><img class="cutout" src="/assets/hero/wardrobe-cutout.webp" width="788" height="1300" loading="lazy"
        alt="${e(s.built)} · ${e(size)}"><figcaption>${e(s.built)}</figcaption></figure>
    </div>
  </div></section>`;
}

function doorSection(c: MarketingCopy, s: Studio): string {
  const { leaf, maxAngle } = DOOR_STUDY, at = doorSwing(0), num = new Intl.NumberFormat(c.lang, { maximumFractionDigits: 0 });
  const readout = (key: string, name: string, value: string) =>
    `<div class="readout"><span>${e(name)}</span><output data-readout="${key}">${value}</output></div>`;
  return `<section class="door-study" id="door" aria-labelledby="door-title" data-door-study data-lang="${e(c.lang)}" data-leaf="${leaf}" data-max-angle="${maxAngle}">
    <div class="door-stage"><div class="wrap door-grid">
      <div class="door-copy">${label(s.doorLabel)}${heading('h2', s.doorTitle, s.doorEm, 'door-title')}
        <p class="lede" data-reveal>${e(fill(s.doorModel, { w: num.format(leaf), a: maxAngle }))}</p></div>
      <figure class="door-figure">${doorSvg(s.doorTitle + ' ' + s.doorEm)}</figure>
      <div class="readouts">${readout('angle', s.angle, `${num.format(at.angle)}°`)}${readout('into', s.into, `${num.format(at.into)} mm`)}`
        + `${readout('travelled', s.travel, `${num.format(at.travelled)} mm`)}${readout('clear', s.clear, `${num.format(at.clear)} mm`)}</div>
    </div></div>
  </section>`;
}

function practiceSection(c: MarketingCopy, h: HomeCopy): string {
  const s = h.studio;
  const rows = FEATURES.map((feature, i) => ({ ...feature, ...h.features[i] })).map((f, i) =>
    `<article class="practice-row" id="f${i + 1}" data-reveal>
      <div class="practice-copy"><p class="label">${String(i + 1).padStart(2, '0')} / ${String(FEATURES.length).padStart(2, '0')}</p>
        <h2>${e(f.t)}</h2><p>${e(f.p)}</p>
        <ul class="classes">${f.b.map(badge => `<li>${e(badge)}</li>`).join('')}</ul></div>
      <div class="practice-media"><div class="stage" data-slug="${f.s}">${stageHtml(f.s, c.lang)}</div></div>
    </article>`).join('');
  return `<section class="sheet practice" id="practice" aria-labelledby="practice-title"><div class="wrap">
    <header class="sheet-head">${label(s.practiceLabel)}${heading('h2', s.practiceTitle, s.practiceEm, 'practice-title')}</header>
    ${rows}</div></section>`;
}

function workSection(c: MarketingCopy, s: Studio): string {
  const group = (key: string) => SKETCH_CATALOG_GROUPS.find(g => g.key === key)?.label ?? key;
  const rows = SKETCH_CATALOG.map(t => {
    const href = wardrobePlannerHref(c.lang, wardrobeSketchSpec(t.sketch));
    return `<tr data-reveal><td class="work-picture">${catalogPicture(t)}</td>`
      + `<th scope="row"><a rel="nofollow" href="${e(href)}"${c.lang === 'en' ? '' : ' lang="en"'}>${e(t.name)}</a></th>`
      + `<td data-label="${e(s.type)}"${c.lang === 'en' ? '' : ' lang="en"'}>${e(group(t.group))}</td>`
      + `<td data-label="${e(s.size)}">${t.sketch.w} × ${t.sketch.h} × ${t.sketch.d}</td>`
      + `<td class="work-open"><a rel="nofollow" href="${e(href)}" tabindex="-1" aria-hidden="true">${e(s.openLink)} ${arrow}</a></td></tr>`;
  }).join('');
  return `<section class="sheet work" id="work" aria-labelledby="work-title"><div class="wrap">
    <header class="sheet-head">${label(s.workLabel)}${heading('h2', s.workTitle, s.workEm, 'work-title')}</header>
    <table class="work-table"><thead><tr><th scope="col"><span class="sr-only">${e(s.piece)}</span></th><th scope="col">${e(s.piece)}</th>`
    + `<th scope="col">${e(s.type)}</th><th scope="col">${e(s.size)}</th><th scope="col"><span class="sr-only">${e(s.openLink)}</span></th></tr></thead>
    <tbody>${rows}</tbody></table></div></section>`;
}

function guidesSection(c: MarketingCopy, h: HomeCopy): string {
  return `<section class="sheet guides" id="guides" aria-labelledby="guides-title"><div class="wrap split">
    <div class="split-copy">${label(h.studio.guidesLabel)}<h2 id="guides-title" data-reveal>${e(h.guidesTitle)}</h2>
      <p class="lede" data-reveal>${e(c.resourceIntro)}</p></div>
    <ul class="ruled-links">${pagesInLanguage(c.lang).map(g => `<li data-reveal><a href="/${g.slug}/"><span class="ruled-title">${e(g.label)}</span>`
      + `<span class="ruled-text">${e(g.description)}</span><span class="ruled-go">${e(c.resourceLink)} ${arrow}</span></a></li>`).join('')}`
    + `${guides.map(g => `<li data-reveal><a href="/${g.slug}/" hreflang="en"><span class="ruled-title" lang="en">${e(g.label)}</span>`
      + `<span class="ruled-text" lang="en">${e(g.description)}</span><span class="ruled-go">${e(c.resourceLink)} ${arrow}</span></a></li>`).join('')}</ul>
  </div></section>`;
}

function faqSection(c: MarketingCopy, h: HomeCopy): string {
  return `<section class="sheet faq" aria-labelledby="faq-title"><div class="wrap split">
    <div class="split-copy">${label(h.studio.faqLabel)}<h2 id="faq-title" data-reveal>${e(h.faqTitle)}</h2></div>
    <div class="faq-list">${c.faqs.map(([q, a]) => `<details data-reveal><summary>${e(q)}</summary><p>${e(a)}</p></details>`).join('')}</div>
  </div></section>`;
}

function closeSection(c: MarketingCopy, h: HomeCopy): string {
  return `<section class="close" id="start"><div class="wrap close-grid">
    <div><h2 data-reveal>${e(c.closing[0])} <em>${e(c.closing[1])}</em></h2><p class="fine" data-reveal>${e(c.note)}</p></div>
    <div class="close-actions" data-reveal><a class="btn" data-wardrobe-open rel="nofollow" href="${e(wardrobeStartHref(c.lang))}">${e(h.studio.build)} <span aria-hidden="true">→</span></a>`
    + `<a class="btn ghost" rel="nofollow" href="/editor/?lang=${c.lang}">${e(h.launch)} ${arrow}</a></div>
  </div></section>`;
}

/** `offer`: what the site offers, which the drawing's wardrobe is built under (B23). */
export function homeBody(c: MarketingCopy, offer: SpecOffer): string {
  const h = homeCopy(c.lang);
  return `<a class="skip-link" href="#top">${e(c.skip)}</a><header class="site-head"><div class="wrap nav"><a class="logo" href="#top">FurniDraw<i>.</i></a>`
    + `<nav aria-label="FurniDraw"><a class="l" href="#practice">${e(h.featuresLabel)}</a><a class="l" href="/pricing/">${e(h.pricingLabel)}</a>`
    + `<a class="l guides-nav" href="/guides/">${e(h.guidesLabel)}</a>${languageMenu(c)}`
    + `<a class="btn sm" rel="nofollow" href="/editor/?lang=${c.lang}">${e(c.start)} ↗</a></nav></div></header>`
    + `<main id="top" class="home">`
    + hero(c, h) + drawingSection(h.studio, offer) + doorSection(c, h.studio) + practiceSection(c, h) + workSection(c, h.studio)
    + guidesSection(c, h) + faqSection(c, h) + closeSection(c, h)
    + `<div class="fitting-room" data-nosnippet hidden><span class="sr-only">${e(c.headline.join(' '))}</span></div>`
    + `</main>${footerHtml(c)}`;
}
