import { keepFocus } from './keep-focus';
import { about as aboutLine, cardGrid, groupHeading } from './section-parts';

const FIRST = 4;

/** Beside the room a long group of cards starts with its `first` ones, and the link at the end of its heading opens it out
 * (section-parts.css, `.bar-folded`). The chosen card stays in sight. A sheet shows them all. Returns what counts the cards
 * again, for when others are drawn or one is taken away. */
export function foldCards(heading: HTMLElement, cards: HTMLElement, first = FIRST): () => void {
  const link = heading.ownerDocument.createElement('button');
  link.type = 'button';
  link.className = 'bar-link bar-only';
  let folded = true;
  const draw = () => {
    const there = ([...cards.children] as HTMLElement[]).filter(card => !card.hidden);
    there.forEach((card, i) => { card.classList.toggle('bar-rest', i >= first); });
    link.hidden = there.length <= first;
    cards.classList.toggle('bar-folded', folded);
    link.textContent = folded ? 'See all' : 'Show less';
    link.setAttribute('aria-expanded', String(!folded));
  };
  link.onclick = () => { folded = !folded; draw(); };
  heading.append(link);
  draw();
  return draw;
}

export interface CardGroup {
  readonly title: string;
  readonly about?: string;
  /** How many show until the group is opened out. */
  readonly first?: number;
}
/** A folded group of cards under its heading. `show` draws its cards, from their markup, when they are others: the group stays
 * as open as it was, and the keyboard on its card. */
export function createCardGroup(document: Pick<Document, 'createElement'>, { title, about, first }: CardGroup) {
  const host = document.createElement('section');
  host.className = 'bar-only';
  host.innerHTML = groupHeading(title) + (about ? aboutLine(about) : '') + cardGrid([]);
  const cards = host.querySelector<HTMLElement>('.bar-cards')!, fold = foldCards(host.querySelector<HTMLElement>('.bar-head')!, cards, first);
  let drawn = '';
  return {
    host,
    show(markup: readonly string[]) {
      const now = markup.join('');
      if (now === drawn) return;
      drawn = now;
      keepFocus(host, () => { cards.innerHTML = now; fold(); });
    },
  };
}
