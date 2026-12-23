import type { SpecOffer } from '../../spec/application/spec-offer';
import { starterDesignHref } from '../../ideas/domain/project/starter-design';
import type { HomeCopy } from './home-copy';
import { escapeHtml as e } from './seo';
import { categoryCopy, categoryPath, roomCopy, roomGroups, type Layout } from './room-catalog';

export function roomCard(lang: string, s: HomeCopy['studio'], layout: Layout, measurements = '', eager = false) {
  const { id } = layout, { title, description } = roomCopy(lang).rooms[id];
  const href = starterDesignHref(lang, { kind: 'room', room: id });
  return `<article class="room-card" id="design-${e(id)}">
    <img src="/onboarding/${encodeURIComponent(id)}.jpg" width="800" height="500" loading="${eager ? 'eager' : 'lazy'}" decoding="async" alt="${e(title)}">
    <h3>${e(title)}</h3>${measurements ? `<span class="label">${e(measurements)}</span>` : ''}<p>${e(description)}</p>
    <a rel="nofollow" href="${e(href)}">${e(s.openLink)}<span class="sr-only"> ${e(title)}</span> <span aria-hidden="true">↗</span></a>
  </article>`;
}

// Even collapsed groups contain the full text and editor links.
export function roomGallery(lang: string, s: HomeCopy['studio'], offer: SpecOffer) {
  const copy = roomCopy(lang), groups = roomGroups(offer);
  if (!groups.size) return '';
  const sections = [...groups].map(([key, layouts], i) =>
    `<details class="room-group"${i === 0 ? ' open' : ''}><summary>${e(copy.groups[key])} <span>${layouts.length}</span></summary>
      <a class="text-link compare-room" href="${categoryPath(lang, key)}">${e(categoryCopy(lang).categories[key].heading)} ↗</a>
      <div class="room-grid">${layouts.map(layout => roomCard(lang, s, layout)).join('')}</div></details>`).join('');
  return `<section class="sheet work" id="work" aria-labelledby="work-title"><div class="wrap">
    <header class="sheet-head"><p class="label" data-reveal>${e(s.workLabel)}</p>
      <h2 id="work-title" data-reveal>${e(s.workTitle)} <em>${e(s.workEm)}</em></h2></header>
    ${sections}</div></section>`;
}
