import type { Changes } from './changes';

/**
 * The signal that what is drawn is to be drawn again while a hand is still on it, or because something else is pointed at. The
 * design itself is told through `Changes`, once the hand lets go: the panels and the checks wait for that, what is drawn does not.
 */
export interface Redraws {
  /** `room`: only the room moved, no piece in it, which is quicker to draw. */
  tell(only?: 'room'): void;
  /** Hears of every redraw from now on. Answers with the way to stop. */
  listen(heard: (only?: 'room') => void): () => void;
}

export function createRedraws(): Redraws {
  const listening = new Set<(only?: 'room') => void>();
  return {
    tell(only) { for (const heard of [...listening]) heard(only); },
    listen(heard) { listening.add(heard); return () => { listening.delete(heard); }; },
  };
}

/** Whatever `Changes` tells, a selection too, and each step of an edit while a hand is still on it: for who shows a piece and has
 * to follow the hand. */
export interface Edits {
  /** Hears of all of it from now on. Answers with the way to stop. */
  listen(heard: () => void): () => void;
}

export function editsAndPreviews(changes: Pick<Changes, 'listen'>, redraws: Pick<Redraws, 'listen'>): Edits {
  return { listen(heard) {
    const deaf = [changes.listen(heard), redraws.listen(only => { if (only !== 'room') heard(); })];
    return () => { for (const stop of deaf) stop(); };
  } };
}
