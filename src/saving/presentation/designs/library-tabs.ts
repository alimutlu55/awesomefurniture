/** What one tab shows: its list, right under the tabs, and what stands above them while that list is shown. */
export interface TabPage {
  readonly above: HTMLElement;
  readonly element: HTMLElement;
}
/** A second page beside the designs, which the person turns to at the top of the list. The app hands it in: their AI images. */
export interface PageBeside extends TabPage {
  readonly title: string;
  /** It is on show, or not any more. */
  shown(on: boolean): void;
  /** Whether something new waits on it. */
  readonly waiting: boolean;
  /** Hears each time that may have changed; answers with what ends that. */
  subscribe(listener: () => void): () => void;
}
export type LibraryPage = 'designs' | 'beside';

/** The tabs of the two pages: the designs, and what the app puts beside them. `turned` hears which one the person chose. */
export function createLibraryTabs(document: Document, designs: TabPage, beside: PageBeside, turned: (page: LibraryPage) => void) {
  const element = document.createElement('div');
  element.className = 'tabs'; element.setAttribute('role', 'tablist');
  const shownBy: Record<LibraryPage, TabPage> = { designs, beside };
  const pages: readonly LibraryPage[] = ['designs', 'beside'];
  let shown: LibraryPage = 'designs';
  const tabs = pages.map(page => {
    const tab = document.createElement('button');
    tab.type = 'button'; tab.id = 'tab-' + page; tab.setAttribute('role', 'tab'); tab.setAttribute('aria-controls', 'page-' + page);
    tab.textContent = (page === 'designs' ? 'Your designs' : beside.title) + ' ';
    const panel = shownBy[page].element;
    panel.id = 'page-' + page; panel.setAttribute('role', 'tabpanel'); panel.setAttribute('aria-labelledby', tab.id);
    tab.addEventListener('click', () => { if (page !== shown) choose(page); });
    return tab;
  }), fresh = document.createElement('i');
  element.append(...tabs);
  fresh.textContent = 'New';

  /** Shows one of the two; `null`: neither, while the library is away. */
  function show(page: LibraryPage | null) {
    if (page) shown = page;
    for (const [at, tab] of tabs.entries()) {
      const on = pages[at] === shown, { above, element: panel } = shownBy[pages[at]!];
      tab.setAttribute('aria-selected', String(on)); tab.tabIndex = on ? 0 : -1;
      above.hidden = panel.hidden = !on;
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
