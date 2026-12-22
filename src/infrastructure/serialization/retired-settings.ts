/**
 * Settings an older design may be saved with that nothing builds any more: each is taken out as the design is read, before it
 * is checked, so it opens with everything else as it was saved. Running it again changes nothing.
 */
type Raw = Record<string, unknown>;
const object = (v: unknown): v is Raw => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Saved with the whole design: how tall the person it is for is. */
const DESIGN = ['personHeight'] as const;
/** Saved with a piece: who uses it, what stands on its top, and the skirting board its sides were cut round. */
const PIECE = ['usedBy', 'onTop', 'skirtingCut'] as const;
/** Saved with how a piece is built (`construction`): a thicker tape on the edges people touch, which only the quality levels set. */
const CONSTRUCTION = ['edgeTapeMm'] as const;
/** Saved with a fitting (`editorItem`): the insert that stood in a drawer. */
const FITTING = ['insert'] as const;
const NAMED = new RegExp(`"(${[...PIECE, ...CONSTRUCTION, ...FITTING].join('|')})":`);

const without = (from: unknown, keys: readonly string[]): unknown =>
  object(from) && keys.some(k => k in from) ? Object.fromEntries(Object.entries(from).filter(([k]) => !keys.includes(k))) : from;

function piece(w: unknown): unknown {
  if (!object(w)) return w;
  const sections = Array.isArray(w.sections) ? w.sections.map(s => !object(s) || !Array.isArray(s.items) ? s
    : { ...s, items: s.items.map(it => object(it) && object(it.editorItem) ? { ...it, editorItem: without(it.editorItem, FITTING) } : it) }) : w.sections;
  return { ...without(w, PIECE) as Raw, ...(sections !== undefined ? { sections } : {}), ...(w.construction !== undefined ? { construction: without(w.construction, CONSTRUCTION) } : {}) };
}

/** The document without the settings that are gone. */
export function withoutRetiredSettings(document: unknown): unknown {
  if (!object(document) || !Array.isArray(document.wardrobes)) return document;
  const kept = without(document, DESIGN) as Raw;
  return NAMED.test(JSON.stringify(document.wardrobes)) ? { ...kept, wardrobes: document.wardrobes.map(piece) } : kept;
}
