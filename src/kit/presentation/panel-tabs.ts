import { bindTabLine } from './tab-line';
import { besideRoom } from './panel-over-room';

export interface PanelTabs {
  /** The tab before the others that shows all their pages, one below the other: for a panel beside the room, so it is
   * `bar-only`. A phone's sheet starts with the first page. */
  readonly all?: HTMLButtonElement;
  /** Hears each page as it is shown. */
  readonly shown?: (index: number) => void;
}

/** The tabs of a settings panel (`.hp-tabs`) and their pages, in order: all stay mounted, and a tab shows its own from the
 * top. Arrow keys, Home and End move between them. */
export function bindPanelTabs(tabs: readonly HTMLButtonElement[], pages: readonly HTMLElement[], { all, shown = () => {} }: PanelTabs = {}) {
  /** The tabs a person has now. */
  const line = () => [...(all && besideRoom(all) ? [all] : []), ...tabs].filter(tab => !tab.hidden);
  function show(chosen: HTMLButtonElement) {
    for (const tab of all ? [all, ...tabs] : tabs) {
      tab.tabIndex = tab === chosen ? 0 : -1;
      tab.setAttribute('aria-selected', String(tab === chosen));
    }
    pages.forEach((page, i) => {
      page.hidden = chosen !== all && chosen !== tabs[i];
      if (!page.hidden) shown(i);
    });
    const sheet = chosen.closest('[data-editor-id="left"]');
    if (sheet) sheet.scrollTop = 0;
  }
  /** As it is when a person comes to it: all there is, where there is a tab for that, else the first page. */
  function start() {
    const [first] = line();
    if (first) show(first);
  }
  const place = tabs[0]?.parentElement;
  if (place) bindTabLine(place);
  if (all) all.onclick = start;
  for (const tab of tabs) tab.onclick = () => { show(tab); };
  place?.addEventListener('keydown', event => {
    const there = line(), at = there.indexOf(event.target as HTMLButtonElement), last = there.length - 1;
    const next = { ArrowLeft: at ? at - 1 : last, ArrowRight: at === last ? 0 : at + 1, Home: 0, End: last }[event.key];
    if (at < 0 || next === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    show(there[next]!);
    there[next]!.focus({ preventScroll: true });
  });
  return {
    start,
    /** After the tabs that are there have changed: where the one a person was on has gone, it starts again. */
    settle() { if (tabs.some(tab => tab.hidden && tab.getAttribute('aria-selected') === 'true')) start(); },
  };
}
