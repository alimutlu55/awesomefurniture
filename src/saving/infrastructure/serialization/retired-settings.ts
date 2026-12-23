/**
 * Settings an older design may be saved with that nothing builds any more: each is taken out as the design is read, before it
 * is checked, so it opens with everything else as it was saved. Running it again changes nothing.
 */
type Raw = Record<string, unknown>;
const object = (v: unknown): v is Raw => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Saved with the whole design: how tall the person it is for is. */
const DESIGN = ['personHeight'] as const;
/** Saved with a piece: who uses it, what stands on its top, the skirting board its sides were cut round, and how much wider its
 * strips were cut on a wall measured at three heights. */
const PIECE = ['usedBy', 'onTop', 'skirtingCut', 'stripsWider'] as const;
/** Saved with a wall of the room: its widths at three heights. */
const WALL = ['widths'] as const;
/** Saved with how a piece is built (`construction`): a thicker tape on the edges people touch, which only the quality levels set. */
const CONSTRUCTION = ['edgeTapeMm'] as const;
/** Saved among the products a piece is built with (`construction.hardware`): the grommet in its cable holes. */
const HARDWARE = ['cableGrommet'] as const;
/** Saved with a section: the boards of it with a cable hole. */
const SECTION = ['cableHoles'] as const;
/** Saved with a fitting (`editorItem`): the insert that stood in a drawer. */
const FITTING = ['insert'] as const;
const NAMED = new RegExp(`"(${[...PIECE, ...CONSTRUCTION, ...HARDWARE, ...SECTION, ...FITTING].join('|')})":`);

const without = (from: unknown, keys: readonly string[]): unknown =>
  object(from) && keys.some(k => k in from) ? Object.fromEntries(Object.entries(from).filter(([k]) => !keys.includes(k))) : from;

function construction(from: unknown): unknown {
  const kept = without(from, CONSTRUCTION);
  if (!object(kept) || !object(kept.hardware) || !HARDWARE.some(k => k in (kept.hardware as Raw))) return kept;
  const hardware = without(kept.hardware, HARDWARE) as Raw;
  return Object.keys(hardware).length ? { ...kept, hardware } : without(kept, ['hardware']);
}

function piece(w: unknown): unknown {
  if (!object(w)) return w;
  const sections = Array.isArray(w.sections) ? w.sections.map(s => !object(s) || !Array.isArray(s.items) ? s
    : { ...without(s, SECTION) as Raw, items: s.items.map(it => object(it) && object(it.editorItem) ? { ...it, editorItem: without(it.editorItem, FITTING) } : it) }) : w.sections;
  return { ...without(w, PIECE) as Raw, ...(sections !== undefined ? { sections } : {}), ...(w.construction !== undefined ? { construction: construction(w.construction) } : {}) };
}

function room(studio: unknown): unknown {
  if (!object(studio) || !Array.isArray(studio.walls) || !studio.walls.some(w => object(w) && WALL.some(k => k in w))) return studio;
  return { ...studio, walls: studio.walls.map(w => without(w, WALL)) };
}

/** The document without the settings that are gone. */
export function withoutRetiredSettings(document: unknown): unknown {
  if (!object(document) || !Array.isArray(document.wardrobes)) return document;
  const plain = without(document, DESIGN) as Raw, studio = room(plain.studio), kept = studio === plain.studio ? plain : { ...plain, studio };
  return NAMED.test(JSON.stringify(document.wardrobes)) ? { ...kept, wardrobes: document.wardrobes.map(piece) } : kept;
}
