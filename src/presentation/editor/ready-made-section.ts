import { catalogCard, type CatalogCard } from './catalog-cards';
import { esc } from './editor-format.js';
import type { ReadyMadeCards, CatalogState } from './furniture-catalog';

const previewCount = 6, pageSize = 12;

export function designCards(ready: ReadyMadeCards | undefined, room: CatalogState['room']): CatalogCard[] {
  if (!ready) return [];
  const rooms = ready.rooms.filter(r => room === 'all' || r.item.room === room);
  // One of each room first, preserving the catalog order within each type.
  const seen = new Set<string>();
  const first: CatalogCard[] = [], rest: CatalogCard[] = [];
  for (const { id, label, item } of rooms) {
    const group = seen.has(item.room) ? rest : first;
    seen.add(item.room);
    group.push({ kind: 'room', id, name: label,
      art: `<img alt="" loading="lazy" decoding="async" draggable="false" src="/onboarding/${encodeURIComponent(id)}.jpg">` });
  }
  return [...first, ...rest];
}

/** Keep only one page of artwork in the DOM until the person asks for more. `last` puts the row after everything else
 * (whole rooms, under the categories a person came to add from) rather than above the title. */
export function readyMadeSection(host: HTMLElement, title: string, cards: CatalogCard[], ready?: ReadyMadeCards, last = false) {
  if (!cards.length) return;
  const section = host.ownerDocument.createElement('section');
  section.className = 'fc-featured';
  section.innerHTML = `<b>${esc(title)}</b><div class="fc-tools">
    ${cards.length > 2 ? `<div class="fc-paging"><button type="button" data-step="-1" aria-label="Previous designs">‹</button>
      <button type="button" data-step="1" aria-label="Next designs">›</button></div><button type="button" data-expand aria-expanded="false">See all</button>` : ''}
    </div>
    <div class="fc-rail"></div><button type="button" data-more hidden>Load more</button>`;
  const rail = section.querySelector<HTMLElement>('.fc-rail')!;
  const more = section.querySelector<HTMLButtonElement>('[data-more]')!;
  const toggle = section.querySelector<HTMLButtonElement>('[data-expand]');
  const container = host.closest<HTMLElement>('.mobile-add-browser');
  function recordVisible() {
    const bounds = rail.getBoundingClientRect();
    const area = container?.getBoundingClientRect();
    for (const card of rail.querySelectorAll<HTMLElement>('[data-design-card]')) {
      const r = card.getBoundingClientRect();
      if (r.width && r.right > bounds.left && r.left < bounds.right && area && r.top < area.bottom && r.bottom > area.top)
        ready?.note(card.dataset.designCard!, 'impression');
    }
  }
  rail.onscroll = recordVisible;
  if (container) container.onscroll = recordVisible;
  let offset = 0, top = 0;
  function append(count: number) {
    const start = rail.childElementCount;
    rail.insertAdjacentHTML('beforeend', cards.slice(start, start + count).map(catalogCard).join(''));
    more.hidden = !rail.classList.contains('expanded') || rail.childElementCount >= cards.length;
    recordVisible();
  }
  more.onclick = () => {
    const next = rail.querySelectorAll('button.fc-tile').length;
    append(pageSize);
    (rail.children[next] as HTMLElement)?.focus();
  };
  if (toggle) toggle.onclick = () => {
    const expand = rail.classList.toggle('expanded');
    if (expand) { offset = rail.scrollLeft; top = container?.scrollTop ?? 0; }
    section.querySelector('.fc-paging')?.toggleAttribute('hidden', expand);
    toggle.textContent = expand ? 'Show less' : 'See all';
    toggle.setAttribute('aria-expanded', String(expand));
    rail.replaceChildren();
    append(expand ? pageSize : previewCount);
    if (!expand) { rail.scrollLeft = offset; if (container) container.scrollTop = top; }
  };
  rail.onclick = event => {
    const card = (event.target as Element).closest<HTMLButtonElement>('[data-design-card]');
    if (card && ready) {
      const id = card.dataset.designCard!;
      ready.note(id, 'selected');
      void ready.place(id, card);
    }
  };
  if (last) host.append(section); else host.querySelector('.fc-title')!.before(section);
  append(previewCount);
}
