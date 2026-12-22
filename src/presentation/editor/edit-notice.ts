/**
 * What the editor says over the room: why something was not done, and what came of an edit that cannot be seen. One rule for
 * every message, at every screen size and over any open panel (`toast` in editor-shell.js is the only way in):
 *
 *   A new message takes the place of the one before, and stays as long as it takes to read.
 *   The same message asked for again keeps the one on show: it is neither written nor read out a second time.
 *   While a pointer is pressed (a slider or a part being dragged asks on every move) the first message is said at once, and
 *   of any others only the last, once the pointer lets go.
 *
 * It is drawn in the room beside an open panel, under the top bars (`.edit-notice`, mobile.css), and never takes a press. The
 * region a screen reader listens to is there from the start and stays: one put in with its words already in it is not read.
 */
type Lines = string | readonly string[];
export interface EditNoticePorts {
  readonly app: HTMLElement;
  readonly document: Pick<Document, 'createElement'>;
  readonly window: Readonly<Pick<ReturnType<typeof import('./editor-dom.js').createEditorDom>['window'], 'addEventListener' | 'removeEventListener'>>;
  readonly lifetime: Readonly<Pick<ReturnType<typeof import('../viewport/editor-lifetime.js').createEditorLifetime>, 'listen' | 'timeout' | 'cancelTimeout'>>;
}

/** How long a message stays (ms): a moment to notice it and some 15 letters a second, between 4 and 15 seconds. */
export const readingTime = (text: string): number => Math.min(15000, Math.max(4000, 1500 + text.length * 65));

export function createEditNotice({ app, document, window, lifetime }: EditNoticePorts) {
  const region = document.createElement('div');
  region.setAttribute('role', 'status'); region.setAttribute('aria-live', 'polite'); region.setAttribute('aria-atomic', 'true');
  app.append(region);
  let shown = '', timer: ReturnType<typeof lifetime.timeout> = 0;
  /** The press under way: whether it has had its message, and the last one it asked for after that. */
  let press: { said: boolean; last: (() => void) | null } | null = null;

  /** `message`: a sentence, or several with each on its own line. `least`: how long it stays at least (ms). */
  function say(message: Lines, least = 0): void {
    const lines = typeof message === 'string' ? [message] : message, text = lines.join('\n');
    if (text !== shown) {
      if (press?.said) { press.last = () => say(message, least); return; }
      const notice = document.createElement('div');
      notice.className = 'edit-notice';
      notice.replaceChildren(...lines.map(line => Object.assign(document.createElement('div'), { textContent: line })));
      region.replaceChildren(notice);
      shown = text;
    }
    if (press) { press.said = true; press.last = null; }
    lifetime.cancelTimeout(timer);
    timer = lifetime.timeout(() => { region.replaceChildren(); shown = ''; }, Math.max(least, readingTime(text)));
  }
  const letGo = () => { const last = press?.last; press = null; last?.(); };
  // Before the control that is pressed or let go hears of it, whichever it is.
  lifetime.listen(window, 'pointerdown', () => { press = { said: false, last: null }; }, true);
  for (const type of ['pointerup', 'pointercancel']) lifetime.listen(window, type, letGo, true);
  return { say };
}
