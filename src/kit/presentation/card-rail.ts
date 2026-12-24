import { esc } from './editor-format.js';

const PREVIEW = 6, PAGE = 12;

export interface CardRail {
  readonly title: string;
  readonly about?: string | undefined;
  /** The markup of each card. */
  readonly cards: readonly string[];
  /** It can be opened out, one page after the other: for a long row. */
  readonly opens?: boolean;
  /** Told of each card that comes into view. */
  readonly seen?: ((card: HTMLElement) => void) | undefined;
}

/** What is ready made, in one row that a person can page through or, where it `opens`, open out. Only one page of its
 * pictures is on the page until they ask for more. */
export function createCardRail(document: Document, { title, about, cards, opens = false, seen }: CardRail): HTMLElement {
  const section = document.createElement('section');
  section.className = 'card-rail';
  section.innerHTML = `<b>${esc(title)}</b><div class="rail-tools">
    ${cards.length > 2 ? `<div class="rail-paging"><button type="button" data-step="-1" aria-label="Previous">‹</button>
      <button type="button" data-step="1" aria-label="Next">›</button></div>${opens ? '<button type="button" data-expand aria-expanded="false">See all</button>' : ''}` : ''}
    </div>${about ? `<p class="bar-about bar-only">${esc(about)}</p>` : ''}
    <div class="rail-cards"></div><button type="button" data-more hidden>Load more</button>`;
  const rail = section.querySelector<HTMLElement>('.rail-cards')!, more = section.querySelector<HTMLButtonElement>('[data-more]')!;
  const toggle = section.querySelector<HTMLButtonElement>('[data-expand]'), paging = section.querySelector<HTMLElement>('.rail-paging');
  const Observer = document.defaultView?.IntersectionObserver;
  const watcher = seen && Observer && new Observer(entries => {
    for (const { isIntersecting, target } of entries) if (isIntersecting) { seen(target as HTMLElement); watcher!.unobserve(target); }
  });
  let offset = 0;
  function append(count: number) {
    const start = rail.childElementCount;
    rail.insertAdjacentHTML('beforeend', cards.slice(start, start + count).join(''));
    more.hidden = !rail.classList.contains('expanded') || rail.childElementCount >= cards.length;
    if (watcher) for (const card of [...rail.children].slice(start)) watcher.observe(card);
  }
  more.onclick = () => {
    const next = rail.childElementCount;
    append(PAGE);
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
    append(expand ? PAGE : PREVIEW);
    if (!expand) { rail.scrollLeft = offset; section.scrollIntoView({ block: 'nearest' }); }
  };
  append(opens ? PREVIEW : cards.length);
  return section;
}
