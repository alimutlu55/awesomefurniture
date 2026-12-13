/**
 * Reads designs saved with Shelves, a kitchen fitting no longer made: each is taken out and its room left empty. What stood
 * above it keeps its height (`y`), so the piece opens as it looked but for the Shelves; a piece's own heights for it go too.
 * Runs on the document as read, before it is checked, so a design saved with Shelves opens. Running it again changes nothing.
 */
type Raw = Record<string, unknown>;
const object = (v: unknown): v is Raw => v !== null && typeof v === 'object' && !Array.isArray(v);
/** The key Shelves were saved under. */
const SHELVES = 'cupboard';
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : undefined;

function section(sec: unknown): unknown {
  if (!object(sec) || !Array.isArray(sec.items)) return sec;
  let at = 0, gap = false;
  const items = sec.items.flatMap((it: unknown) => {
    if (!object(it)) return [it];
    const editor = object(it.editorItem) ? it.editorItem : undefined, h = num(editor?.h) ?? num(it.height) ?? 0, y = num(editor?.y);
    at = (y ?? at) + h;
    if (it.kind === SHELVES) { gap = true; return []; }
    return [gap && editor && y === undefined ? { ...it, editorItem: { ...editor, y: Math.round((at - h) * 100) / 100 } } : it];
  });
  return { ...sec, items };
}

function piece(w: unknown): unknown {
  if (!object(w)) return w;
  const heights = object(w.construction) && object(w.construction.fittingHeightsMm) ? w.construction.fittingHeightsMm : undefined;
  const construction = heights && SHELVES in heights
    ? { ...(w.construction as Raw), fittingHeightsMm: Object.fromEntries(Object.entries(heights).filter(([k]) => k !== SHELVES)) } : w.construction;
  return { ...w, ...(construction !== undefined ? { construction } : {}), ...(Array.isArray(w.sections) ? { sections: w.sections.map(section) } : {}) };
}

export function withoutShelves(document: unknown): unknown {
  if (!object(document) || !Array.isArray(document.wardrobes)) return document;
  if (!JSON.stringify(document.wardrobes).includes('"' + SHELVES + '"')) return document;
  return { ...document, wardrobes: document.wardrobes.map(piece) };
}
