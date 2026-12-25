/** A line of tabs (`.bar-tabs`) that is wider than its panel goes on to the side: with the one wheel of a mouse too, and a
 * tab that is pressed comes to its middle, where those on both sides of it can be seen. */
export function bindTabLine(line: HTMLElement): void {
  const wider = () => line.scrollWidth > line.clientWidth;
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
