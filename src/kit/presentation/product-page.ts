import { searchFor } from '../../basics/domain/language/word-search';
import { translate } from './i18n/language';
import { createFindBar } from './find-bar';
import { about, card, chip, groupHeading, lookToggle, nothingHere, type Card } from './section-parts';

/** One thing to put in or to choose: a card. Its `attributes` say what a press does, and who shows the page hears it. */
export type Product = Card;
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
 * A section of things to choose from, for what is beside the room: a search with its filter, a chip for each group, and
 * the groups one below the other, each with its cards. It shows whatever groups it is given: one without a product is not
 * there, and a new one shows by itself.
 */
export function createProductPage({ document, id, search, over = [], under = [] }: ProductPagePorts) {
  const host = document.createElement('div'), chips = document.createElement('div'), body = document.createElement('div');
  host.className = 'product-page bar-only';
  chips.className = 'bar-chips'; chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Show');
  let groups: readonly ProductGroup[] = [], word: string | undefined, chosen = ALL, asList = false, fitting = false, drawn = '';
  const find = search === undefined ? undefined : createFindBar({ document, id, typed: () => { draw(); }, cleared: () => { filter!.value = 'all'; fitting = false; draw(); },
    filter: '<label class="bar-filter-one"><span>Show</span><select><option value="all">Everything</option><option value="fitting">Only what fits here</option></select></label>' });
  const filter = find?.fields.querySelector('select');
  if (filter) filter.onchange = () => { fitting = filter.value === 'fitting'; draw(); };
  host.append(...(find ? [find.host] : []), ...over, chips, body, ...under);

  function draw() {
    const question = find?.question() ?? '', finds = searchFor(question), said = (...texts: (string | undefined)[]) => texts.flatMap(text => text ? [translate(text), text] : []);
    const there = groups.map(group => ({ ...group, products: group.products.filter(({ off }) => !fitting || !off) })).filter(group => group.products.length);
    const only = question ? undefined : there.find(group => group.id === chosen);
    const shown = question ? there.map(group => ({ ...group, products: group.products.filter(({ name, note }) => finds(said(group.label, name, note))) })).filter(group => group.products.length) : only ? [only] : there;
    find?.show(search!, fitting);
    host.classList.toggle('as-list', asList);
    for (const part of over) part.classList.toggle('bar-away', !!question);
    for (const part of under) part.classList.toggle('bar-away', !!question || !!only);
    chips.hidden = !!question || there.length < 2;
    const lines = [{ id: ALL, label: 'Everything' }, ...there].map(group => chip({ attributes: `data-group="${group.id}"`, label: group.label, on: group.id === (only?.id ?? ALL) })).join('');
    const cards = shown.map((group, i) => groupHeading(group.label, group.products.length, i ? '' : lookToggle(asList)) + group.products.map(card).join('')).join('');
    // As it was drawn it stays: a person keeps their place in it, and the button they are on.
    const now = lines + cards + question + word;
    if (now === drawn) return;
    drawn = now;
    chips.innerHTML = lines;
    body.innerHTML = cards ? (word && !question ? about(word) : '') + `<div class="bar-cards">${cards}</div>` : nothingHere(question ? 'Nothing was found. Try a shorter word.' : 'Nothing fits here now.');
  }
  host.addEventListener('click', event => {
    const { group, look } = (event.target as HTMLElement).closest<HTMLElement>('button')?.dataset ?? {};
    if (group !== undefined) { chosen = group; draw(); chips.querySelector<HTMLElement>(`[data-group="${group}"]`)?.focus({ preventScroll: true }); }
    else if (look !== undefined) { asList = look === 'list'; draw(); body.querySelector<HTMLElement>(`[data-look="${look}"]`)?.focus({ preventScroll: true }); }
  });
  return {
    host,
    /** Shows these groups, and over them a word on them where there is one to say. */
    show(now: readonly ProductGroup[], about?: string) { groups = now; word = about; draw(); },
    /** As it is when a person comes to it: every group, and nothing searched for. */
    start() { chosen = ALL; find?.empty(); draw(); },
  };
}
