import {
  hasGrain,
  PLATFORM_SHEET,
  stockSheetForDecor,
  type SheetDimensions,
  type StockSheetSize,
} from '../make/stock-sheet';
import type { BuildModel } from '../engine/build-model';
import { programFileName, type PartProgram } from './part-program';
import type { FactoryJobTree, FactoryPart } from './product-tree';

import type { StudioContext } from '../catalog/studio-context';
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

export interface OffcutStock {
  readonly id: string;
  readonly decorId: string;
  readonly thicknessMm: number;
  readonly lengthMm: number;
  readonly widthMm: number;
}

export interface JobNestingOptions {
  /** Optional per-decor sheet size overrides (length along grain × width across grain, mm). */
  readonly sheetByDecor?: Readonly<Record<string, SheetDimensions>> | undefined;
  /** Optional reusable shop offcuts to consume before opening new full stock sheets. */
  readonly availableOffcuts?: readonly OffcutStock[] | undefined;
}

export interface JobSheet {
  readonly index: number;
  readonly decorId: string;
  readonly thicknessMm: number;
  readonly stock: StockSheetSize;
  readonly parts: readonly JobPlacedPart[];
  readonly used: number;
  /** Present when this sheet came from shop offcut inventory rather than a new full sheet. */
  readonly offcutId?: string | undefined;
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
interface OpenSheet {
  decorId: string; thicknessMm: number; stock: StockSheetSize;
  strips: Strip[]; parts: JobPlacedPart[]; y: number; offcutId?: string | undefined;
}
interface SubPlacement { partCode: string; unitMark: string; name: string; dx: number; dy: number; l: number; w: number }
interface PackUnit {
  partCodes: string[]; l: number; w: number; grain: boolean; turned: boolean;
  members: SubPlacement[];
}

function buildPackUnits(items: readonly FactoryPart[], kerf: number, grain: boolean, maxL: number, maxW: number): PackUnit[] {
  const units: PackUnit[] = [];
  const grouped = new Map<string, FactoryPart[]>();
  for (const p of items) {
    if (p.grainGroup && p.qty === 1 && grain) {
      const list = grouped.get(p.grainGroup.id) ?? [];
      list.push(p);
      grouped.set(p.grainGroup.id, list);
      continue;
    }
    for (let k = 0; k < p.qty; k++) {
      const l = p.cutMm.length, w = p.cutMm.width;
      const turn = !grain && w > l;
      const pl = turn ? w : l, pw = turn ? l : w;
      units.push({
        partCodes: [p.code], l: pl, w: pw, grain, turned: turn,
        members: [{ partCode: p.code, unitMark: p.unitMark, name: p.name, dx: 0, dy: 0, l: pl, w: pw }],
      });
    }
  }
  for (const list of grouped.values()) {
    list.sort((a, b) => a.grainGroup!.order - b.grainGroup!.order);
    const axis = list[0]!.grainGroup!.axis;
    let chunk: FactoryPart[] = [], curL = 0, curW = 0;
    const flush = () => {
      if (!chunk.length) return;
      const members: SubPlacement[] = [];
      let offset = 0;
      for (const p of chunk) {
        const l = p.cutMm.length, w = p.cutMm.width;
        members.push({
          partCode: p.code, unitMark: p.unitMark, name: p.name,
          dx: axis === 'along' ? offset : 0, dy: axis === 'across' ? offset : 0, l, w,
        });
        offset += (axis === 'along' ? l : w) + kerf;
      }
      units.push({ partCodes: chunk.map(p => p.code), l: curL, w: curW, grain: true, turned: false, members });
      chunk = []; curL = 0; curW = 0;
    };
    for (const p of list) {
      const l = p.cutMm.length, w = p.cutMm.width;
      const nextL = axis === 'along' ? (chunk.length ? curL + kerf + l : l) : Math.max(curL, l);
      const nextW = axis === 'across' ? (chunk.length ? curW + kerf + w : w) : Math.max(curW, w);
      if (chunk.length && (nextL > maxL || nextW > maxW)) flush();
      const fl = axis === 'along' ? (chunk.length ? curL + kerf + l : l) : Math.max(curL, l);
      const fw = axis === 'across' ? (chunk.length ? curW + kerf + w : w) : Math.max(curW, w);
      chunk.push(p); curL = fl; curW = fw;
    }
    flush();
  }
  return units.sort((a, b) => b.w - a.w || b.l - a.l);
}

function tryPlaceUnit(sheet: OpenSheet, unit: PackUnit): boolean {
  const L = sheet.stock.length - 2 * sheet.stock.trim, W = sheet.stock.width - 2 * sheet.stock.trim, kerf = sheet.stock.kerf;
  const fit = unit.l <= L && unit.w <= W
    ? unit
    : !unit.grain && unit.members.length === 1 && unit.w <= L && unit.l <= W
      ? {
          ...unit, l: unit.w, w: unit.l, turned: !unit.turned,
          members: [{ ...unit.members[0]!, l: unit.w, w: unit.l }],
        }
      : null;
  if (!fit) return false;
  const emit = (strip: Strip) => {
    for (const m of fit.members) {
      sheet.parts.push({
        partCode: m.partCode, unitMark: m.unitMark, name: m.name,
        xMm: Math.round((strip.x + m.dx + sheet.stock.trim) * 10) / 10,
        yMm: Math.round((strip.y + m.dy + sheet.stock.trim) * 10) / 10,
        lengthMm: m.l, widthMm: m.w, turned: fit.turned,
      });
    }
    strip.x += fit.l + kerf;
  };
  const existing = sheet.strips.find(s => fit.w <= s.h && s.x + fit.l <= L);
  if (existing) { emit(existing); return true; }
  if (sheet.y + fit.w <= W) {
    const s: Strip = { y: sheet.y, h: fit.w, x: 0 };
    sheet.strips.push(s);
    sheet.y += fit.w + kerf;
    emit(s);
    return true;
  }
  return false;
}

/** Batch-optimize ALL cuttable flat parts of a job across shared per-SKU stock sheets and available shop offcuts. */
export function optimizeJobNesting(studioCtx: StudioContext, model: BuildModel, tree: FactoryJobTree, options: JobNestingOptions = {}): JobNesting {
  const designByUnit = new Map(model.pieces.map(built => [built.piece.mark, built.piece.design]));
  const fallbackDesign = model.pieces[0]?.piece.design;
  const groups = new Map<string, { decorId: string; thicknessMm: number; stock: StockSheetSize; items: FactoryPart[] }>();
  const sheetParts = tree.allParts.filter(p => !(p.assemblyKind === 'run' && p.name === 'Worktop slab'));

  for (const p of sheetParts) {
    const design = designByUnit.get(p.unitMark) ?? fallbackDesign;
    const stock = design ? stockSheetForDecor(design, p.decorId, options.sheetByDecor) : PLATFORM_SHEET;
    const key = `${p.decorId}|${p.cutMm.thickness}|${stock.length}x${stock.width}x${stock.kerf}x${stock.trim}`;
    const g = groups.get(key) ?? { decorId: p.decorId, thicknessMm: p.cutMm.thickness, stock, items: [] };
    g.items.push(p);
    groups.set(key, g);
  }

  const openSheets: OpenSheet[] = [];
  const oversize: string[] = [];
  const usedOffcutIds = new Set<string>();

  for (const g of groups.values()) {
    const L = g.stock.length - 2 * g.stock.trim, W = g.stock.width - 2 * g.stock.trim, kerf = g.stock.kerf;
    const units = buildPackUnits(g.items, kerf, hasGrain(studioCtx, g.decorId), L, W);
    const matchingOffcuts: OpenSheet[] = (options.availableOffcuts ?? [])
      .filter(o => !usedOffcutIds.has(o.id) && o.decorId === g.decorId && Math.abs(o.thicknessMm - g.thicknessMm) < 0.2)
      .map(o => ({
        decorId: g.decorId, thicknessMm: g.thicknessMm, offcutId: o.id,
        stock: { length: o.lengthMm, width: o.widthMm, kerf, trim: 0 },
        strips: [], parts: [], y: 0,
      }));
    const fullSheets: OpenSheet[] = [];

    for (const unit of units) {
      let placed = false;
      for (const sheet of matchingOffcuts) {
        if (tryPlaceUnit(sheet, unit)) { usedOffcutIds.add(sheet.offcutId!); placed = true; break; }
      }
      if (!placed) {
        for (const sheet of fullSheets) {
          if (tryPlaceUnit(sheet, unit)) { placed = true; break; }
        }
      }
      if (!placed) {
        const fresh: OpenSheet = { decorId: g.decorId, thicknessMm: g.thicknessMm, stock: g.stock, strips: [], parts: [], y: 0 };
        if (tryPlaceUnit(fresh, unit)) fullSheets.push(fresh);
        else oversize.push(...unit.partCodes);
      }
    }
    openSheets.push(...matchingOffcuts.filter(s => s.parts.length > 0), ...fullSheets);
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
    for (const st of s.strips) {
      const remL = L - st.x;
      if (remL >= MIN_OFFCUT_MM && st.h >= MIN_OFFCUT_MM) {
        offcuts.push({
          sheetIndex: idx + 1, decorId: s.decorId, thicknessMm: s.thicknessMm,
          lengthMm: Math.round(remL), widthMm: Math.round(st.h),
          areaM2: Math.round((remL * st.h) / 1e4) / 100,
        });
      }
    }
    return {
      index: idx + 1, decorId: s.decorId, thicknessMm: s.thicknessMm,
      stock: s.stock, parts: s.parts,
      used: usedArea / (s.stock.length * s.stock.width),
      ...(s.offcutId ? { offcutId: s.offcutId } : {}),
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
  studioCtx: StudioContext,
  parts: readonly FactoryPart[],
  programs: ReadonlyMap<string, PartProgram>,
  materialName: (decorId: string) => string, jobId = '',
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
      hasGrain(studioCtx, p.decorId) ? 'length' : 'none', p.edgeMap, p.edgeCode, route, cncFile, p.note ?? '',
    ];
  });
  return [head, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** Generate printable shop-floor part barcode labels (1 per physical panel instance). */
export function jobPartLabels(
  studioCtx: StudioContext,
  jobId: string,
  parts: readonly FactoryPart[],
  programs: ReadonlyMap<string, PartProgram>, format: 'dxf' | 'mpr' | 'cix' = 'dxf',
): PartLabel[] {
  const out: PartLabel[] = [];
  for (const p of parts) {
    const prog = programs.get(p.code);
    const route = prog?.route ?? 'saw';
    const cncFile = prog && prog.route !== 'saw' ? programFileName(p.code, format, jobId.toLowerCase()) : '';
    const grain = hasGrain(studioCtx, p.decorId) ? 'length' : 'none';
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
