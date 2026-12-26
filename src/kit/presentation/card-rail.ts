import { esc } from './editor-format.js';
import { besideRoom } from './panel-over-room';

const PREVIEW = 6, PAGE = 12;

export interface CardRail {
  readonly title: string;
  /** The markup of each card. */
  readonly cards: readonly string[];
  /** Told of the cards that were just drawn. */
  readonly drawn?: ((cards: readonly HTMLElement[]) => void) | undefined;
  /** Opens the page of all of them, beside the room, from its `link`. */
  all(link: HTMLElement): void;
}

/** What is ready made: its first ones, and with See all the others: beside the room on a page of their own (list-page.ts), in a
 * sheet in place, a few at a time. */
export function createCardRail(document: Document, { title, cards, drawn, all }: CardRail): HTMLElement {
  const section = document.createElement('section');
  section.className = 'card-rail';
  section.innerHTML = `<b>${esc(title)}</b><div class="rail-tools">${cards.length <= 2 ? '' : '<button type="button" class="bar-link" data-expand aria-expanded="false">See all</button>'}</div>
    <div class="rail-cards"></div><button type="button" class="bar-wide" data-more hidden>Load more</button>`;
  const rail = section.querySelector<HTMLElement>('.rail-cards')!, more = section.querySelector<HTMLButtonElement>('[data-more]')!;
  const toggle = section.querySelector<HTMLButtonElement>('[data-expand]');
  let offset = 0;
  function append(count: number) {
    const start = rail.childElementCount;
    rail.insertAdjacentHTML('beforeend', cards.slice(start, start + count).join(''));
    more.hidden = !rail.classList.contains('expanded') || rail.childElementCount >= cards.length;
    drawn?.(([...rail.children] as HTMLElement[]).slice(start));
  }
  more.onclick = () => {
    const next = rail.childElementCount;
    append(PAGE);
    (rail.children[next] as HTMLElement | undefined)?.focus();
  };
  if (toggle) toggle.onclick = () => {
    if (besideRoom(section)) { all(toggle); return; }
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

/** Tells of each card that comes into view, once: give it the cards as they are drawn. */
export function watchCards(document: Document, seen: (card: HTMLElement) => void): (cards: readonly HTMLElement[]) => void {
  const Observer = document.defaultView?.IntersectionObserver;
  if (!Observer) return () => {};
  const watcher = new Observer(entries => {
    for (const { isIntersecting, target } of entries) if (isIntersecting) { seen(target as HTMLElement); watcher.unobserve(target); }
  });
  return cards => { for (const card of cards) watcher.observe(card); };
}
