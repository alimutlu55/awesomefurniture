/** The tabs of a settings panel (`.hp-tabs`) and their pages, in order: both stay mounted, one shows. Arrow keys, Home and
 * End move between them, and a page shows from its top. `shown` hears each page as it is
 * shown. Returns what shows a page. */
export function bindPanelTabs(tabs: readonly HTMLButtonElement[], pages: readonly HTMLElement[], shown: (index: number) => void = () => {}): (index: number) => void {
  const show = (index: number) => {
    tabs.forEach((tab, i) => {
      tab.tabIndex = i === index ? 0 : -1;
      tab.setAttribute('aria-selected', String(i === index));
      pages[i]!.hidden = i !== index;
    });
    shown(index);
    const sheet = pages[index]!.closest<HTMLElement>('[data-editor-id="left"]');
    if (sheet) sheet.scrollTop = 0;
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
