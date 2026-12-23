/**
 * The one signal that something in the design changed, or what is chosen in it. Who shows a part of it listens; nobody who
 * changes something needs to know who shows it.
 */
export interface Changes {
  /** Something changed: everyone who listens hears it before this returns, in the order they came. Told while they are being
   * told, or in a deed done `together`, it is told once more when that is done. */
  tell(): void;
  /** Hears of every change from now on. Answers with the way to stop. */
  listen(heard: () => void): () => void;
  /** Does several things as one: whatever they tell is told once, when the last of them is done. */
  together<Answer>(deed: () => Answer): Answer;
}

/** `telling`: what goes round each telling, for who has to know when everyone has heard. */
export function createChanges(telling: (tellAll: () => void) => void = tellAll => { tellAll(); }): Changes {
  const listening = new Set<() => void>();
  let holding = false, told = false;
  function tellHeld() {
    try {
      while (told) {
        told = false;
        telling(() => { for (const heard of [...listening]) heard(); });
      }
    } finally { holding = told = false; }
  }
  function together<Answer>(deed: () => Answer): Answer {
    if (holding) return deed();
    holding = true;
    try { return deed(); } finally { tellHeld(); }
  }
  return {
    tell() { together(() => { told = true; }); },
    listen(heard) { listening.add(heard); return () => { listening.delete(heard); }; },
    together,
  };
}
