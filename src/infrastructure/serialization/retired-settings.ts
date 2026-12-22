/**
 * Settings an older design may be saved with that nothing builds any more: each is taken out as the design is read, before it
 * is checked, so it opens with everything else as it was saved. Running it again changes nothing.
 */
type Raw = Record<string, unknown>;
const object = (v: unknown): v is Raw => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Saved with the whole design: how tall the person it is for is. */
const DESIGN = ['personHeight'] as const;
/** Saved with a piece: who uses it. */
const PIECE = ['usedBy'] as const;
/** Saved with how a piece is built (`construction`): a thicker tape on the edges people touch, which only the quality levels set. */
const CONSTRUCTION = ['edgeTapeMm'] as const;

const without = (from: Raw, keys: readonly string[]): Raw => keys.some(k => k in from) ? Object.fromEntries(Object.entries(from).filter(([k]) => !keys.includes(k))) : from;

function piece(w: unknown): unknown {
  if (!object(w)) return w;
  const kept = without(w, PIECE);
  return object(kept.construction) ? { ...kept, construction: without(kept.construction, CONSTRUCTION) } : kept;
}

/** The document without the settings that are gone. */
export function withoutRetiredSettings(document: unknown): unknown {
  if (!object(document) || !Array.isArray(document.wardrobes)) return document;
  const kept = without(document, DESIGN), saved = JSON.stringify(document.wardrobes);
  return [...PIECE, ...CONSTRUCTION].some(k => saved.includes(`"${k}"`)) ? { ...kept, wardrobes: document.wardrobes.map(piece) } : kept;
}
