import { closeEditorPanels } from '../../kit/presentation/mobile-panel-owner.js';
import { leavePages } from '../../kit/presentation/inner-page';
import { sectionOf, type SectionId } from '../../layout/domain/pieces/left-bar-sections';

/** The panels that are not called after a tool that opens them. */
const CALLED: Readonly<Record<string, SectionId>> = { 'surface-shape': 'size', material: 'finish', 'make-parts': 'make' };

export interface LeftBarPanelsPorts {
  /** The editor's root: `props-open` while the settings panel is open. */
  readonly app: HTMLElement;
  /** What the panels stand in. */
  readonly frame: HTMLElement;
  /** The settings panel, which names its content in `data-context-section`. */
  readonly settings: HTMLElement;
  /** The Add sheet, which names what it adds to in `data-add-context`; nothing: the inside of the chosen piece. */
  readonly add: HTMLElement;
  readonly lifetime: { cleanup(dispose: () => void): void };
}

/**
 * The panels in the left bar as the page has them. Many places open and close one, by its class and its name alone: this
 * says which section that is, and hears of it. A panel that belongs to no section (the design check, the welcome) lies over
 * the one that is open until a person goes back from it.
 */
export function createLeftBarPanels({ app, frame, settings, add, lifetime }: LeftBarPanelsPorts) {
  const shown = () => [...frame.querySelectorAll<HTMLElement>(':scope > .pop.show'), ...(app.classList.contains('props-open') ? [settings] : [])];
  /** The tool that a panel is open for, by the name it gives itself, or what is added to; empty: the inside of the chosen piece,
   * or no name. */
  function toolIn(panel: HTMLElement): string {
    if (panel === add) return add.dataset.addContext ?? '';
    const called = panel.dataset.contextSection ?? '';
    // The room's panel holds one of several, and says which.
    return panel.dataset.roomResize === undefined ? called : panel.querySelector<HTMLElement>(`[data-studio-resize][data-wardrobe-controls="${called}"]`)?.dataset.view ?? called;
  }
  function sectionIn(panel: HTMLElement): SectionId | null {
    if (panel === add) return add.dataset.addContext === undefined ? 'fittings' : 'add';
    const tool = toolIn(panel);
    return sectionOf(tool)?.id ?? CALLED[tool] ?? null;
  }
  /** The section that is open and its content, as the pages inside it were opened on them. */
  let holds = '';
  const isGuest = (panel: HTMLElement) => panel !== settings && sectionIn(panel) === null;
  function listen(heard: () => void) {
    const Observer = app.ownerDocument.defaultView?.MutationObserver;
    if (!Observer) return;
    const panels = { attributes: true, attributeFilter: ['class', 'data-context-section', 'data-add-context'] };
    const watcher = new Observer(changes => {
      for (const { addedNodes } of changes) addedNodes.forEach(node => { watcher.observe(node, panels); });
      heard();
    });
    watcher.observe(app, { attributes: true, attributeFilter: ['class'] });
    watcher.observe(frame, { childList: true });
    for (const panel of frame.children) watcher.observe(panel, panels);
    lifetime.cleanup(() => { watcher.disconnect(); });
  }
  return {
    listen,
    /** The section that is open; null: none is. */
    section: () => shown().map(sectionIn).find(section => section !== null) ?? null,
    any: () => shown().length > 0,
    /** A panel of no section lies over the open one. */
    covered: () => shown().some(isGuest),
    /** Says what the section that is open is called, where the pages inside its panel lead back to; empty: none is open. Pages
     * of what was open before are left, and those that show what is no longer there. */
    call(name: string) {
      const now = [name, ...shown().filter(panel => !isGuest(panel)).map(toolIn)].join();
      leavePages(frame, now === holds);
      holds = now;
      if (frame.dataset.panelName !== name) frame.dataset.panelName = name;
    },
    /** Leaves the pages inside the panels: one of them is opened anew. */
    leavePages: () => { leavePages(frame); },
    /** Closes what is open; the panels of no section stay, unless `all` go. */
    close: (all = false) => { closeEditorPanels(app, shown().filter(panel => panel !== settings && (all || !isGuest(panel)))); },
  };
}
