import type { SpecOffer } from '../../application/spec/build-from-spec';
import type { MarketingCopy } from './copy';
import { homeCopy } from './home-copy';
import { languageMenu } from './language-menu';
import { footerHtml } from './page';
import { categoryCopy, categoryPath, roomCopy, roomGroups, type Layout } from './room-catalog';
import { roomCard } from './room-gallery';
import { escapeHtml as e } from './seo';
import { homePath, languages } from './translations';

const size = (layout: Layout) => `${layout.width} × ${layout.depth} cm`;

export function roomPages(offer: SpecOffer) {
  const groups = roomGroups(offer);
  return [...groups].flatMap(([key, layouts]) => {
    const versions = languages.map(({ lang }) => ({ lang, path: categoryPath(lang, key) }));
    const smallest = layouts.reduce((a, b) => a.area <= b.area ? a : b);
    return versions.map(({ lang, path }) => {
      const copy = categoryCopy(lang), category = copy.categories[key], rooms = roomCopy(lang);
      const format = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
      const area = (layout: Layout) => format.format(layout.area) + ' m²';
      const example = copy.example.replace('{size}', size(smallest)).replace('{area}', area(smallest))
        .replace('{title}', rooms.rooms[smallest.id].title);
      const faqs: [string, string][] = [[category.question, category.answer], [copy.smallest, example], [copy.measurements, copy.answer]];
      const items = layouts.map(({ id }) => ({ id, name: rooms.rooms[id].title, image: '/onboarding/' + id + '.jpg' }));
      return {
        lang, path, versions, layouts, area, items, faqs, key, categories: [...groups.keys()],
        slug: path.slice(1, -1), label: rooms.groups[key], title: category.heading + ' | FurniDraw', description: category.intro,
      };
    });
  });
}

type RoomPage = ReturnType<typeof roomPages>[number];

export function roomPageBody(c: MarketingCopy, page: RoomPage) {
  const { lang, layouts, key, versions, area } = page;
  const h = homeCopy(lang), home = homePath(lang), copy = categoryCopy(lang), rooms = roomCopy(lang);
  const rows = [...layouts].sort((a, b) => a.area - b.area).map(layout =>
    `<tr><th scope="row"><a href="#design-${layout.id}">${e(rooms.rooms[layout.id].title)}</a></th>
      <td>${size(layout)}</td><td>${area(layout)}</td></tr>`).join('');
  const related = page.categories.filter(other => other !== key).map(other =>
    `<a href="${categoryPath(lang, other)}">${e(rooms.groups[other])} ↗</a>`).join('');
  return `<a class="skip-link" href="#main">${e(c.skip)}</a>
    <header><div class="wrap nav"><a class="logo" href="${home}">FurniDraw<i>.</i></a>
      <nav aria-label="FurniDraw"><a class="l" href="${home}#work">${e(copy.all)}</a>${languageMenu(c, versions)}
        <a class="btn sm" rel="nofollow" href="/editor/?lang=${lang}">${e(h.page.openStudio)} ↗</a></nav></div></header>
    <main id="main" class="guide-page wrap room-collection">
      <nav class="breadcrumb" aria-label="Breadcrumb"><a href="${home}">FurniDraw</a> / <a href="${home}#work">${e(copy.all)}</a> / <span aria-current="page">${e(page.label)}</span></nav>
      <div class="room-intro"><div><h1>${e(copy.categories[key].heading)}</h1><p class="lede">${e(page.description)}</p>
        <a class="text-link" href="#compare">${e(copy.compare)} ↓</a></div>
        <figure><a href="#design-${page.items[0]!.id}"><img src="${page.items[0]!.image}" width="800" height="500" fetchpriority="high" alt="${e(page.items[0]!.name)}"></a>
          <figcaption>${e(page.items[0]!.name)} · ${size(layouts[0]!)}</figcaption></figure></div>
      <section id="compare"><h2>${e(copy.compare)}</h2>
        <table class="room-comparison" aria-label="${e(copy.compare)}"><thead><tr><th scope="col">${e(page.label)}</th>
          <th scope="col">${e(copy.size)}</th><th scope="col">${e(copy.area)}</th></tr></thead><tbody>${rows}</tbody></table>
        <div class="room-grid">${layouts.map(layout => roomCard(lang, h.studio, layout, size(layout) + ' · ' + area(layout))).join('')}</div>
      </section>
      <section class="guide-faq"><h2>${e(h.page.faq)}</h2>${page.faqs.map(([q, a]) =>
        `<details><summary>${e(q)}</summary><p>${e(a)}</p></details>`).join('')}</section>
      <section class="related"><h2 class="eyebrow">${e(h.page.keepExploring)}</h2><div class="related-links">${related}</div></section>
    </main>${footerHtml(c, versions)}`;
}
