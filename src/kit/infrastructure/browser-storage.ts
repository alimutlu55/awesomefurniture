/** What this browser keeps for the page, or null where it keeps nothing: with cookies blocked the very name of a storage
 * throws, and a browser inside another app may have none. */
export function browserStorage(kind: 'localStorage' | 'sessionStorage'): Storage | null {
  try { return globalThis[kind] ?? null; } catch { return null; }
}
