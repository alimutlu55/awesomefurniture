import type { BoardDecorSKU } from '../../catalogue/domain/materials/decor-catalog';

type Shelf = 'all' | 'recent' | 'saved';
const key = 'furnidraw.finish-library.v1';
/** Only IDs are stored. Resolve each against the current business and part before display. */
export function finishLibrary(document: Document) {
  let recent: string[] = [], saved: string[] = [];
  try {
    const data = JSON.parse(document.defaultView?.localStorage.getItem(key) ?? '{}');
    const ids = (v: unknown) => Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : [];
    saved = ids(data.saved); recent = ids(data.recent);
  } catch { /* Private storage is optional. */ }
  function persist() {
    try { document.defaultView?.localStorage.setItem(key, JSON.stringify({recent,saved})); } catch { /* Session only. */ }
  }
  return {
    items(shelf: Shelf, choices: readonly BoardDecorSKU[]) {
      if (shelf === 'all') return choices;
      const available = new Map(choices.map(s => [s.id,s]));
      return (shelf === 'recent' ? recent : saved).flatMap(id => available.get(id) ?? []);
    },
    has: (id: string) => saved.includes(id),
    toggle(id: string) {
      saved = saved.includes(id) ? saved.filter(s => s !== id) : [id,...saved];
      persist();
    },
    remember(id: string) {
      recent = [id,...recent.filter(s => s !== id)].slice(0,18);
      persist();
    },
  };
}
