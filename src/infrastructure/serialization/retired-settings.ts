/**
 * Settings an older design may be saved with that nothing builds any more: each is taken out as the design is read, before it
 * is checked, so it opens with everything else as it was saved. Running it again changes nothing.
 */
type Raw = Record<string, unknown>;
const object = (v: unknown): v is Raw => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Saved with how a piece is built (`construction`): a thicker tape on the edges people touch, which only the quality levels set. */
const CONSTRUCTION = ['edgeTapeMm'] as const;

const without = (from: Raw, keys: readonly string[]): Raw => keys.some(k => k in from) ? Object.fromEntries(Object.entries(from).filter(([k]) => !keys.includes(k))) : from;

function piece(w: unknown): unknown {
  if (!object(w)) return w;
  return { ...w, ...(object(w.construction) ? { construction: without(w.construction, CONSTRUCTION) } : {}) };
}

/** The document without the settings that are gone. */
export function withoutRetiredSettings(document: unknown): unknown {
  if (!object(document) || !Array.isArray(document.wardrobes)) return document;
  const saved = JSON.stringify(document.wardrobes);
  return CONSTRUCTION.some(k => saved.includes(`"${k}"`)) ? { ...document, wardrobes: document.wardrobes.map(piece) } : document;
}
