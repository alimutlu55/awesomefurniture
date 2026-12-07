/** A former key remains reserved even after all known profiles have been migrated. */
export function checkFormerKeys(
  scope: string, entries: readonly { readonly key: string; readonly formerKeys?: readonly string[] }[],
): void {
  const claimed = new Map(entries.map(({ key }) => [key, key] as const));
  for (const { key, formerKeys } of entries) {
    for (const former of formerKeys ?? []) {
      const owner = claimed.get(former);
      if (owner !== undefined) throw new Error(`${scope}: former key "${former}" for "${key}" is already reserved by "${owner}"`);
      claimed.set(former, key);
    }
  }
}
