import { hasGrain, PLATFORM_SHEET, stockSheetOf, type StockSheetSize } from '../make/stock-sheet';
import type { BuildModel } from '../engine/build-model';
import { programFileName, type PartProgram } from './part-program';
import type { FactoryJobTree, FactoryPart } from './product-tree';

/**
 * Job-level panel nesting optimizer, remnant tracker, CutRite/Ardis saw CSV, and shop-floor barcode labels.
 *
 * Unlike piece-by-piece cutting, a real factory batches ALL cabinets in an order onto shared stock sheets
 * grouped by `(decorId, thicknessMm, stockSheet)` using real per-edge banding cut sizes.
 */

export interface JobPlacedPart {
  readonly partCode: string;
  readonly unitMark: string;
  readonly name: string;
  readonly xMm: number;
  readonly yMm: number;
  readonly lengthMm: number;
  readonly widthMm: number;
  readonly turned: boolean;
}

export interface ReusableOffcut {
  readonly sheetIndex: number;
  readonly decorId: string;
  readonly thicknessMm: number;
  readonly lengthMm: number;
  readonly widthMm: number;
  readonly areaM2: number;
}

export interface JobSheet {
  readonly index: number;
  readonly decorId: string;
  readonly thicknessMm: number;
  readonly stock: StockSheetSize;
  readonly parts: readonly JobPlacedPart[];
  readonly used: number;
}

export interface EdgeBandOrderLine {
  readonly decorId: string;
  readonly thicknessMm: number;
  readonly metres: number;
}

export interface PartLabel {
  readonly barcode: string;
  readonly partCode: string;
  readonly instance: number;
  readonly ofQty: number;
  readonly unitMark: string;
  readonly assemblyCode: string;
  readonly name: string;
  readonly decorId: string;
  readonly finishedMm: { readonly length: number; readonly width: number; readonly thickness: number };
  readonly cutMm: { readonly length: number; readonly width: number; readonly thickness: number };
  readonly edgeMap: string;
  readonly edgeCode: string;
  readonly grain: 'length' | 'none';
  readonly route: string;
  readonly cncFile: string;
}

export interface JobNesting {
  readonly sheets: readonly JobSheet[];
  readonly oversize: readonly string[];
  readonly offcuts: readonly ReusableOffcut[];
  readonly banding: readonly EdgeBandOrderLine[];
  readonly sawCutMetres: number;
  readonly yield: number;
}

const MIN_OFFCUT_MM = 300;
const BAND_TRIM_MM = 40;

interface Strip { y: number; h: number; x: number }
interface OpenSheet { decorId: string; thicknessMm: number; stock: StockSheetSize; strips: Strip[]; parts: JobPlacedPart[]; y: number }

/** Batch-optimize ALL cuttable flat parts of a job across shared stock sheets. */
export function optimizeJobNesting(model: BuildModel, tree: FactoryJobTree): JobNesting {
  const sheetForUnit = new Map<string, StockSheetSize>();
  for (const built of model.pieces) sheetForUnit.set(built.piece.mark, stockSheetOf(built.piece.design));
  const defaultSheet = model.pieces[0] ? stockSheetOf(model.pieces[0].piece.design) : PLATFORM_SHEET;

  type GroupItem = { partCode: string; unitMark: string; name: string; l: number; w: number; grain: boolean };
  const groups = new Map<string, { decorId: string; thicknessMm: number; stock: StockSheetSize; items: GroupItem[] }>();

  // Worktop slabs are bought to linear length; board parts (units + run plinths/backsplashes) nest on sheets.
  const sheetParts = tree.allParts.filter(p => !(p.assemblyKind === 'run' && p.name === 'Worktop slab'));

  for (const p of sheetParts) {
    const stock = sheetForUnit.get(p.unitMark) ?? defaultSheet;
    const key = `${p.decorId}|${p.cutMm.thickness}|${stock.length}x${stock.width}x${stock.kerf}x${stock.trim}`;
    const g = groups.get(key) ?? { decorId: p.decorId, thicknessMm: p.cutMm.thickness, stock, items: [] };
    const grain = hasGrain(p.decorId);
    for (let k = 0; k < p.qty; k++) {
      g.items.push({ partCode: p.code, unitMark: p.unitMark, name: p.name, l: p.cutMm.length, w: p.cutMm.width, grain });
    }
    groups.set(key, g);
  }

  const openSheets: OpenSheet[] = [];
  const oversize: string[] = [];

  for (const g of groups.values()) {
    const L = g.stock.length - 2 * g.stock.trim, W = g.stock.width - 2 * g.stock.trim, kerf = g.stock.kerf;
    const sorted = g.items
      .map(it => (!it.grain && it.w > it.l ? { ...it, l: it.w, w: it.l, turned: true } : { ...it, turned: false }))
      .sort((a, b) => b.w - a.w || b.l - a.l);

    const mine: OpenSheet[] = [];
    for (const item of sorted) {
      const fit = item.l <= L && item.w <= W
        ? item
        : !item.grain && item.w <= L && item.l <= W
          ? { ...item, l: item.w, w: item.l, turned: !item.turned }
          : null;
      if (!fit) { oversize.push(item.partCode); continue; }

      const place = (sheet: OpenSheet, strip: Strip) => {
        sheet.parts.push({
          partCode: fit.partCode, unitMark: fit.unitMark, name: fit.name,
          xMm: Math.round((strip.x + g.stock.trim) * 10) / 10,
          yMm: Math.round((strip.y + g.stock.trim) * 10) / 10,
          lengthMm: fit.l, widthMm: fit.w, turned: fit.turned,
        });
        strip.x += fit.l + kerf;
      };

      let placed = false;
      for (const sheet of mine) {
        const strip = sheet.strips.find(s => fit.w <= s.h && s.x + fit.l <= L);
        if (strip) { place(sheet, strip); placed = true; break; }
        if (sheet.y + fit.w <= W) {
          const s: Strip = { y: sheet.y, h: fit.w, x: 0 };
          sheet.strips.push(s);
          sheet.y += fit.w + kerf;
          place(sheet, s);
          placed = true;
          break;
        }
      }
      if (!placed) {
        const sheet: OpenSheet = { decorId: g.decorId, thicknessMm: g.thicknessMm, stock: g.stock, strips: [], parts: [], y: 0 };
        const s: Strip = { y: 0, h: fit.w, x: 0 };
        sheet.strips.push(s);
        sheet.y = fit.w + kerf;
        place(sheet, s);
        mine.push(sheet);
      }
    }
    openSheets.push(...mine);
  }

  const offcuts: ReusableOffcut[] = [];
  const sheets: JobSheet[] = openSheets.map((s, idx) => {
    const usedArea = s.parts.reduce((sum, p) => sum + p.lengthMm * p.widthMm, 0);
    const L = s.stock.length - 2 * s.stock.trim, W = s.stock.width - 2 * s.stock.trim;
    const remW = W - s.y;
    if (remW >= MIN_OFFCUT_MM && L >= MIN_OFFCUT_MM) {
      offcuts.push({
        sheetIndex: idx + 1, decorId: s.decorId, thicknessMm: s.thicknessMm,
        lengthMm: Math.round(L), widthMm: Math.round(remW),
        areaM2: Math.round((L * remW) / 1e4) / 100,
      });
    }
    return {
      index: idx + 1, decorId: s.decorId, thicknessMm: s.thicknessMm,
      stock: s.stock, parts: s.parts,
      used: usedArea / (s.stock.length * s.stock.width),
    };
  });

  // Edge banding linear metres grouped by `(decorId, thicknessMm)`.
  const bandTotals = new Map<string, { decorId: string; thicknessMm: number; mmTotal: number }>();
  for (const p of tree.allParts) {
    const addEdge = (lenMm: number, spec?: { readonly thicknessMm: number; readonly decorId?: string | undefined }) => {
      if (!spec) return;
      const d = spec.decorId ?? p.decorId, t = spec.thicknessMm;
      if (!d) return; // a part with no decor chosen (a plain worktop) orders no tape of another part's decor
      const key = `${d}|${t}`;
      const row = bandTotals.get(key) ?? { decorId: d, thicknessMm: t, mmTotal: 0 };
      row.mmTotal += p.qty * (lenMm + BAND_TRIM_MM);
      bandTotals.set(key, row);
    };
    addEdge(p.finishedMm.length, p.banding.v1);
    addEdge(p.finishedMm.length, p.banding.v0);
    addEdge(p.finishedMm.width, p.banding.u0);
    addEdge(p.finishedMm.width, p.banding.u1);
  }

  const totalPartArea = sheets.reduce((sum, s) => sum + s.parts.reduce((a, p) => a + p.lengthMm * p.widthMm, 0), 0);
  const totalSheetArea = sheets.reduce((sum, s) => sum + s.stock.length * s.stock.width, 0);
  const sawCutMetres = Math.round(
    tree.allParts.reduce((s, p) => s + p.qty * (p.cutMm.length + p.cutMm.width), 0) / 100,
  ) / 10;

  return {
    sheets,
    oversize: [...new Set(oversize)],
    offcuts,
    banding: [...bandTotals.values()].map(b => ({
      decorId: b.decorId, thicknessMm: b.thicknessMm, metres: Math.round((b.mmTotal / 1000) * 10) / 10,
    })),
    sawCutMetres,
    yield: totalSheetArea > 0 ? totalPartArea / totalSheetArea : 0,
  };
}

const csvCell = (v: string | number) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));

/** Panel-saw & ERP job cut list CSV (CutRite / Ardis / OptiPlanning compatible). `CncFile` is the file the job's export
 *  in `format` writes for the part (`programFileName`, with the job's id before it). */
export function jobCutListCsv(
  parts: readonly FactoryPart[],
  programs: ReadonlyMap<string, PartProgram>,
  materialName: (decorId: string) => string,
  jobId = '',
  format: 'dxf' | 'mpr' | 'cix' = 'dxf',
): string {
  const head = [
    'PartCode', 'Unit', 'Assembly', 'Name', 'Qty', 'Material', 'ThicknessMm',
    'FinishedLengthMm', 'FinishedWidthMm', 'CutLengthMm', 'CutWidthMm',
    'Grain', 'EdgeMap_F_B_L_R', 'EdgeCode', 'Route', 'CncFile', 'Note',
  ];
  const rows = parts.map(p => {
    const prog = programs.get(p.code);
    const route = prog?.route ?? 'saw';
    const cncFile = prog && prog.route !== 'saw' ? programFileName(p.code, format, jobId.toLowerCase()) : '';
    return [
      p.code, p.unitMark, p.assemblyCode, p.name, p.qty, p.material ?? materialName(p.decorId), p.finishedMm.thickness,
      p.finishedMm.length, p.finishedMm.width, p.cutMm.length, p.cutMm.width,
      hasGrain(p.decorId) ? 'length' : 'none', p.edgeMap, p.edgeCode, route, cncFile, p.note ?? '',
    ];
  });
  return [head, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** Generate printable shop-floor part barcode labels (1 per physical panel instance). */
export function jobPartLabels(
  jobId: string,
  parts: readonly FactoryPart[],
  programs: ReadonlyMap<string, PartProgram>,
  format: 'dxf' | 'mpr' | 'cix' = 'dxf',
): PartLabel[] {
  const out: PartLabel[] = [];
  for (const p of parts) {
    const prog = programs.get(p.code);
    const route = prog?.route ?? 'saw';
    const cncFile = prog && prog.route !== 'saw' ? programFileName(p.code, format, jobId.toLowerCase()) : '';
    const grain = hasGrain(p.decorId) ? 'length' : 'none';
    for (let k = 1; k <= p.qty; k++) {
      out.push({
        barcode: `${jobId}-${p.code}-${k}`,
        partCode: p.code, instance: k, ofQty: p.qty,
        unitMark: p.unitMark, assemblyCode: p.assemblyCode,
        name: p.name, decorId: p.decorId,
        finishedMm: p.finishedMm, cutMm: p.cutMm,
        edgeMap: p.edgeMap, edgeCode: p.edgeCode,
        grain, route, cncFile,
      });
    }
  }
  return out;
}
