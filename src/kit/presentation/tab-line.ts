/** A line of tabs (`.bar-tabs`) that is wider than its panel goes on to the side: with the one wheel of a mouse too, and a
 * tab that is pressed comes to its middle, where those on both sides of it can be seen. A side it goes on to is marked, and
 * fades out (section-parts.css). */
export function bindTabLine(line: HTMLElement): void {
  const wider = () => line.scrollWidth > line.clientWidth;
  const mark = () => {
    line.toggleAttribute('data-on-before', wider() && line.scrollLeft > 1);
    line.toggleAttribute('data-on-after', wider() && line.scrollLeft + line.clientWidth < line.scrollWidth - 1);
  };
  line.addEventListener('scroll', mark, { passive: true });
  const view = line.ownerDocument?.defaultView;
  // Its width changes with the panel; how far its words go changes with the tabs there are and with the language.
  if (view?.ResizeObserver && view.MutationObserver) {
    new view.ResizeObserver(mark).observe(line);
    new view.MutationObserver(mark).observe(line, { childList: true, subtree: true, characterData: true, attributeFilter: ['hidden'] });
  }
  line.addEventListener('wheel', event => {
    if (event.deltaX || !wider()) return;
    event.preventDefault();
    line.scrollBy({ left: event.deltaY, behavior: 'instant' });
  }, { passive: false });
  line.addEventListener('click', event => {
    const tab = (event.target as HTMLElement).closest('button');
    if (!tab || !wider()) return;
    const its = tab.getBoundingClientRect(), all = line.getBoundingClientRect();
    line.scrollLeft += (its.left + its.right - all.left - all.right) / 2;
  });
}
