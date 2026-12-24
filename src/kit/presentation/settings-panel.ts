/** The settings panel, for who shows something in it: which section is open, and when that changes. */
export interface SettingsPanel {
  /** Whether the panel is open on this section. */
  shows(section: string): boolean;
  /** Hears, once the deed that did it is done, that the panel opened, closed or went to another section; also that it was
   * opened again on the section it was on. */
  listen(heard: () => void): void;
}

export interface SettingsPanelPorts {
  /** The editor's root, which carries `props-open` while the settings panel is open. */
  readonly app: HTMLElement;
  /** The settings panel, which names its section in `data-context-section`. */
  readonly panel: HTMLElement;
  readonly lifetime: { cleanup(dispose: () => void): void };
}

/** Many places open and close the panel, each by the class and the section alone; this hears of it from the page. */
export function createSettingsPanel({ app, panel, lifetime }: SettingsPanelPorts): SettingsPanel {
  const OPEN = 'props-open', section = () => app.classList.contains(OPEN) ? panel.dataset.contextSection : undefined;
  const listening = new Set<() => void>(), Observer = app.ownerDocument.defaultView?.MutationObserver;
  let was = section();
  const watcher = Observer ? new Observer(records => {
    const now = section(), closedBefore = records.some(({ target, oldValue }) => target === app && !oldValue?.split(' ').includes(OPEN));
    if (now === was && !(now && closedBefore)) return;
    was = now;
    for (const heard of [...listening]) heard();
  }) : null;
  watcher?.observe(app, { attributes: true, attributeOldValue: true, attributeFilter: ['class'] });
  watcher?.observe(panel, { attributes: true, attributeFilter: ['data-context-section'] });
  lifetime.cleanup(() => { watcher?.disconnect(); listening.clear(); });
  return { shows: name => section() === name, listen(heard) { listening.add(heard); } };
}
