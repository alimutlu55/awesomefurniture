import type { RetiredCupboard } from '../../../furniture/domain/kitchen/retired-cupboards';
import type { ShelfEntry } from '../../../design/domain/wardrobe/editor-design';

/**
 * Reads designs saved with a cupboard, a kitchen fitting no longer made: production's "Cupboard door" (its own door and
 * shelves, the unit saved without doors) and develop's Shelves. Each is taken out and its room left empty; what stood
 * above it keeps its height (`y`), and a piece's own heights for it go too. Runs on the document as read, before it is
 * checked, so a design saved with one opens. What each cupboard stood for (its room, the hinge side of its door, its
 * shelves) is kept by piece (`cupboards`), so the piece is given its doors and shelf boards once it is read
 * (furniture/domain/kitchen/retired-cupboards.ts, through project-migrations.ts). Running it again changes nothing.
 */
type Raw = Record<string, unknown>;
const object = (v: unknown): v is Raw => v !== null && typeof v === 'object' && !Array.isArray(v);
/** The key cupboards were saved under. */
const SHELVES = 'cupboard';
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : undefined;
const hingeOf = (v: unknown) => v === 'left' || v === 'right' ? v : undefined;
const shelf = (s: unknown): s is ShelfEntry => num(s) !== undefined
  || (object(s) && num(s.at) !== undefined && (s.held === 'pins' || s.held === 'fixed'));
/** A height in the editor's own precision, a hundredth of a centimetre: an item's `y` is saved so, and so are the
 * bottoms this file writes (the cupboard's, and that of what stood above it). Shelf heights are kept finer
 * (retired-cupboards.ts). */
const round = (cm: number) => Math.round(cm * 100) / 100;

/** A document read: as it is checked, and the cupboards taken out of each of its pieces, by the piece's place. */
export interface ReadDocument { readonly document: unknown; readonly cupboards: readonly (readonly RetiredCupboard[])[] }

function section(sec: unknown, bay: number, out: RetiredCupboard[]): unknown {
  if (!object(sec) || !Array.isArray(sec.items)) return sec;
  let at = 0, gap = false;
  const items = sec.items.flatMap((it: unknown) => {
    if (!object(it)) return [it];
    const editor = object(it.editorItem) ? it.editorItem : undefined, h = num(editor?.h) ?? num(it.height) ?? 0, y = num(editor?.y);
    at = (y ?? at) + h;
    if (it.kind === SHELVES) {
      gap = true;
      const x = num(editor?.x), w = num(editor?.w), hinge = hingeOf(editor?.hinge);
      const shelves = Array.isArray(editor?.shelves) ? editor.shelves.filter(shelf) : undefined;
      out.push({ bay, y: round(at - h), h, ...(x !== undefined ? { x } : {}), ...(w !== undefined ? { w } : {}),
        ...(hinge ? { hinge } : {}), ...(shelves ? { shelves } : {}) });
      return [];
    }
    return [gap && editor && y === undefined ? { ...it, editorItem: { ...editor, y: round(at - h) } } : it];
  });
  return { ...sec, items };
}

function piece(w: unknown, out: RetiredCupboard[]): unknown {
  if (!object(w)) return w;
  const heights = object(w.construction) && object(w.construction.fittingHeightsMm) ? w.construction.fittingHeightsMm : undefined;
  const construction = heights && SHELVES in heights
    ? { ...(w.construction as Raw), fittingHeightsMm: Object.fromEntries(Object.entries(heights).filter(([k]) => k !== SHELVES)) } : w.construction;
  return { ...w, ...(construction !== undefined ? { construction } : {}), ...(Array.isArray(w.sections) ? { sections: w.sections.map((s, bay) => section(s, bay, out)) } : {}) };
}

/** The document with its cupboards taken out, and what each stood for. */
export function readCupboards(document: unknown): ReadDocument {
  if (!object(document) || !Array.isArray(document.wardrobes)) return { document, cupboards: [] };
  if (!JSON.stringify(document.wardrobes).includes('"' + SHELVES + '"')) return { document, cupboards: [] };
  const cupboards = document.wardrobes.map(() => [] as RetiredCupboard[]);
  return { document: { ...document, wardrobes: document.wardrobes.map((w, n) => piece(w, cupboards[n]!)) }, cupboards };
}
