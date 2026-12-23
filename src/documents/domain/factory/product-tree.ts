import { decorOf } from '../../../furniture/domain/boards/board-decor';
import type { Board } from '../../../furniture/domain/boards/cabinet-boards';
import type { BuildModel, BuiltPiece } from '../../../checks/domain/build-model';
import { installationKind } from '../../../design/domain/kitchen/kitchen-units';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import { type MakePart } from '../../../build/domain/make-parts';
import { frontManufacturingSpec, type FrontStyleHardware } from '../../../furniture/domain/wardrobe/made-fronts';
import { cutSizeFromBanding, edgeMapTag, pieceBanding, resolveBanding, type EdgeBandMap, type EdgeBandPolicy } from '../../../furniture/domain/boards/part-edges';
import { edgePreMillOf, type SheetDimensions } from '../../../furniture/domain/make/stock-sheet';
import { assignFacadeGrainGroups } from './facade-grain';
import { buildRunTree, findInterCabinetJoints, type FactoryRun, type InterCabinetJoint } from './run-tree';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
export type { FactoryRun, InterCabinetJoint } from './run-tree';

/**
 * Explicit hierarchical factory Product Tree (EBOM) compiled from `BuildModel`.
 *
 * Unlike the flat `Board[]` array used for early drawing sheets, the Product Tree preserves:
 * - Stable, deterministic part codes & sub-assembly ownership (`W1-CARC-SL`, `K2-DR1-BL`, `K2-FR1-ST`, `R1-WT-1`)
 * - Multi-part front sub-assembly explosion (5-piece Shaker stiles/rails/panel, framed infills, slats, alu frames)
 * - Kitchen run worktop slab splitting (max stock slab length), seam bolts, and sink/hob CNC cutout pockets
 * - Adjacent inter-cabinet connecting joints (M4 connecting screws along shared vertical seams)
 */

export type AssemblyKind = 'carcass' | 'plinth' | 'back' | 'interior' | 'drawer' | 'front' | 'installation' | 'run';

/** A hole in a worktop slab for a sink or hob (kitchen/worktop-cutouts.ts), in millimetres from the slab's left end and back. */
export interface WorktopCutout {
  readonly fixtureMark: string;
  readonly fixtureKind: string;
  readonly centerAlongMm: number;
  readonly centerAcrossMm: number;
  readonly lengthMm: number;
  readonly widthMm: number;
  readonly cornerRadiusMm: number;
  /** How it stands turned on the worktop, degrees; 0: straight. A turned one is not in the slab's program: it is cut by hand. */
  readonly turnDeg: number;
  readonly status: 'nominal-confirm-template';
}

/** The panel a front is cut in with the fronts its figure runs on to (make/running-grain.ts): its place in the cutting order,
 * and where it lies on the sheet from the panel's corner, along the grain and across it. */
export interface GrainMatchGroup {
  readonly id: string;
  readonly order: number;
  readonly axis: 'along' | 'across';
  readonly alongMm: number;
  readonly acrossMm: number;
}

export interface FactoryPart {
  /** Deterministic part code stable across small unrelated edits (e.g. `K1-CARC-SL`, `K1-DR1-BS`). */
  readonly code: string;
  readonly unitMark: string;
  readonly assemblyCode: string;
  readonly assemblyKind: AssemblyKind;
  readonly name: string;
  readonly qty: number;
  /** The decor it is cut from; empty for a worktop with no decor chosen, which `material` names instead. */
  readonly decorId: string;
  /** What it is cut from where no decor is chosen, as the drawings' cutting list words it ("Worktop 40"). */
  readonly material?: string | undefined;
  readonly finishedMm: { readonly length: number; readonly width: number; readonly thickness: number };
  readonly cutMm: { readonly length: number; readonly width: number; readonly thickness: number };
  readonly banding: EdgeBandMap;
  readonly edgeCode: string;
  readonly edgeMap: string;
  /** Source `MakePart.n` when this part maps 1:1 to a Make part; undefined for exploded front sub-parts or run slabs. */
  readonly makePartNumber?: number | undefined;
  /** Source board indices in `MakePiece.boards`, when backed by Make boards. */
  readonly boardIndices?: readonly number[] | undefined;
  /** Optional wall-scribe oversize allowance on wall-adjacent installation fillers, millimetres. */
  readonly scribeAllowanceMm?: number | undefined;
  /** Optional worktop cutouts routed into this slab. */
  readonly cutouts?: readonly WorktopCutout[] | undefined;
  /** Optional continuous-grain facade matching group (stacked drawers or paired doors). */
  readonly grainGroup?: GrainMatchGroup | undefined;
  readonly note?: string | undefined;
}

export interface FactoryAssembly {
  readonly code: string;
  readonly kind: AssemblyKind;
  readonly label: string;
  readonly parts: readonly FactoryPart[];
  /** Extra hardware introduced by this sub-assembly itself (e.g., aluminium frame profiles, corner brackets, grip rails). */
  readonly styleHardware: readonly FrontStyleHardware[];
}

export interface FactoryUnit {
  readonly id: number;
  readonly mark: string;
  readonly name: string;
  readonly sizeMm: { readonly w: number; readonly h: number; readonly d: number };
  readonly assemblies: readonly FactoryAssembly[];
  readonly totalBoards: number;
}

export interface FactoryJobTree {
  readonly units: readonly FactoryUnit[];
  readonly runs: readonly FactoryRun[];
  readonly interCabinetJoints: readonly InterCabinetJoint[];
  readonly allParts: readonly FactoryPart[];
}

export interface ProductTreeOptions {
  /** Maximum length of one continuous worktop/backsplash/plinth slab before adding a seam joint, mm (default 4100). */
  readonly maxWorktopSlabMm?: number | undefined;
  /** Override all edgeband thicknesses (mm); leave undefined to use `edgePolicy` or catalog edgeband thickness. */
  readonly bandOverrideMm?: number | undefined;
  /** Role-based tape thicknesses and pre-milling for this job (tape ignored when `bandOverrideMm` is set); pre-milling
   *  left unset is each piece's own (`edgePreMillOf`). */
  readonly edgePolicy?: EdgeBandPolicy | undefined;
  /** Wall-scribe oversize allowance on installation filler strips, mm (default 0 = exact installed size). */
  readonly fillerScribeMm?: number | undefined;
  /** Fronts whose figure runs on are nested as the panel they are cut from (make/running-grain.ts); false: each on its own. */
  readonly matchFacadeGrain?: boolean | undefined;
  /** Sheets this job buys in another size (JobNestingOptions): a panel of running fronts comes out of one of them. */
  readonly sheetByDecor?: Readonly<Record<string, SheetDimensions>> | undefined;
}

const mm = (cm: number) => Math.round(cm * 100) / 10;

const ROLE_CODES: Readonly<Record<string, string>> = {
  Side: 'SD', Top: 'TP', 'Top riser': 'TR', Base: 'BS', Back: 'BK', Partition: 'PT',
  Shelf: 'SH', Divider: 'DV', 'Hinge post': 'HP', 'Hinge spacer': 'HS', Corner: 'CR',
  'Plinth rail': 'PR', 'Plinth bearer': 'PB', 'Plinth board': 'PL',
  Door: 'DR', 'Drawer front': 'DF', 'Sliding door': 'SL', 'Sliding door panel': 'SI',
  'Box front': 'BF', 'Box side': 'BS', 'Box back': 'BB', 'Box bottom': 'BT',
  'Installation strip': 'FL', 'Filler strip': 'FL', 'Strip batten': 'SB', 'End/Separator pane': 'EP', 'Wall shelf': 'WS',
};

function shortCode(name: string): string {
  const base = name.split(',')[0]!.trim();
  return ROLE_CODES[base] ?? (base.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'PT');
}

function makeFactoryPart(
  studioCtx: StudioContext,
  code: string,
  unitMark: string,
  assemblyCode: string,
  assemblyKind: AssemblyKind,
  part: MakePart, bandingOpt?: number | EdgeBandPolicy,
  extra?: Partial<Pick<FactoryPart, 'scribeAllowanceMm' | 'note'>>,
): FactoryPart {
  const banding = resolveBanding(studioCtx, part.boards[0]!, part.decorId, bandingOpt);
  const cut = cutSizeFromBanding(part.cut, banding);
  const scribe = extra?.scribeAllowanceMm ?? 0;
  return {
    code, unitMark, assemblyCode, assemblyKind,
    name: part.name,
    qty: part.boards.length,
    decorId: part.decorId,
    finishedMm: { length: mm(part.cut.length), width: mm(part.cut.width), thickness: mm(part.cut.thickness) },
    cutMm: { length: mm(cut.length), width: mm(cut.width) + scribe, thickness: mm(cut.thickness) },
    banding,
    edgeCode: part.edges,
    edgeMap: edgeMapTag(banding),
    makePartNumber: part.n,
    boardIndices: part.ids,
    ...(scribe > 0 ? { scribeAllowanceMm: scribe } : {}),
    ...(extra?.note ?? part.note ? { note: extra?.note ?? part.note } : {}),
  };
}

function explodeUnit(studioCtx: StudioContext, built: BuiltPiece, options: ProductTreeOptions): FactoryUnit {
  const { piece, make } = built, mark = piece.mark, design = piece.design;
  const assemblies: FactoryAssembly[] = [];
  const usedBoards = new Set<number>();

  // 1. Standalone installation parts (fillers, end panels, wall shelves).
  const bandingOpt = pieceBanding(edgePreMillOf(design), options);
  if (installationKind(design) || piece.fixture === 'shelf') {
    const isFiller = installationKind(design) === 'filler';
    const scribe = isFiller ? (options.fillerScribeMm ?? 0) : 0;
    const asmCode = `${mark}-INST`;
    const parts = make.parts.map((p, idx) =>
      makeFactoryPart(studioCtx, `${asmCode}-${shortCode(p.name)}${idx + 1}`, mark, asmCode, 'installation', p, bandingOpt,
        scribe > 0 ? { scribeAllowanceMm: scribe, note: `includes +${scribe} mm wall scribe allowance` } : undefined));
    assemblies.push({ code: asmCode, kind: 'installation', label: 'Installation component', parts, styleHardware: [] });
    return {
      id: piece.id, mark, name: piece.name,
      sizeMm: { w: mm(design.w), h: mm(design.h), d: mm(design.d) },
      assemblies,
      totalBoards: parts.reduce((s, p) => s + p.qty, 0),
    };
  }

  // 2. Explicit drawer sub-assemblies (linked directly from `make.drawers`).
  make.drawers.forEach((d, idx) => {
    const asmCode = `${mark}-DR${idx + 1}`;
    const boardSet = new Set([d.front, d.back, d.bottom, ...d.sides, ...(d.applied !== null ? [d.applied] : [])]);
    for (const bi of boardSet) usedBoards.add(bi);
    const parts: FactoryPart[] = [];
    const seen = new Map<string, number>();
    for (const bi of boardSet) {
      const b = make.boards[bi]!;
      const mp = make.parts.find(p => p.ids.includes(bi))!;
      const decorId = decorOf(studioCtx, b, design);
      const banding = resolveBanding(studioCtx, b, decorId, bandingOpt);
      const cut = cutSizeFromBanding(b.cut, banding);
      const tag = shortCode(b.name);
      const seq = (seen.get(tag) ?? 0) + 1;
      seen.set(tag, seq);
      // Boards of one Make part are one line. A box's left and right sides drilled on opposite faces are two parts, each
      // with its own program.
      const existing = parts.find(p => p.makePartNumber === mp.n);
      if (existing) {
        const i = parts.indexOf(existing);
        parts[i] = { ...existing, qty: existing.qty + 1, boardIndices: [...(existing.boardIndices ?? []), bi] };
      } else {
        parts.push({
          code: `${asmCode}-${tag}${seq > 1 ? seq : ''}`,
          unitMark: mark, assemblyCode: asmCode, assemblyKind: 'drawer',
          name: b.styleLabel ? `${b.name}, ${b.styleLabel}` : b.name,
          qty: 1, decorId,
          finishedMm: { length: mm(b.cut.length), width: mm(b.cut.width), thickness: mm(b.cut.thickness) },
          cutMm: { length: mm(cut.length), width: mm(cut.width), thickness: mm(cut.thickness) },
          banding, edgeCode: b.edges, edgeMap: edgeMapTag(banding),
          makePartNumber: mp.n, boardIndices: [bi],
          ...(b.note ? { note: b.note } : {}),
        });
      }
    }
    assemblies.push({ code: asmCode, kind: 'drawer', label: `Drawer ${idx + 1}`, parts, styleHardware: [] });
  });

  // 3. The filler strips and their battens, a job of their own: glued up on the bench, fitted once the piece stands. A
  // strip's finished width is what is left once its scribe allowance is cut away on site.
  const stripParts = make.parts.filter(p => p.boards[0]!.strip).map((mp, idx) => {
    for (const bi of mp.ids) usedBoards.add(bi);
    const over = Math.round((mp.boards[0]!.strip!.over ?? 0) * 10), cut = { ...mp.cut, width: mp.cut.width - over / 10 };
    return makeFactoryPart(studioCtx, `${mark}-INST-${shortCode(mp.name)}${idx + 1}`, mark, `${mark}-INST`, 'installation', { ...mp, cut }, bandingOpt, over ? { scribeAllowanceMm: over } : undefined);
  });
  if (stripParts.length) assemblies.push({ code: `${mark}-INST`, kind: 'installation', label: 'Filler strips', parts: stripParts, styleHardware: [] });

  // 4. Explicit front/door sub-assemblies (exploding multi-part styles like 5-piece Shaker, framed infill, slatted, alu frame).
  const frontBoards = make.boards.map((b, i) => ({ b, i })).filter(({ b, i }) => !usedBoards.has(i) && (b.stock === 'door' || b.stock === 'front'));
  const materials = resolveMaterials(design);
  frontBoards.forEach(({ b, i }, idx) => {
    usedBoards.add(i);
    const asmCode = `${mark}-FR${idx + 1}`;
    const mp = make.parts.find(p => p.ids.includes(i))!;
    const decorId = decorOf(studioCtx, b, design);
    const { style, spec } = b.behindDoor
      ? { style: undefined, spec: { buildMode: 'slab' as const, subParts: [], faceOps: [], hardware: [] } }
      : frontManufacturingSpec(studioCtx, design, b, b.cut.thickness, mm(b.x0));
    const infillDecor = style?.infill ?? materials.frontDecorId;

    if (spec.buildMode === 'assembled' && spec.subParts.length > 0) {
      const parts: FactoryPart[] = spec.subParts.map((sp, spIdx) => {
        const subDecor = sp.usesInfillDecor ? infillDecor : decorId;
        const banding = resolveBanding(studioCtx, { edges: sp.edges, decorId: subDecor, stock: b.stock }, subDecor, bandingOpt);
        const cutCm = cutSizeFromBanding({ length: sp.lengthMm / 10, width: sp.widthMm / 10, thickness: sp.thicknessMm / 10 }, banding);
        return {
          code: `${asmCode}-${sp.role.slice(0, 2).toUpperCase()}${spIdx + 1}`,
          unitMark: mark, assemblyCode: asmCode, assemblyKind: 'front',
          name: `${b.name} · ${sp.name}`,
          qty: sp.qty, decorId: subDecor,
          finishedMm: { length: sp.lengthMm, width: sp.widthMm, thickness: sp.thicknessMm },
          cutMm: { length: mm(cutCm.length), width: mm(cutCm.width), thickness: mm(cutCm.thickness) },
          banding, edgeCode: sp.edges, edgeMap: edgeMapTag(banding),
          makePartNumber: mp.n, boardIndices: [i],
          ...(sp.note ? { note: sp.note } : {}),
        };
      });
      assemblies.push({
        code: asmCode, kind: 'front',
        label: `${b.name}${style ? ` (${style.name})` : ''} #${idx + 1}`,
        parts, styleHardware: spec.hardware,
      });
    } else {
      const banding = resolveBanding(studioCtx, b, decorId, bandingOpt);
      const cut = cutSizeFromBanding(b.cut, banding);
      const part: FactoryPart = {
        code: `${asmCode}-${shortCode(b.name)}`,
        unitMark: mark, assemblyCode: asmCode, assemblyKind: 'front',
        name: b.styleLabel ? `${b.name}, ${b.styleLabel}` : b.name,
        qty: 1, decorId,
        finishedMm: { length: mm(b.cut.length), width: mm(b.cut.width), thickness: mm(b.cut.thickness) },
        cutMm: { length: mm(cut.length), width: mm(cut.width), thickness: mm(cut.thickness) },
        banding, edgeCode: b.edges, edgeMap: edgeMapTag(banding),
        makePartNumber: mp.n, boardIndices: [i],
        ...(b.note ? { note: b.note } : {}),
      };
      assemblies.push({
        code: asmCode, kind: 'front',
        label: `${b.name} #${idx + 1}`,
        parts: [part], styleHardware: spec.hardware,
      });
    }
  });

  // 5. Carcass, Plinth, Back, and Interior adjustable shelves grouped cleanly.
  const buckets: { kind: AssemblyKind; suffix: string; label: string; test: (b: Board) => boolean }[] = [
    { kind: 'carcass', suffix: 'CARC', label: 'Carcass', test: b => b.stock === 'carcass' && b.note !== 'adjustable' },
    { kind: 'plinth', suffix: 'PLIN', label: 'Plinth', test: b => b.stock === 'plinth' },
    { kind: 'back', suffix: 'BACK', label: 'Back', test: b => b.stock === 'back' },
    { kind: 'interior', suffix: 'INT', label: 'Adjustable shelves', test: b => b.stock === 'shelf' || b.note === 'adjustable' },
  ];
  for (const bucket of buckets) {
    const asmCode = `${mark}-${bucket.suffix}`;
    const bucketParts: FactoryPart[] = [];
    const seen = new Map<string, number>();
    for (const mp of make.parts) {
      const ids = mp.ids.filter(i => !usedBoards.has(i) && bucket.test(make.boards[i]!));
      if (!ids.length) continue;
      for (const bi of ids) usedBoards.add(bi);
      const tag = shortCode(mp.name);
      const seq = (seen.get(tag) ?? 0) + 1;
      seen.set(tag, seq);
      const sub: MakePart = { ...mp, ids, boards: ids.map(i => make.boards[i]!) };
      bucketParts.push(makeFactoryPart(studioCtx, `${asmCode}-${tag}${seq}`, mark, asmCode, bucket.kind, sub, bandingOpt));
    }
    if (bucketParts.length) {
      assemblies.push({ code: asmCode, kind: bucket.kind, label: bucket.label, parts: bucketParts, styleHardware: [] });
    }
  }

  const finalAssemblies = options.matchFacadeGrain === false ? assemblies : assignFacadeGrainGroups(studioCtx, piece, assemblies, make.boards, options.sheetByDecor);
  const totalBoards = finalAssemblies.reduce((s, a) => s + a.parts.reduce((q, p) => q + p.qty, 0), 0);
  return {
    id: piece.id, mark, name: piece.name,
    sizeMm: { w: mm(design.w), h: mm(design.h), d: mm(design.d) },
    assemblies: finalAssemblies, totalBoards,
  };
}

/** Compile the complete explicit Product Tree (EBOM) for a `BuildModel`. */
export function buildProductTree(studioCtx: StudioContext, model: BuildModel, options: ProductTreeOptions = {}): FactoryJobTree {
  const units = model.pieces.map(built => explodeUnit(studioCtx, built, options));
  const runs = buildRunTree(studioCtx, model, options);
  const interCabinetJoints = findInterCabinetJoints(model);
  const allParts = [
    ...units.flatMap(u => u.assemblies.flatMap(a => a.parts)),
    ...runs.flatMap(r => r.parts),
  ];
  return { units, runs, interCabinetJoints, allParts };
}
