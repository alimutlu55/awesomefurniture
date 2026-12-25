import { createInnerPage } from './inner-page';
import { keepFocus } from './keep-focus';
import { about as aboutLine, cardGrid, groupHeading } from './section-parts';

const FIRST = 4;

/** Beside the room a long group of cards shows its `first` ones, and the chosen card with them; the link at the end of its
 * heading opens all of them as a page called `title` (inner-page.ts). A sheet shows them all. Returns what counts the cards
 * again, for when others are drawn or one is taken away. */
export function foldCards(heading: HTMLElement, cards: HTMLElement, title: string, first = FIRST): () => void {
  const document = heading.ownerDocument, link = document.createElement('button');
  link.type = 'button';
  link.className = 'bar-link bar-only';
  link.textContent = 'See all';
  const page = createInnerPage({ document, shows: cards, left: () => { cards.classList.add('bar-folded'); } });
  const draw = () => {
    const there = ([...cards.children] as HTMLElement[]).filter(card => !card.hidden);
    there.forEach((card, i) => { card.classList.toggle('bar-rest', i >= first); });
    link.hidden = there.length <= first;
  };
  link.onclick = () => { page.show(title, () => link); cards.classList.toggle('bar-folded', !page.on); };
  heading.append(link);
  cards.classList.add('bar-folded');
  draw();
  return draw;
}

export interface CardGroup {
  readonly title: string;
  readonly about?: string;
  /** How many show before See all. */
  readonly first?: number;
}
/** A folded group of cards under its heading. `show` draws its cards, from their markup, when they are others: its page stays
 * open, and the keyboard on its card. */
export function createCardGroup(document: Pick<Document, 'createElement'>, { title, about, first }: CardGroup) {
  const host = document.createElement('section');
  host.className = 'bar-only';
  host.innerHTML = groupHeading(title) + (about ? aboutLine(about) : '') + cardGrid([]);
  const cards = host.querySelector<HTMLElement>('.bar-cards')!, fold = foldCards(host.querySelector<HTMLElement>('.bar-head')!, cards, title, first);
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
