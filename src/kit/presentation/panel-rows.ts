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
