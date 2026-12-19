import type { SketchSheetPorts } from './sketch-sheet.ports';

/**
 * A size typed on a phone: the page already ends at the keyboard's edge (editor/page-viewport.ts), so the bar sits on it;
 * here the sheet gives what is left to the piece, framed whole, and goes back when the keyboard does.
 */
export interface AboveKeyboardPorts {
  readonly root: HTMLElement;
  readonly lifetime: SketchSheetPorts['lifetime'];
  narrow(): boolean;
  /** The keyboard is up: the piece shown for that; returns how to go back. */
  typing(): () => void;
}
/** Less than this off the window's height is a browser bar, not a keyboard, px. */
const KEYBOARD = 120;

export function aboveKeyboard({ root, lifetime, narrow, typing }: AboveKeyboardPorts) {
  const win = root.ownerDocument.defaultView, seen = win?.visualViewport;
  if (!win || !seen) return;
  let back: (() => void) | null = null;
  const fit = () => {
    const up = !root.hidden && narrow() && win.innerHeight - seen.height > KEYBOARD;
    root.classList.toggle('is-typing', up);
    if (up && !back) back = typing();
    else if (!up && back) { back(); back = null; }
  };
  // After the page has taken its own new size.
  lifetime.listen(seen, 'resize', () => lifetime.frame(fit));
}
