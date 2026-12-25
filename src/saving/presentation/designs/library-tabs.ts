/** A second page beside the designs, which the person turns to at the top. The app hands it in: their AI images. */
export interface PageBeside {
  readonly title: string;
  readonly element: HTMLElement;
  /** What the designs are called, by their ids: told each time the list of them is. */
  designs?(names: ReadonlyMap<string, string>): void;
  /** It is on show, or not any more. */
  shown(on: boolean): void;
  /** Whether something new waits on it. */
  readonly waiting: boolean;
  /** Hears each time that may have changed; answers with what ends that. */
  subscribe(listener: () => void): () => void;
}
export type LibraryPage = 'designs' | 'beside';

/** The tabs of the two pages: the designs, and what the app puts beside them. `turned` hears which one the person chose. */
export function createLibraryTabs(document: Document, designs: HTMLElement, beside: PageBeside, turned: (page: LibraryPage) => void) {
  const element = document.createElement('div');
  element.className = 'tabs'; element.setAttribute('role', 'tablist');
  const panels: Record<LibraryPage, HTMLElement> = { designs, beside: beside.element };
  const pages: readonly LibraryPage[] = ['designs', 'beside'];
  let shown: LibraryPage = 'designs';
  const tabs = pages.map(page => {
    const tab = document.createElement('button');
    tab.type = 'button'; tab.id = 'tab-' + page; tab.setAttribute('role', 'tab'); tab.setAttribute('aria-controls', 'page-' + page);
    tab.textContent = (page === 'designs' ? 'Your designs' : beside.title) + ' ';
    panels[page].id = 'page-' + page; panels[page].setAttribute('role', 'tabpanel'); panels[page].setAttribute('aria-labelledby', tab.id);
    tab.addEventListener('click', () => { if (page !== shown) choose(page); });
    return tab;
  }), fresh = document.createElement('i');
  element.append(...tabs);
  fresh.textContent = 'New';

  /** Shows one of the two; `null`: neither, while the library is away. */
  function show(page: LibraryPage | null) {
    if (page) shown = page;
    for (const [at, tab] of tabs.entries()) {
      const on = pages[at] === shown;
      tab.setAttribute('aria-selected', String(on)); tab.tabIndex = on ? 0 : -1;
      panels[pages[at]!].hidden = !on;
    }
    beside.shown(page === 'beside');
    mark();
  }
  /** A page's own news is on it: only the other tab says that something waits. */
  function mark() { if (beside.waiting && shown !== 'beside') tabs[1]!.append(fresh); else fresh.remove(); }
  function choose(page: LibraryPage) { show(page); focus(); turned(page); }
  const focus = () => { tabs[pages.indexOf(shown)]!.focus({ preventScroll: true }); };
  element.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault(); choose(shown === 'designs' ? 'beside' : 'designs');
  });
  const stop = beside.subscribe(mark);
  show(null);
  return { element, show, choose, focus, dispose() { stop(); } };
}
