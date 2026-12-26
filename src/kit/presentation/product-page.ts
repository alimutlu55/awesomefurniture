import { searchFor } from '../../basics/domain/language/word-search';
import { translate } from './i18n/language';
import { createFilteredFindBar } from './find-bar';
import { esc } from './editor-format.js';
import { keepFocus } from './keep-focus';
import { bindTabLine } from './tab-line';
import { about, card, cardGrid, groupHeading, nothingHere, tab, type Card } from './section-parts';

/** One thing to put in or to choose: a card. Its `attributes` say what a press does, and who shows the page hears it. */
export type Product = Card & { /** What it is for, which the search finds it by; its card does not say it. */ readonly words?: string | undefined };
export interface ProductGroup { readonly id: string; readonly label: string; readonly products: readonly Product[] }

export interface ProductPagePorts {
  readonly document: Document;
  /** Tells its filter apart from another one on the page. */
  readonly id: string;
  /** What the search asks for; none: the page has no search. */
  readonly search?: string;
  /** What stands over the groups, and under them. They give way while a person searches, and what is under them for one group too. */
  readonly over?: readonly HTMLElement[];
  readonly under?: readonly HTMLElement[];
}

const ALL = '';

/**
 * A panel of things to choose from, for what is beside the room: a search with its filter, a tab for each group, and
 * the groups one below the other, each with its cards. It shows whatever groups it is given: one without a product is not
 * there, and a new one shows by itself.
 */
export function createProductPage({ document, id, search, over = [], under = [] }: ProductPagePorts) {
  const [host, top, tabs, body] = ['div', 'div', 'div', 'div'].map(tag => document.createElement(tag)) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement];
  host.className = 'product-page bar-only';
  top.className = 'bar-top';
  tabs.className = 'bar-tabs'; tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Show');
  bindTabLine(tabs);
  let groups: readonly ProductGroup[] = [], word: string | undefined, chosen = ALL, fitting = false, drawn = '';
  const find = search === undefined ? undefined : createFilteredFindBar({ document, typed: () => { draw(); } }, { id, cleared: () => { filter!.value = 'all'; fitting = false; draw(); },
    fields: '<label class="bar-filter-one"><span>Show</span><select><option value="all">Everything</option><option value="fitting">Only what fits here</option></select></label>' });
  const filter = find?.fields.querySelector('select');
  if (filter) filter.onchange = () => { fitting = filter.value === 'fitting'; draw(); };
  top.append(...(find ? [find.host] : []), tabs);
  host.append(top, ...over, body, ...under);

  function draw() {
    const question = find?.question() ?? '', finds = searchFor(question), said = (...texts: (string | undefined)[]) => texts.flatMap(text => text ? [translate(text), text] : []);
    const there = groups.map(group => ({ ...group, products: group.products.filter(({ off }) => !fitting || !off) })).filter(group => group.products.length);
    const only = question ? undefined : there.find(group => group.id === chosen);
    const shown = question ? there.map(group => ({ ...group, products: group.products.filter(({ name, note, words }) => finds(said(group.label, name, note, words))) })).filter(group => group.products.length) : only ? [only] : there;
    find?.show(search!, fitting);
    for (const part of over) part.classList.toggle('bar-away', !!question);
    for (const part of under) part.classList.toggle('bar-away', !!question || !!only);
    tabs.hidden = !!question || there.length < 2;
    const line = [{ id: ALL, label: 'All' }, ...there].map(group => tab({ attributes: `data-group="${esc(group.id)}"`, label: group.label, on: group.id === (only?.id ?? ALL) })).join('');
    const cards = shown.map(group => groupHeading(group.label) + group.products.map(card).join(''));
    // As it was drawn it stays: a person keeps their place in it, and the button they are on.
    const now = line + cards.join('') + question + word;
    if (now === drawn) return;
    drawn = now;
    keepFocus(host, () => {
      tabs.innerHTML = line;
      body.innerHTML = cards.length ? (word && !question ? about(word) : '') + cardGrid(cards) : nothingHere(question ? 'Nothing was found. Try a shorter word.' : 'Nothing fits here now.');
    });
  }
  host.addEventListener('click', event => {
    const group = (event.target as HTMLElement).closest<HTMLElement>('[data-group]')?.dataset.group;
    if (group !== undefined) { chosen = group; draw(); }
  });
  return {
    host,
    /** Shows these groups, and over them a word on them where there is one to say. */
    show(now: readonly ProductGroup[], about?: string) { groups = now; word = about; draw(); },
    /** As it is when a person comes to it: every group, and nothing searched for. */
    start() { chosen = ALL; find?.empty(); draw(); },
  };
}
