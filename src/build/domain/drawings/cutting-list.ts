import type { PlacedPiece } from '../../../furniture/domain/placed-piece';
import { decorCode, getDecor } from '../../../catalogue/domain/materials/decor-catalog';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { plinthSetbackOf } from '../../../furniture/domain/wardrobe/plinth-setback';
import { mm, ROWS_PER_SHEET, type Table } from '../../../basics/domain/drawings/drawing';
import type { Board, BoardStock } from '../../../furniture/domain/boards/cabinet-boards';
import { makePlacedPiece } from '../make-parts';
import { plainWorktop, runPartEdges, runParts } from './run-parts';
import { bowlsThrough, cutoutWords, TEMPLATE_DECIDES } from './worktop-holes';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
const COLUMNS = ['Mark', 'Part', 'Qty', 'Length', 'Width', 'Thick', 'Material', 'Edges', 'Note'];
const STOCK_LABEL: Record<BoardStock, string> = { carcass: 'Board', shelf: 'Board', back: 'Back panel', front: 'Front', door: 'Door', plinth: 'Board' };

interface Row { mark: string; part: string; qty: number; length: number; width: number; thick: number; material: string; edges: string; note: string }

/** What a board is cut from, with its finish where it shows ("Board 18 · White", "Back panel 6"). */
function material(studioCtx: StudioContext, b: Pick<Board, 'stock' | 'cut' | 'decorId'>, design: EditorDesign) {
  const selected = resolveMaterials(design);
  const fronts = getDecor(studioCtx, selected.frontDecorId);
  if (b.stock === 'door' && design.doors === 'glass' && fronts.category !== 'glass_mirror') return 'Glass ' + mm(b.cut.thickness);
  if (b.stock === 'back' && !selected.backingDecorId) return 'Back panel ' + mm(b.cut.thickness);
  const id = b.decorId ?? (b.stock === 'back' ? selected.backingDecorId! : b.stock === 'door' ? selected.frontDecorId
    : b.stock === 'front' && fronts.category !== 'glass_mirror' ? selected.frontDecorId : selected.carcassDecorId);
  const decor = getDecor(studioCtx, id);
  const cut = STOCK_LABEL[b.stock] + ' ' + mm(b.cut.thickness);
  // A back, drawer bottom, door or front is never labelled with a material of another thickness: it names its cut alone.
  if ((b.stock === 'back' || b.stock === 'door' || b.stock === 'front') && Math.round(decor.thicknessMm) !== Math.round(b.cut.thickness * 10)) return cut;
  return cut + ' · ' + decorCode(decor);
}

/** A piece's boards as rows, identical boards counted together. */
function rows(studioCtx: StudioContext, p: PlacedPiece, pieces: readonly PlacedPiece[], bowls: ReturnType<typeof bowlsThrough>): Row[] {
  const out: Row[] = [];
  for (const part of makePlacedPiece(studioCtx, p, pieces)?.parts ?? []) {
    const b = part.boards[0]!, open = bowls.filter(one => one.cabinet === p.id && part.boards.some(top => top.y1 > p.design.h - .1 && top.x0 < one.x && top.x1 > one.x && top.z0 < one.z && top.z1 > one.z));
    out.push({ mark: p.mark, part: part.name, qty: part.boards.length, length: b.cut.length * 10, width: b.cut.width * 10, thick: b.cut.thickness * 10,
      material: material(studioCtx, b, p.design), edges: b.edges, note: [...b.note ? [b.note] : [], ...open.map(one => one.note)].join('; ') });
  }
  return out;
}

/**
 * The cutting list: every board of every piece, as the workshop cuts it, piece by piece in mark order, then each kitchen
 * run's worktop and plinth. Length runs with the grain; sizes are exact finished sizes in millimetres. Under it, the
 * area of each material. A list longer than a sheet runs on to the next.
 */
export function cuttingList(studioCtx: StudioContext, pieces: readonly PlacedPiece[]): Table[] {
  const bowls = bowlsThrough(studioCtx, pieces), all = pieces.flatMap(p => rows(studioCtx, p, pieces, bowls));
  for (const r of runParts(studioCtx, pieces)) {
    const size = { mark: r.run, qty: 1, length: mm(r.length), width: mm(r.width), thick: mm(r.thickness) };
    if (r.kind === 'worktop') {
      all.push({ ...size, part: 'Worktop', material: r.decorId ? decorCode(getDecor(studioCtx, r.decorId)) : plainWorktop(r.thickness),
        edges: runPartEdges(r.kind), note: r.cutouts.length ? [...r.cutouts.map(cut => cutoutWords(cut)), TEMPLATE_DECIDES].join('; ') : '' });
    } else if (r.kind === 'backsplash') {
      all.push({ ...size, part: 'Backsplash', material: decorCode(getDecor(studioCtx, r.decorId!)), edges: runPartEdges(r.kind), note: '600mm high; sealed edges and worktop joint' });
    } else {
      all.push({ ...size, part: 'Plinth', material: 'Plinth ' + mm(r.thickness) + ' · ' + decorCode(getDecor(studioCtx, r.decorId!)),
        edges: runPartEdges(r.kind), note: 'set back ' + mm(plinthSetbackOf(r.design)) + ' from the fronts' });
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
    pages.push({ columns: COLUMNS, rows: body.slice(k, k + ROWS_PER_SHEET), numeric: [2, 3, 4, 5], boards: COLUMNS.indexOf('Part'), notes: last ? notes : ['Continued on the next sheet.'] });
  }
  return pages;
}
