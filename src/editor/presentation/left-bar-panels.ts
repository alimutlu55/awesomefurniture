import { closeEditorPanels } from '../../kit/presentation/mobile-panel-owner.js';
import { sectionOf, type SectionId } from '../../layout/domain/pieces/left-bar-sections';

/** What the Add sheet adds to when it is furniture; whatever else it names is a part of the room. */
const FURNITURE = ['furniture', 'wardrobe', 'kitchen'];
/** The panels that are not called after a tool that opens them. */
const CALLED: Readonly<Record<string, SectionId>> = { 'surface-shape': 'size', material: 'finish' };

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
 * the one that is open until it is closed.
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
    if (panel === add) return add.dataset.addContext === undefined ? 'fittings' : FURNITURE.includes(add.dataset.addContext) ? 'add' : 'room';
    const tool = toolIn(panel);
    return sectionOf(tool)?.id ?? CALLED[tool] ?? null;
  }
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
    /** The tool whose panel shows there. */
    tool: () => shown().filter(panel => sectionIn(panel) !== null).map(toolIn)[0] ?? '',
    /** Whether a panel of no section lies over it. */
    guest: () => shown().some(isGuest),
    any: () => shown().length > 0,
    /** Closes what is open; the panels of no section stay, unless `all` go. */
    close: (all = false) => { closeEditorPanels(app, shown().filter(panel => panel !== settings && (all || !isGuest(panel)))); },
  };
}
