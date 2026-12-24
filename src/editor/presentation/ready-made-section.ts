import { esc } from '../../kit/presentation/editor-format.js';

const previewCount = 6, pageSize = 12;

export interface ReadyMadeSection {
  readonly title: string;
  readonly about?: string;
  /** The markup of each card. */
  readonly cards: readonly string[];
  /** Told of each ready-made room that comes into view. */
  readonly seen?: (id: string) => void;
}

/** What is ready made, in one row that a person can page through or open out. Only one page of its pictures is on the page
 * until they ask for more. */
export function readyMadeSection(document: Document, { title, about, cards, seen }: ReadyMadeSection): HTMLElement {
  const section = document.createElement('section');
  section.className = 'fc-featured';
  section.innerHTML = `<b>${esc(title)}</b><div class="fc-tools">
    ${cards.length > 2 ? `<div class="fc-paging"><button type="button" data-step="-1" aria-label="Previous designs">‹</button>
      <button type="button" data-step="1" aria-label="Next designs">›</button></div><button type="button" data-expand aria-expanded="false">See all</button>` : ''}
    </div>${about ? `<p class="fc-about fc-bar-only">${esc(about)}</p>` : ''}
    <div class="fc-rail"></div><button type="button" data-more hidden>Load more</button>`;
  const rail = section.querySelector<HTMLElement>('.fc-rail')!, more = section.querySelector<HTMLButtonElement>('[data-more]')!;
  const toggle = section.querySelector<HTMLButtonElement>('[data-expand]'), paging = section.querySelector<HTMLElement>('.fc-paging');
  const Observer = document.defaultView?.IntersectionObserver;
  const watcher = seen && Observer && new Observer(entries => {
    for (const { isIntersecting, target } of entries) if (isIntersecting) { seen((target as HTMLElement).dataset.designCard!); watcher!.unobserve(target); }
  });
  let offset = 0;
  function append(count: number) {
    const start = rail.childElementCount;
    rail.insertAdjacentHTML('beforeend', cards.slice(start, start + count).join(''));
    more.hidden = !rail.classList.contains('expanded') || rail.childElementCount >= cards.length;
    if (watcher) for (const card of [...rail.querySelectorAll('[data-design-card]')].slice(start)) watcher.observe(card);
  }
  more.onclick = () => {
    const next = rail.childElementCount;
    append(pageSize);
    (rail.children[next] as HTMLElement | undefined)?.focus();
  };
  if (paging) paging.onclick = event => {
    const step = (event.target as HTMLElement).closest<HTMLElement>('[data-step]')?.dataset.step;
    if (step) rail.scrollBy({ left: Number(step) * (rail.clientWidth + parseFloat(getComputedStyle(rail).columnGap)), behavior: 'smooth' });
  };
  if (toggle) toggle.onclick = () => {
    const expand = rail.classList.toggle('expanded');
    if (expand) offset = rail.scrollLeft;
    paging?.toggleAttribute('hidden', expand);
    toggle.textContent = expand ? 'Show less' : 'See all';
    toggle.setAttribute('aria-expanded', String(expand));
    rail.replaceChildren();
    append(expand ? pageSize : previewCount);
    if (!expand) { rail.scrollLeft = offset; section.scrollIntoView({ block: 'nearest' }); }
  };
  append(previewCount);
  return section;
}
