import { icon } from './editor-format.js';

export interface FindBarPorts {
  readonly document: Pick<Document, 'createElement'>;
  /** Other words are typed. */
  typed(): void;
}
export interface FindFilter {
  /** Tells it apart from another one on the page. */
  readonly id: string;
  /** Its fields, as markup: whoever made them reads them. */
  readonly fields: string;
  /** It is to be empty again. */
  cleared(): void;
}

/** The search of a section. Escape empties it. */
export function createFindBar({ document, typed }: FindBarPorts) {
  const host = document.createElement('div');
  host.className = 'bar-finder bar-only';
  host.innerHTML = `<div class="bar-find"><label>${icon('search')}<input type="search" autocomplete="off" enterkeyhint="search"></label></div>`;
  const search = host.querySelector('input')!;
  let question = '';
  search.oninput = () => { question = search.value; typed(); };
  search.onkeydown = event => { if (event.key === 'Escape' && question) { event.stopPropagation(); search.value = question = ''; typed(); } };
  return {
    host,
    question: () => question.trim(),
    /** Says what can be searched. */
    show(placeholder: string) { if (search.placeholder !== placeholder) { search.placeholder = placeholder; search.setAttribute('aria-label', placeholder); } },
    empty() { search.value = question = ''; },
  };
}

/** The same search with a filter behind the button beside it. */
export function createFilteredFindBar(ports: FindBarPorts, { id, fields: markup, cleared }: FindFilter) {
  const find = createFindBar(ports), { host } = find;
  host.firstElementChild!.insertAdjacentHTML('beforeend', `<button type="button" data-filter aria-label="Filter" title="Filter" aria-expanded="false" aria-controls="${id}">${icon('sliders')}</button>`);
  host.insertAdjacentHTML('beforeend', `<div class="bar-filter" id="${id}" hidden>${markup}<button type="button" class="bar-clear" data-filter-clear>Clear the filter</button></div>`);
  const open = host.querySelector<HTMLElement>('[data-filter]')!, fields = host.querySelector<HTMLElement>('.bar-filter')!;
  open.onclick = () => { fields.hidden = !fields.hidden; open.setAttribute('aria-expanded', String(!fields.hidden)); };
  host.querySelector<HTMLElement>('[data-filter-clear]')!.onclick = cleared;
  return {
    ...find,
    /** The filter's fields. */
    fields,
    /** Says too whether the filter leaves something out. */
    show(placeholder: string, filtered: boolean) { find.show(placeholder); open.classList.toggle('on', filtered); },
  };
}
