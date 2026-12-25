import { esc } from './editor-format.js';

const PREVIEW = 6, PAGE = 12;

export interface CardRail {
  readonly title: string;
  /** The markup of each card. */
  readonly cards: readonly string[];
  /** Told of each card that comes into view. */
  readonly seen?: ((card: HTMLElement) => void) | undefined;
}

/** What is ready made: its first ones, and with See all the others, one page after the other. Only one page of its pictures is
 * on the page until a person asks for more. */
export function createCardRail(document: Document, { title, cards, seen }: CardRail): HTMLElement {
  const section = document.createElement('section');
  section.className = 'card-rail';
  section.innerHTML = `<b>${esc(title)}</b><div class="rail-tools">${cards.length <= 2 ? '' : '<button type="button" class="bar-link" data-expand aria-expanded="false">See all</button>'}</div>
    <div class="rail-cards"></div><button type="button" class="bar-wide" data-more hidden>Load more</button>`;
  const rail = section.querySelector<HTMLElement>('.rail-cards')!, more = section.querySelector<HTMLButtonElement>('[data-more]')!;
  const toggle = section.querySelector<HTMLButtonElement>('[data-expand]');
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
  if (toggle) toggle.onclick = () => {
    const expand = rail.classList.toggle('expanded');
    if (expand) offset = rail.scrollLeft;
    toggle.textContent = expand ? 'Show less' : 'See all';
    toggle.setAttribute('aria-expanded', String(expand));
    rail.replaceChildren();
    append(expand ? PAGE : PREVIEW);
    if (!expand) { rail.scrollLeft = offset; section.scrollIntoView({ block: 'nearest' }); }
  };
  append(PREVIEW);
  return section;
}
