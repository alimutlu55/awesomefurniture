import { BOARD_MINUTES, FIT_MINUTES, fitMinutes } from '../../catalogue/domain/hardware/fit-time';
import { hardware } from '../../catalogue/domain/hardware/hardware-registry';
import { hardwareVariantName, listedProduct } from '../../catalogue/domain/hardware/piece-variants';
import { type CutLayout, type CutPanel, cutLayout, joinLayouts, runningPanels } from '../../build/domain/make-cut-layout';
import { stockSheetOf, type StockSheetSize } from '../../furniture/domain/make/stock-sheet';
import type { MakePart } from '../../build/domain/make-parts';
import type { BuildModel } from './build-model';
import type { LoadCheck } from './physics/structure';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/**
 * The design passport: the numbers a workshop quotes a piece by, read from the build model. Everything here is
 * counted from the parts Make builds (boards, holes, hardware) or worked out from them (sheets, weight, time), so the
 * passport, the cutting list and the drawings always agree.
 */

export { BOARD_MINUTES, FIT_MINUTES, fitMinutes };

export interface HardwareLine {
  readonly key: string;
  /** The product, where it has a line of its own (`listedProduct`). */
  readonly item?: string | undefined;
  readonly name: string;
  readonly size: string | undefined;
  readonly qty: number;
  readonly unit: string;
}

export interface Passport {
  readonly pieces: number;
  /** Different parts (identical boards counted once) and all boards. */
  readonly parts: number;
  readonly boards: number;
  readonly sheets: number;
  /** Share of the stock sheets that ends up in parts, 0 to 1. */
  readonly yield: number;
  readonly edgeBandingM: number;
  readonly holes: number;
  readonly hardware: readonly HardwareLine[];
  readonly hardwareCount: number;
  /** The worktops, backsplashes and plinths of kitchen runs: parts no piece owns. */
  readonly runParts: number;
  /** Empty weight of the boards (the pieces' and the kitchen runs' parts), and what is planned to be kept inside, kilograms. */
  readonly kg: number;
  readonly contentsKg: number;
  /** The appliances built into the pieces, empty (fittings.ts `applianceKg`), kilograms. */
  readonly appliancesKg: number;
  readonly assemblyMinutes: number;
  /** The part working hardest, if anything carries a load (a part's load, not the piece's tip-over). */
  readonly hardest: LoadCheck | null;
  readonly layout: CutLayout;
}

/** Every part of every piece, numbered once across the scene, for one cut layout. */
export function allParts(model: BuildModel): MakePart[] {
  let n = 0;
  return model.pieces.flatMap(p => p.make.parts.map(part => ({ ...part, n: ++n })));
}

/** One line per hardware item and size across the scene, a business's own product by its own name. */
export function hardwareLines(studioCtx: StudioContext, model: BuildModel): HardwareLine[] {
  const lines = new Map<string, HardwareLine>();
  for (const p of model.pieces) for (const b of p.make.buy) {
    const entry = hardware(b.kind), own = listedProduct(studioCtx, b.kind, b.item), item = own && b.item;
    const key = [b.kind, b.size ?? '', item ?? ''].join('|'), line = lines.get(key);
    lines.set(key, { key: b.kind, ...(item ? { item } : {}), name: own ? hardwareVariantName(own) : entry?.name ?? b.kind, size: b.size, unit: entry?.unit ?? 'pc', qty: (line?.qty ?? 0) + b.qty });
  }
  return [...lines.values()].sort((a, b) => a.name.localeCompare(b.name) || (a.size ?? '').localeCompare(b.size ?? ''));
}

/** Minutes to put the pieces together: every board placed, every hardware item fitted. */
export function assemblyMinutes(model: BuildModel): number {
  let minutes = 0;
  for (const p of model.pieces) {
    minutes += p.make.boards.length * BOARD_MINUTES;
    for (const f of p.make.fittings) minutes += fitMinutes(f.kind);
  }
  return Math.round(minutes);
}

/** The scene's cut layout: `parts` are the scene's parts as `allParts` numbers them, piece by piece in model order. They
 * are laid out in groups of pieces with an equal sheet (`stockSheetOf`), in model order, and joined. With one sheet size
 * it is one layout of every part. */
export function sceneLayout(studioCtx: StudioContext, model: BuildModel, parts: readonly MakePart[] = allParts(model)): CutLayout {
  const groups = new Map<string, { sheet: StockSheetSize; parts: MakePart[]; panels: CutPanel[] }>();
  let at = 0;
  for (const p of model.pieces) {
    const sheet = stockSheetOf(p.piece.design), key = [sheet.length, sheet.width, sheet.kerf, sheet.trim].join('|');
    const group = groups.get(key) ?? { sheet, parts: [], panels: [] };
    group.parts.push(...parts.slice(at, at += p.make.parts.length));
    group.panels.push(...runningPanels(studioCtx, p.make));
    groups.set(key, group);
  }
  return joinLayouts([...groups.values()].map(g => cutLayout(studioCtx, g.parts, g.sheet, 0, g.panels)));
}

export function passport(studioCtx: StudioContext, model: BuildModel): Passport {
  const parts = allParts(model), layout = sceneLayout(studioCtx, model, parts), lines = hardwareLines(studioCtx, model);
  const partArea = parts.reduce((s, p) => s + p.boards.length * p.cut.length * p.cut.width * 100, 0);
  const sheetArea = layout.sheets.reduce((s, sheet) => s + sheet.stock.length * sheet.stock.width, 0);
  const loads = model.pieces.flatMap(p => p.loads).filter(l => l.kind !== 'tip-over');
  return {
    pieces: model.pieces.length, parts: parts.length, boards: parts.reduce((s, p) => s + p.boards.length, 0),
    sheets: layout.sheets.length, yield: sheetArea ? partArea / sheetArea : 0,
    edgeBandingM: Math.round(layout.band.reduce((s, b) => s + b.metres, 0) * 10) / 10,
    holes: model.pieces.reduce((s, p) => s + p.make.holes.length, 0),
    hardware: lines, hardwareCount: lines.reduce((s, l) => s + l.qty, 0),
    runParts: model.runs.length,
    kg: model.pieces.reduce((s, p) => s + p.kg, 0) + model.runs.reduce((s, r) => s + r.kg, 0),
    contentsKg: model.pieces.reduce((s, p) => s + p.contents.reduce((t, c) => t + (c.fixed ? 0 : c.kg), 0), 0),
    appliancesKg: model.pieces.reduce((s, p) => s + p.contents.reduce((t, c) => t + (c.fixed ? c.kg : 0), 0), 0),
    assemblyMinutes: assemblyMinutes(model),
    hardest: loads.reduce<LoadCheck | null>((a, l) => !a || l.utilisation > a.utilisation ? l : a, null),
    layout,
  };
}
