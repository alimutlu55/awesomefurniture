/**
 * The one signal that something in the design changed, or what is chosen in it. Who shows a part of it listens; nobody who
 * changes something needs to know who shows it.
 */
export interface Changes {
  /** Something changed: everyone who listens hears it before this returns, in the order they came. */
  tell(): void;
  /** Hears of every change from now on. Answers with the way to stop. */
  listen(heard: () => void): () => void;
}

export function createChanges(): Changes {
  const listening = new Set<() => void>();
  return {
    tell() { for (const heard of [...listening]) heard(); },
    listen(heard) { listening.add(heard); return () => { listening.delete(heard); }; },
  };
}
