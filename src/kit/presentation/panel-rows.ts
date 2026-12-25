/** The scrolling element a panel's rows sit in: the phone sheet or the desktop panel, whichever scrolls. */
function scrollerOf(element: HTMLElement): HTMLElement | null {
  let node: HTMLElement | null = element;
  while (node && !(node.scrollHeight > node.clientHeight && /auto|scroll/.test(getComputedStyle(node).overflowY))) node = node.parentElement;
  return node;
}

/** Opening or closing a row of samples rebuilds the rows: the row's title stays where it was on screen, rather than
 * relying on the browser to keep the scroll (Safari has no scroll anchoring, and the panel jumped back to its top). */
export function keepRowInPlace(body: HTMLElement, key: string, change: () => void) {
  const at = () => body.querySelector<HTMLElement>(`[data-row="${key}"]`)?.getBoundingClientRect().top;
  const scroller = scrollerOf(body), before = at();
  change();
  // Measured after the change: a browser that anchors the scroll itself has already moved it, so correct what is left.
  const after = at();
  if (scroller && before !== undefined && after !== undefined) scroller.scrollTop += after - before;
}

/** A closed row of samples shows two lines of three in a sheet, and one beside the room, where more rows are in sight
 * (`.one-line`, section-parts.css). */
export const ROW_PREVIEW = 6;
const LINE = 3;
/** The classes of a row's samples. */
export const samplesClass = (open: boolean) => `mp-cards bar-cards three${open ? ' open' : ' one-line'}`;
/** At the end of a row's heading: beside the room it opens the page of all its `count` samples (list-page.ts); in a sheet, where
 * it says `sheet`, it opens the row out and closes it. Nothing for a row that is seen whole. */
export const rowLink = (count: number, attributes: string, sheet: string) => count <= LINE ? ''
  : `<button type="button" class="mp-more bar-link${count > ROW_PREVIEW ? '' : ' bar-only'}" ${attributes}><span class="sheet-only">${sheet}</span><span class="bar-only">See all</span></button>`;
/** The heading of a row of samples. A sheet says how many there are; `attributes` are the link's, for a row that opens. */
export function rowHead(document: Pick<Document, 'createElement'>, title: string, count: number, open = false, attributes = '') {
  const head = document.createElement('h4');
  head.className = 'bar-head';
  head.textContent = title;
  head.insertAdjacentHTML('beforeend', (attributes && rowLink(count, attributes, open ? 'Less' : `${count} ›`))
    + (attributes && count > ROW_PREVIEW ? '' : `<span class="sheet-only">${count}</span>`));
  return head;
}
