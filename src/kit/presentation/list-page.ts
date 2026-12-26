import { createFindBar } from './find-bar';
import { createInnerPage, type Link } from './inner-page';

export interface ListPageLook {
  readonly document: Pick<Document, 'createElement'>;
  /** The classes of its cards' grid. */
  readonly classes: string;
  /** What its search says. */
  readonly search: string;
  /** What it says where nothing is found. */
  readonly none: string;
  /** So many cards are drawn at once; the others follow when asked for. */
  readonly page: number;
  /** Told of the cards that were just drawn. */
  drawn?(cards: readonly HTMLElement[]): void;
}
/** The cards for what is typed in the search, each made, itself or as markup, when it is drawn. */
export type CardList = (question: string) => readonly (() => HTMLElement | string)[];

/** The page that See all opens (inner-page.ts): everything there is of one group, with a search in that group alone. Its
 * `host` stands in the panel, hidden until then. */
export function createListPage({ document, classes, search, none, page: step, drawn }: ListPageLook) {
  const host = document.createElement('div');
  host.className = 'list-page bar-only';
  host.hidden = true;
  host.innerHTML = `<div class="${classes}"></div><button type="button" class="bar-wide" hidden>Load more</button><p class="bar-about small-note" hidden></p>`;
  const grid = host.querySelector<HTMLElement>('div')!, more = host.querySelector<HTMLButtonElement>('button')!, nothing = host.querySelector<HTMLElement>('p')!;
  nothing.textContent = none;
  let list: CardList = () => [], count = step;
  const find = createFindBar({ document, typed: () => { count = step; draw(); } });
  find.show(search);
  const page = createInnerPage({ document, shows: host, tools: find.host, left() { host.hidden = true; list = () => []; draw(); } });
  /** Adds the cards that are not drawn yet, up to `count`; answers which. */
  function append(cards: ReturnType<CardList>) {
    const from = grid.childElementCount;
    for (const make of cards.slice(from, count)) {
      const card = make();
      if (typeof card === 'string') grid.insertAdjacentHTML('beforeend', card); else grid.append(card);
    }
    const made = ([...grid.children] as HTMLElement[]).slice(from);
    more.hidden = cards.length <= count;
    drawn?.(made);
    return made;
  }
  function draw() {
    const cards = list(find.question());
    grid.replaceChildren();
    append(cards);
    nothing.hidden = cards.length > 0;
  }
  more.onclick = () => {
    count += step;
    const [first] = append(list(find.question()));
    first?.focus({ preventScroll: true });
  };
  return {
    host,
    /** Opens it with the cards of one group, from its See all (`link`); `from`: the page that has it, where that is not the
     * panel. */
    open(title: string, cards: CardList, link: Link, from?: string) {
      find.empty();
      list = cards; count = step;
      host.hidden = false;
      draw();
      page.show(title, link, from);
      host.hidden = !page.on;
    },
    /** What it lists is another thing now. */
    refresh() { if (page.on) draw(); },
  };
}
