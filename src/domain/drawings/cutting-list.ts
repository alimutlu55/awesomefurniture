import { decorCode, getDecor } from '../materials/decor-catalog';
import { resolveMaterials } from '../materials/configured-materials';
import type { EditorDesign } from '../wardrobe/editor-design';
import { kitchenSpans, unitAxes } from '../kitchen/kitchen-runs';
import { plinthSetbackOf } from '../wardrobe/plinth-setback';
import { mm, ROWS_PER_SHEET, type Table } from './drawing';
import type { Board, BoardStock } from './cabinet-boards';
import { makePlacedPiece } from '../make/make-parts';
import { savedCarcassThicknessMm, wardrobePanelThickness, type PanelStockDesign } from '../make/board-values';
import type { PlacedPiece } from './room-pieces';

/** A kitchen run's plinth board thickness. Centimetres. */
const PLINTH_BOARD = 1.6;
/** Resolved kitchen plinth board thickness (cm): 16 mm for legacy unconfigured kitchens, else the carcass stock. */
export const plinthBoardThickness = (d: PanelStockDesign) =>
  d.materials || savedCarcassThicknessMm(d) !== undefined ? wardrobePanelThickness(d) : PLINTH_BOARD;
const COLUMNS = ['Mark', 'Part', 'Qty', 'Length', 'Width', 'Thick', 'Material', 'Edges', 'Note'];
const STOCK_LABEL: Record<BoardStock, string> = { carcass: 'Board', shelf: 'Board', back: 'Back panel', front: 'Front', door: 'Door', plinth: 'Board' };

interface Row { mark: string; part: string; qty: number; length: number; width: number; thick: number; material: string; edges: string; note: string }

/** What a board is cut from, with its finish where it shows ("Board 18 · White", "Back panel 6"). */
function material(b: Pick<Board, 'stock' | 'cut' | 'decorId'>, design: EditorDesign) {
  const selected = resolveMaterials(design);
  const fronts = getDecor(selected.frontDecorId);
  if (b.stock === 'door' && design.doors === 'glass' && fronts.category !== 'glass_mirror') return 'Glass ' + mm(b.cut.thickness);
  if (b.stock === 'back' && !selected.backingDecorId) return 'Back panel ' + mm(b.cut.thickness);
  const id = b.decorId ?? (b.stock === 'back' ? selected.backingDecorId! : b.stock === 'door' ? selected.frontDecorId
    : b.stock === 'front' && fronts.category !== 'glass_mirror' ? selected.frontDecorId : selected.carcassDecorId);
  const decor = getDecor(id);
  const cut = STOCK_LABEL[b.stock] + ' ' + mm(b.cut.thickness);
  // A back, drawer bottom, door or front is never labelled with a material of another thickness: it names its cut alone.
  if ((b.stock === 'back' || b.stock === 'door' || b.stock === 'front') && Math.round(decor.thicknessMm) !== Math.round(b.cut.thickness * 10)) return cut;
  return cut + ' · ' + decorCode(decor);
}

/** A piece's boards as rows, identical boards counted together. */
function rows(p: PlacedPiece, pieces: readonly PlacedPiece[]): Row[] {
  const out: Row[] = [];
  for (const part of makePlacedPiece(p, pieces)?.parts ?? []) {
    const b = part.boards[0]!;
    out.push({ mark: p.mark, part: part.name, qty: part.boards.length, length: b.cut.length * 10, width: b.cut.width * 10, thick: b.cut.thickness * 10,
      material: material(b, p.design), edges: b.edges, note: b.note ?? '' });
  }
  return out;
}

/**
 * The cutting list: every board of every piece, as the workshop cuts it, piece by piece in mark order, then each kitchen
 * run's worktop and plinth. Length runs with the grain; sizes are exact finished sizes in millimetres. Under it, the
 * area of each material. A list longer than a sheet runs on to the next.
 */
export function cuttingList(pieces: readonly PlacedPiece[]): Table[] {
  const all = pieces.flatMap(p => rows(p, pieces)), markOf = new Map(pieces.map(p => [p.id, p.mark]));
  const poses = pieces.map(p => ({ id: p.id, x: p.x, y: p.y, z: p.z, angle: p.angle, state: p.design }));
  for (const s of kitchenSpans(poses)) {
    const marks = s.units.map(id => markOf.get(id as number)!).filter(Boolean), run = marks.length > 1 ? marks[0] + '–' + marks[marks.length - 1] : marks[0] ?? '';
    const design = pieces.find(p => p.id === s.units[0])!.design, materials = resolveMaterials(design);
    const fin = decorCode(getDecor(materials.carcassDecorId));
    if (s.kind === 'worktop') {
      // Sinks and hobs standing on this worktop: on its top, within its length and depth.
      const { u, v } = unitAxes(s.angle), on = (p: PlacedPiece) => Math.abs(p.y - (s.y + s.height)) < 1
        && Math.abs((p.x - s.x) * u.x + (p.z - s.z) * u.z) < s.length / 2 && Math.abs((p.x - s.x) * v.x + (p.z - s.z) * v.z) < s.depth / 2;
      const holes = pieces.filter(p => (p.fixture === 'sink' || p.fixture === 'hob') && on(p));
      all.push({ mark: run, part: 'Worktop', qty: 1, length: mm(s.length), width: mm(s.depth), thick: mm(s.height), material: materials.worktopDecorId ? decorCode(getDecor(materials.worktopDecorId)) : 'Worktop ' + mm(s.height),
        edges: 'L1', note: holes.length ? 'cut-outs for ' + holes.map(h => h.mark).join(', ') + ': UNCONFIRMED - obtain manufacturer templates' : '' });
    } else if (s.kind === 'backsplash') {
      all.push({ mark: run, part: 'Backsplash', qty: 1, length: mm(s.length), width: mm(s.height), thick: mm(s.depth),
        material: decorCode(getDecor(materials.backsplashDecorId!)), edges: 'L2 W2', note: '600mm high; sealed edges and worktop joint' });
    } else {
      const pt = plinthBoardThickness(design);
      all.push({ mark: run, part: 'Plinth', qty: 1, length: mm(s.length), width: mm(s.height), thick: mm(pt), material: 'Plinth ' + mm(pt) + ' · ' + fin,
        edges: '—', note: 'set back ' + mm(plinthSetbackOf(design)) + ' from the fronts' });
    }
  }
  // Area of each material, for ordering boards.
  const area = new Map<string, number>();
  for (const r of all) area.set(r.material, (area.get(r.material) ?? 0) + r.qty * r.length * r.width / 1e6);
  const notes = [
    'Length runs with the grain. Finished sizes in mm: deduct edge banding before cutting. Edges: L = long edge, W = short edge (L1 = one long edge).',
    'Areas: ' + [...area].map(([m, a]) => m + ' ' + a.toFixed(2) + ' m²').join(' · '),
  ];
  const body = all.map(r => [r.mark, r.part, String(r.qty), String(Number(r.length.toPrecision(12))), String(Number(r.width.toPrecision(12))), String(Number(r.thick.toPrecision(12))), r.material, r.edges, r.note]);
  const pages: Table[] = [];
  for (let k = 0; k < Math.max(1, body.length); k += ROWS_PER_SHEET) {
    const last = k + ROWS_PER_SHEET >= body.length;
    pages.push({ columns: COLUMNS, rows: body.slice(k, k + ROWS_PER_SHEET), numeric: [2, 3, 4, 5], notes: last ? notes : ['Continued on the next sheet.'] });
  }
  return pages;
}
