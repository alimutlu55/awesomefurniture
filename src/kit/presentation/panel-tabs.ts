/** The tabs of a settings panel (`.hp-tabs`) and their pages, in order: both stay mounted, one shows. Arrow keys, Home and
 * End move between them, and a page shows from its top. With `allBeside` the pages stand one below the other beside the
 * room (section-parts.css), and there a tab goes to its page and is on while a person is at it. `shown` hears each page as it is shown. Returns what shows a page. */
export function bindPanelTabs(tabs: readonly HTMLButtonElement[], pages: readonly HTMLElement[], { shown = () => {}, allBeside = false }: { readonly shown?: (index: number) => void; readonly allBeside?: boolean } = {}): (index: number) => void {
  const together = () => allBeside && !!pages[0]!.closest('[data-left-bar]');
  pages[0]!.parentElement?.classList.toggle('all-beside', allBeside);
  const mark = (index: number) => tabs.forEach((tab, i) => {
    tab.tabIndex = i === index ? 0 : -1;
    tab.setAttribute('aria-selected', String(i === index));
  });
  const head = tabs[0]!.closest<HTMLElement>('.hp-head');
  /** Where a page starts under the tabs, which stay in sight. */
  const below = (page: HTMLElement) => page.getBoundingClientRect().top - (head?.getBoundingClientRect().bottom ?? 0);
  let followed: HTMLElement | undefined;
  /** The tab of the page a person has scrolled to is on. */
  function follow(sheet: HTMLElement) {
    if (followed === sheet) return;
    followed = sheet;
    sheet.addEventListener('scroll', () => {
      if (!together() || !pages[0]!.checkVisibility()) return;
      const there = pages.flatMap((page, i) => tabs[i]!.hidden ? [] : [{ i, reached: below(page) <= 8 }]);
      mark((there.filter(({ reached }) => reached).at(-1) ?? there[0]!).i);
    }, { passive: true });
  }
  const show = (index: number) => {
    const all = together(), sheet = pages[index]!.closest<HTMLElement>('[data-editor-id="left"]');
    mark(index);
    pages.forEach((page, i) => { page.hidden = i !== index; });
    shown(index);
    if (!sheet) return;
    if (all) follow(sheet);
    // The first page starts under what stands over the tabs too.
    if (!all || index === tabs.findIndex(tab => !tab.hidden)) sheet.scrollTop = 0;
    else sheet.scrollTop += below(pages[index]!);
  };
  tabs.forEach((tab, index) => {
    tab.onclick = () => show(index);
    tab.onkeydown = event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      const last = tabs.length - 1, next = event.key === 'Home' ? 0 : event.key === 'End' ? last : event.key === 'ArrowLeft' ? (index || tabs.length) - 1 : index === last ? 0 : index + 1;
      show(next);
      tabs[next]!.focus({ preventScroll: true });
    };
  });
  return show;
}
