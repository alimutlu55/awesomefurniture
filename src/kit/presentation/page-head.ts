import { icon } from './editor-format.js';

/**
 * The top of every page inside a panel of the left bar (section-parts.css): the way back, by the name of what one came from,
 * and under it what the page is. No page there has a heading or a cross of its own; a phone's sheet keeps those (`sheet-only`).
 */
export function createPageHead(document: Pick<Document, 'createElement'>, back: () => void) {
  const host = document.createElement('div');
  host.className = 'page-head bar-only';
  host.innerHTML = `<button type="button" class="page-back" title="Back">${icon('back')}<span></span></button><b class="page-title"></b>`;
  const button = host.querySelector<HTMLButtonElement>('.page-back')!, from = button.querySelector('span')!, title = host.querySelector('.page-title')!;
  button.onclick = back;
  return {
    host,
    /** The way back itself. */
    button,
    /** Says what the page is, and what one came from; nothing: the panel under it, or none. */
    show(called: string, cameFrom = panelName(host)) {
      if (from.textContent !== cameFrom) from.textContent = cameFrom || 'Back';
      if (title.textContent !== called) title.textContent = called;
    },
  };
}

/** A page's top that stays in sight: its head, and under it `tools`, such as its search. */
export function pageTop(document: Pick<Document, 'createElement'>, head: HTMLElement, ...tools: readonly HTMLElement[]) {
  const top = document.createElement('div');
  top.className = 'page-top bar-top bar-only';
  top.append(head, ...tools);
  return top;
}

/** What the panels stand in, which says the name of the section that is open (left-bar-panels.ts). */
export const panelsOf = (inside: Element) => inside.closest<HTMLElement>('[data-panel-name]');
const panelName = (inside: Element) => panelsOf(inside)?.dataset.panelName ?? '';

/** Goes back one step from the page a person is on, as its way back does: what Escape does beside the room. False: no page is
 * open there. */
export function goBack(app: ParentNode): boolean {
  const pages = [...app.querySelectorAll<HTMLElement>('[data-left-bar] .page-back')].filter(button => !button.closest('[hidden],.pop:not(.show)'));
  // A panel of its own lies over the one that is open under it.
  const on = pages.find(button => button.closest('.editor-panel')) ?? pages.at(-1);
  on?.click();
  return on !== undefined;
}
