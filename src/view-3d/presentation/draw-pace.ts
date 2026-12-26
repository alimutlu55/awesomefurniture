import type { createEditorLifetime } from '../../kit/presentation/viewport/editor-lifetime.js';
import type { PicturesUnderway } from './pictures-underway';

/** Seconds the view is drawn on after the last cause: what a cause set going has shown itself by then. */
const LINGER = 2;
/** The last of those seconds, in which what sways by itself comes to rest: the view stops as it will stand. */
const CALM = 1;
/** Milliseconds between two looks at a view that rests: a change that no cause told of is never unseen for longer. */
const LOOK = 1000;
/** The longest a frame counts for, in seconds: on a slow page what moves goes on and does not leap. */
const LONGEST = .05;
/** What a person does in the page, and the page left or coming back. The view does not ask whether it was meant for it. */
const DEEDS = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'pointerout', 'touchmove', 'touchend', 'wheel', 'keydown', 'keyup', 'input', 'click', 'drop', 'paste',
  'focusin', 'focus', 'blur', 'resize', 'popstate', 'pageshow', 'visibilitychange'];

interface DrawPacePorts {
  readonly lifetime: Pick<ReturnType<typeof createEditorLifetime>, 'frame' | 'timeout' | 'listen' | 'cleanup'>;
  readonly clock?: Pick<Performance, 'now'>;
  /** Where every deed in the page passes, and the canvas the view is drawn on. */
  readonly window: EventTarget;
  readonly canvas: EventTarget;
  /** Whoever tells of changes to what the view shows, or draws something else on its canvas. */
  readonly signals: readonly { listen(heard: () => void): () => void }[];
  /** What the graphics card still works on. */
  readonly underway: Pick<PicturesUnderway, 'enough'>;
  /** Draws the view as it is at `now` (ms), `dt` seconds after the last time. `calm`: it rests soon. Answers whether anything
   * in it moved, or still will. */
  draw(now: number, dt: number, calm: boolean): boolean;
}

/**
 * When the view is drawn: at every frame while something moves and for a while after every cause, then once a second.
 *
 * A cause is not a feature's to name. Every edit passes the signals and every deed of a person the window, so a new feature
 * is drawn without knowing of this; what goes on by itself says so in the answer of `draw`. Where in doubt, the view is drawn:
 * a frame too many costs a little, a change that does not show is a fault.
 *
 * A graphics card slower than the page gets a picture when it is ready for one. Given one at every frame it would fall behind
 * without end, also under a page that covers the view, and what a person does next would show only after all of them.
 *
 * Made before anyone else listens to the window: a tool that keeps a key to itself keeps it from those who came after it.
 */
export function createDrawPace({ lifetime, clock = performance, window, canvas, signals, underway, draw }: DrawPacePorts) {
  let left = 0, last: number | null = null, asked = false, resting = false, drawing = false;
  function ask() {
    if (asked) return;
    asked = true;
    lifetime.frame(frame);
  }
  /** Drawing goes on after a time in which nothing was drawn: what moves begins now, and does not leap over that time. */
  function resume() {
    if (!asked && last !== null) last = clock.now();
    ask();
  }
  function rest() {
    if (resting) return;
    resting = true;
    lifetime.timeout(() => { resting = false; resume(); }, LOOK);
  }
  function wake() { left = LINGER; resume(); }
  function frame() {
    asked = false;
    if (underway.enough()) { ask(); return; }
    const now = clock.now(), dt = Math.min(LONGEST, (now - (last ?? now)) / 1000);
    last = now;
    left -= dt;
    // Before the drawing: one that fails is tried again.
    if (left > 0) ask(); else rest();
    drawing = true;
    try { if (draw(now, dt, left <= CALM)) wake(); } finally { drawing = false; }
  }
  /** What is told while the view is drawn is in that picture, or shows in what `draw` answers. */
  const heard = () => { if (!drawing) wake(); };
  for (const signal of signals) lifetime.cleanup(signal.listen(heard));
  for (const deed of DEEDS) lifetime.listen(window, deed, heard, { capture: true, passive: true });
  lifetime.listen(canvas, 'webglcontextrestored', heard);
  wake();
}
