import { icon } from './editor-format.js';

export interface FindBarPorts {
  readonly document: Pick<Document, 'createElement'>;
  /** Tells it apart from another one on the page. */
  readonly id: string;
  /** The fields of the filter, as markup: whoever made them reads them. */
  readonly filter: string;
  /** Other words are typed. */
  typed(): void;
  /** The filter is to be empty again. */
  cleared(): void;
}

/** The search of a section and, behind the button beside it, its filter. Escape empties the search. */
export function createFindBar({ document, id, filter, typed, cleared }: FindBarPorts) {
  const host = document.createElement('div');
  host.className = 'bar-finder bar-only';
  host.innerHTML = `<div class="bar-find"><label>${icon('search')}<input type="search" autocomplete="off" enterkeyhint="search"></label>
    <button type="button" data-filter aria-label="Filter" title="Filter" aria-expanded="false" aria-controls="${id}">${icon('sliders')}</button></div>
    <div class="bar-filter" id="${id}" hidden>${filter}<button type="button" class="bar-clear" data-filter-clear>Clear the filter</button></div>`;
  const search = host.querySelector('input')!, open = host.querySelector<HTMLElement>('[data-filter]')!, fields = host.querySelector<HTMLElement>('.bar-filter')!;
  let question = '';
  search.oninput = () => { question = search.value; typed(); };
  search.onkeydown = event => { if (event.key === 'Escape' && question) { event.stopPropagation(); search.value = question = ''; typed(); } };
  open.onclick = () => { fields.hidden = !fields.hidden; open.setAttribute('aria-expanded', String(!fields.hidden)); };
  host.querySelector<HTMLElement>('[data-filter-clear]')!.onclick = cleared;
  return {
    host,
    /** The filter's fields. */
    fields,
    question: () => question.trim(),
    /** Says what can be searched, and whether the filter leaves something out. */
    show(placeholder: string, filtered: boolean) {
      if (search.placeholder !== placeholder) { search.placeholder = placeholder; search.setAttribute('aria-label', placeholder); }
      open.classList.toggle('on', filtered);
    },
    empty() { search.value = question = ''; },
  };
}
