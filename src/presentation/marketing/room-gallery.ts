import { starterLayouts } from '../../application/projects/starter-layouts';
import { BUILT_IN_LAYOUTS } from '../../application/projects/built-in-layouts';
import type { SpecOffer } from '../../application/spec/build-from-spec';
import { starterDesignHref } from '../../domain/project/starter-design';
import type { RoomTemplateId } from '../../domain/rooms/room-templates';
import type { HomeCopy } from './home-copy';
import { escapeHtml as e } from './seo';
import en from './room-locales/en.json';
import de from './room-locales/de.json';
import es from './room-locales/es.json';
import fr from './room-locales/fr.json';
import pl from './room-locales/pl.json';
import pt from './room-locales/pt.json';
import tr from './room-locales/tr.json';

type GalleryCopy = {
  groups: Record<string, string>;
  rooms: Record<RoomTemplateId, { title: string; description: string }>;
};
const copies: Record<string, GalleryCopy> = { en, de, es, fr, pl, pt, tr };

// Render the site's offer at build time. Even collapsed groups contain the full text and editor links.
export function roomGallery(lang: string, s: HomeCopy['studio'], offer: SpecOffer) {
  const copy: GalleryCopy = copies[lang] ?? en;
  const groups = new Map<string, string[]>();
  for (const { id, item } of starterLayouts(offer, true)) {
    if (!Object.hasOwn(BUILT_IN_LAYOUTS, id)) continue;
    const { title, description } = copy.rooms[id as RoomTemplateId];
    const href = starterDesignHref(lang, { kind: 'room', room: id });
    const cards = groups.get(item.room) ?? [];
    cards.push(`<article class="room-card" id="design-${e(id)}">
      <img src="/onboarding/${encodeURIComponent(id)}.jpg" width="800" height="500" loading="lazy" decoding="async" alt="${e(title)}">
      <h3>${e(title)}</h3><p>${e(description)}</p>
      <a rel="nofollow" href="${e(href)}">${e(s.openLink)}<span class="sr-only"> ${e(title)}</span> <span aria-hidden="true">↗</span></a>
    </article>`);
    groups.set(item.room, cards);
  }
  if (!groups.size) return '';
  const sections = [...groups].map(([key, cards], i) =>
    `<details class="room-group"${i === 0 ? ' open' : ''}><summary>${e(copy.groups[key] ?? key)} <span>${cards.length}</span></summary>
      <div class="room-grid">${cards.join('')}</div></details>`).join('');
  return `<section class="sheet work" id="work" aria-labelledby="work-title"><div class="wrap">
    <header class="sheet-head"><p class="label" data-reveal>${e(s.workLabel)}</p>
      <h2 id="work-title" data-reveal>${e(s.workTitle)} <em>${e(s.workEm)}</em></h2></header>
    ${sections}</div></section>`;
}
