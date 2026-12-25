import { createPageHead, pageTop, panelsOf } from './page-head';

/** The pages that are open, by their tops: how each is left, and whether what it shows is no longer there. */
const open = new WeakMap<Element, { leave(): void; gone(): boolean }>();

/** What a page is opened from, as it is on the panel now: a panel may have drawn it anew by the time a person is back. */
export type Link = () => HTMLElement | null;
const topOf = (link: Link) => link()?.getBoundingClientRect().top ?? 0;

export interface InnerPagePorts {
  readonly document: Pick<Document, 'createElement'>;
  /** What the page shows. The rest of the panel is put away while it is open, and stays as it is. */
  readonly shows: HTMLElement;
  /** Stands under the page's title and stays in sight: its search. */
  readonly tools?: HTMLElement;
  /** Told before a person is back, or once the panel is another one. */
  left(): void;
}

/**
 * One part of a panel as a page of its own, beside the room: under its head (page-head.ts) it has the whole panel. The way
 * back leads to the same place of what was there before: its tab, its search and how far it was scrolled.
 */
export function createInnerPage({ document, shows, tools, left }: InnerPagePorts) {
  const head = createPageHead(document, back), top = pageTop(document, head.host, ...(tools ? [tools] : []));
  /** What the page took the place of; null: the page is not open. */
  let over: { readonly panel: HTMLElement; readonly way: readonly HTMLElement[]; readonly scrolled: number; readonly link: Link; readonly at: number } | null = null;

  /** Opens the page from its `link`; `from`: the page that has it, where that is not the panel. */
  function show(title: string, link: Link, from?: string) {
    const frame = panelsOf(shows);
    if (!frame || over) return;
    const way: HTMLElement[] = [];
    let panel = shows;
    while (panel.parentElement && panel.parentElement !== frame) { way.push(panel); panel = panel.parentElement; }
    over = { panel, way, scrolled: panel.scrollTop, link, at: topOf(link) };
    way.forEach((element, i) => { element.classList.add(i ? 'page-way' : 'page-shown'); });
    panel.classList.add('page-on');
    panel.prepend(top);
    head.show(title, from);
    open.set(top, { leave, gone: () => !shows.isConnected || !!shows.closest('[hidden]') });
    panel.scrollTop = 0;
    head.button.focus({ preventScroll: true });
  }
  function leave() {
    if (!over) return;
    for (const element of over.way) element.classList.remove('page-way', 'page-shown');
    over.panel.classList.remove('page-on');
    top.remove();
    over = null;
    left();
  }
  function back() {
    if (!over) return;
    const { panel, scrolled, link, at } = over;
    leave();
    panel.scrollTop = scrolled;
    const pressed = link();
    if (!pressed) return;
    // What stands over it may be higher now, by what was chosen on the page.
    panel.scrollTop += topOf(link) - at;
    pressed.focus({ preventScroll: true });
  }
  return { show, back, get on() { return over !== null; } };
}

/** Leaves the pages inside the panels of `frame`: another section is open. `gone`: only those whose content is no longer there. */
export function leavePages(frame: ParentNode, gone = false) {
  for (const top of frame.querySelectorAll('.page-top')) {
    const page = open.get(top);
    if (page && (!gone || page.gone())) page.leave();
  }
}
