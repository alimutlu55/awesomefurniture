import type { Board } from '../drawings/cabinet-boards';
import { faceOutline, type Axis3 } from '../drawings/board-shape';
import { findDecor } from '../materials/decor-catalog';

import type { StudioContext } from '../catalog/studio-context';
/**
 * Physical per-edge banding model for a furniture board.
 *
 * Every board lies in its own local 2D flat frame `(u, v)`:
 * - `u` runs along the grain / cut-length axis (`along`), from `0` (`u0`) to `cut.length` (`u1`).
 * - `v` runs across the grain / cut-width axis (`across`), from `0` (`v0`) to `cut.width` (`v1`).
 *
 * Banding is assigned to explicit physical sides (`u0`, `u1`, `v0`, `v1`), never guessed by sorting
 * geometric edge lengths. So a narrow shelf (width 300 mm along `x`, depth 580 mm along `z`) always
 * bands its visible front edge (`v1`, 300 mm) rather than the longer side edge touching a partition.
 */

export type EdgeSide = 'u0' | 'u1' | 'v0' | 'v1';

/** A board's face-outline side in `faceOutline(b, thin).axes` coordinates (`a0..b1`). */
export type FaceEdgeSide = 'a0' | 'a1' | 'b0' | 'b1';

export type EdgeBandRole = 'exposed' | 'seal';

/** Workshop edgebanding & diamond pre-milling policy applied across a job or studio profile. */
export interface EdgeBandPolicy {
  /** Tape thickness (mm) for doors and visible fronts (e.g. 2.0 mm ABS). Undefined falls back to board/catalog. */
  readonly frontMm?: number | undefined;
  /** Tape thickness (mm) for visible carcass, shelf, plinth and panel edges (e.g. 0.8 or 1.0 mm). */
  readonly carcassMm?: number | undefined;
  /** Tape thickness (mm) for hidden/seal edges (e.g. 0.4 mm). */
  readonly sealMm?: number | undefined;
  /** Edgebander diamond pre-milling allowance removed per banded straight edge before taping, mm (e.g. 0, 0.5, 1.0). */
  readonly preMillMm?: number | undefined;
}

/** What one piece's parts are banded with in a job: a flat tape for every edge (`bandOverrideMm`) or the job's role
 *  policy, under either the job's pre-milling, else the piece's own (`edgePreMillOf`, set by a business). None of them:
 *  each material's own tape and no pre-mill (undefined). */
export function pieceBanding(
  piecePreMillMm: number,
  job: { readonly bandOverrideMm?: number | undefined; readonly edgePolicy?: EdgeBandPolicy | undefined },
): number | EdgeBandPolicy | undefined {
  const flat = job.bandOverrideMm, policy = job.edgePolicy, preMillMm = policy?.preMillMm ?? piecePreMillMm;
  if (flat !== undefined) return preMillMm ? { frontMm: flat, carcassMm: flat, sealMm: flat, preMillMm } : flat;
  if (policy) return { ...policy, preMillMm };
  return preMillMm ? { preMillMm } : undefined;
}

export interface EdgeBandSpec {
  /** Edgeband tape thickness, millimetres (e.g. 0.4, 0.8, 1, 2). */
  readonly thicknessMm: number;
  /** Pre-milling allowance removed by the edgebander before taping, millimetres (usually 0 on finished net cuts). */
  readonly preMillMm: number;
  /** Tape decor SKU id; undefined inherits the board's own decor. */
  readonly decorId?: string | undefined;
  /** Whether this edge is customer-visible (`exposed`) or a hidden moisture/emission seal (`seal`). */
  readonly role: EdgeBandRole;
}

/** Explicit banding per physical edge in the board's `(u, v)` flat frame. Absent edges are unbanded. */
export type EdgeBandMap = Readonly<Partial<Record<EdgeSide, EdgeBandSpec>>>;

const AX_NAME: readonly Axis3[] = ['x', 'y', 'z'];

/** The local `(u, v, thin)` axis indices of a board, matching `flatFrame` without circular imports. */
export function boardAxes(b: Pick<Board, 'x0' | 'x1' | 'y0' | 'y1' | 'z0' | 'z1' | 'cut' | 'form' | 'outline'>): {
  readonly along: 0 | 1 | 2;
  readonly across: 0 | 1 | 2;
  readonly thin: 0 | 1 | 2;
} {
  const extent = [b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0];
  const thin: 0 | 1 | 2 = b.form ? 1 : b.outline && Math.abs(extent[2]! - b.cut.thickness) < .05
    ? 2
    : ([0, 1, 2] as const).reduce((best, a) => (extent[a]! < extent[best]! ? a : best), 0 as 0 | 1 | 2);
  const others = ([0, 1, 2] as const).filter(a => a !== thin);
  const along = b.form
    ? (others.find(a => a !== 2) ?? others[0]!)
    : others.reduce((best, a) =>
        Math.abs(extent[a]! - b.cut.length) < Math.abs(extent[best]! - b.cut.length) ? a : best,
      others[0]!);
  const across = others.find(a => a !== along)!;
  return { along, across, thin };
}

/** Build an explicit `EdgeBandMap` from a board's legacy banding code (`L1`, `L2 W2`, `L1 W2`, `—`).
 *  Long edges run along `u` (so they sit at `v1` front/top first, then `v0` rear/bottom).
 *  Short edges run along `v` (so they sit at `u1` then `u0`). */
export function bandingFromCode(code: string, thicknessMm = 0, decorId?: string): EdgeBandMap {
  const longMatch = /L(\d)/.exec(code), shortMatch = /W(\d)/.exec(code);
  const longCount = longMatch ? Number(longMatch[1]) : 0;
  const shortCount = shortMatch ? Number(shortMatch[1]) : 0;
  const makeSpec = (): EdgeBandSpec => ({
    thicknessMm,
    preMillMm: 0,
    ...(decorId ? { decorId } : {}),
    role: 'exposed',
  });
  const map: Partial<Record<EdgeSide, EdgeBandSpec>> = {};
  if (longCount >= 1) map.v1 = makeSpec();
  if (longCount >= 2) map.v0 = makeSpec();
  if (shortCount >= 1) map.u1 = makeSpec();
  if (shortCount >= 2) map.u0 = makeSpec();
  return map;
}

/** Format an `EdgeBandMap` back into the workshop's short summary code (`L1`, `L1 W2`, `L2 W2`, `—`). */
export function edgeCodeFromBanding(banding: EdgeBandMap): string {
  const longCount = (banding.v1 ? 1 : 0) + (banding.v0 ? 1 : 0);
  const shortCount = (banding.u1 ? 1 : 0) + (banding.u0 ? 1 : 0);
  if (!longCount && !shortCount) return '—';
  const parts: string[] = [];
  if (longCount) parts.push(`L${longCount}`);
  if (shortCount) parts.push(`W${shortCount}`);
  return parts.join(' ');
}

/** Resolve the authoritative edge-band map for a board, hydrating catalog tape thickness from `decorId` when a spec's
 *  thickness is unset (`0`), or applying an explicit flat override (`number`) or role-based `EdgeBandPolicy`. A board
 *  with rounded corners (`contour`) takes no pre-milling on any edge. */
export function resolveBanding(
  studioCtx: StudioContext,
  board: Pick<Board, 'edges' | 'banding' | 'decorId'> & { readonly stock?: Board['stock'] | undefined; readonly contour?: Board['contour'] }, decorId?: string,
  overrideOrPolicy?: number | EdgeBandPolicy,
): EdgeBandMap {
  const effectiveDecor = decorId ?? board.decorId;
  const catalogMm = effectiveDecor ? (findDecor(studioCtx, effectiveDecor)?.edgeBand.thicknessMm ?? 0) : 0;
  const raw = board.banding ?? bandingFromCode(board.edges, catalogMm, effectiveDecor);
  const flatOverride = typeof overrideOrPolicy === 'number' ? overrideOrPolicy : undefined;
  const policy = typeof overrideOrPolicy === 'object' ? overrideOrPolicy : undefined;
  const isFront = board.stock === 'front' || board.stock === 'door';
  const out: Partial<Record<EdgeSide, EdgeBandSpec>> = {};
  for (const side of ['u0', 'u1', 'v0', 'v1'] as const) {
    const spec = raw[side];
    if (!spec) continue;
    const policyMm = policy
      ? (spec.role === 'seal' ? (policy.sealMm ?? policy.carcassMm) : (isFront ? policy.frontMm : policy.carcassMm))
      : undefined;
    const thicknessMm = flatOverride !== undefined
      ? flatOverride
      // A piece's own tape on an edge (drawings/edge-tape.ts) is what was ordered: a job's usual one is for the others.
      : policyMm !== undefined && !ownTape(board.banding?.[side])
        ? policyMm
        : (spec.thicknessMm > 0 ? spec.thicknessMm : catalogMm);
    // A part with rounded corners is banded on a contour edgebander, which does not pre-mill: its straight edges are cut
    // back by the whole tape, as its curves are (part-program.ts), so the two meet without a step.
    const preMillMm = board.contour?.corners.length ? 0 : policy?.preMillMm !== undefined ? policy.preMillMm : spec.preMillMm;
    out[side] = {
      ...spec,
      thicknessMm,
      preMillMm,
      decorId: spec.decorId ?? effectiveDecor,
    };
  }
  return out;
}

/** A tape the piece sets on this edge itself, mm; none where the edge has its material's (0: `resolveBanding` fills it in). */
export const ownTape = (s: EdgeBandSpec | undefined): number | undefined => s && s.thicknessMm > 0 ? s.thicknessMm : undefined;

/** A board's edges as a list writes them: how many are taped (L1 W2), and the piece's own tape on those that have it: after
 * a comma where every one has, else the sides that do ("L2 W2, 2 mm", "L1 W2, W 2 mm"). */
export function edgesSaid(b: { readonly edges: string; readonly banding?: EdgeBandMap | undefined }): string {
  const own = (['v1', 'v0', 'u1', 'u0'] as const).filter(side => b.banding?.[side]).map(side => ({ way: side.startsWith('v') ? 'L' : 'W', mm: ownTape(b.banding![side]) }));
  if (!own.some(o => o.mm)) return b.edges;
  const one = new Set(own.map(o => o.mm)).size === 1, thick = own.filter(o => o.mm), ways = [...new Set(thick.map(o => o.way))].join(' ');
  return `${b.edges}, ${one ? '' : ways + ' '}${thick[0]!.mm} mm`;
}

/** Map a board's banded `EdgeSide`s (`u0..v1`) into `faceOutline(b, thin)`'s `[a, c]` axis sides (`a0..b1`).
 *  Uses the board's actual grain/across axes instead of comparing geometric spans, so narrow shelves always
 *  map their front edge (`v1`) to the front face side rather than a carcass-touching side edge. */
export function bandedFaceSides(b: Board): Set<FaceEdgeSide> {
  const banding = b.banding ?? bandingFromCode(b.edges);
  const { along, across, thin } = boardAxes(b);
  const [a, c] = faceOutline({ ...b, contour: undefined }, AX_NAME[thin]!).axes;
  const alongIsA = AX_NAME[along] === a;
  const acrossIsA = AX_NAME[across] === a;
  const out = new Set<FaceEdgeSide>();
  const add = (side: EdgeSide, faceSide: FaceEdgeSide) => {
    if (banding[side]) out.add(faceSide);
  };
  if (alongIsA) {
    add('u0', 'a0');
    add('u1', 'a1');
  } else if (AX_NAME[along] === c) {
    add('u0', 'b0');
    add('u1', 'b1');
  }
  if (acrossIsA) {
    add('v0', 'a0');
    add('v1', 'a1');
  } else if (AX_NAME[across] === c) {
    add('v0', 'b0');
    add('v1', 'b1');
  }
  return out;
}

/** Per-side deduction in millimetres (tape thickness removed to obtain pre-edge cut size). */
export interface EdgeDeductionsMm {
  readonly u0: number;
  readonly u1: number;
  readonly v0: number;
  readonly v1: number;
  /** Net cut length deduction (`u0 + u1`), mm. */
  readonly length: number;
  /** Net cut width deduction (`v0 + v1`), mm. */
  readonly width: number;
}

/** Compute exact signed per-edge cutting deductions in millimetres from an `EdgeBandMap`.
 *  Formula: `deduction = thicknessMm - preMillMm`, so `cut = finished - deduction = finished - tape + preMill`.
 *  When `preMillMm > thicknessMm` (e.g. 0.4 mm PVC tape on a 1.0 mm pre-milling edgebander), the deduction is negative
 *  (`-0.6 mm`), causing the panel saw to cut oversize so pre-milling + taping lands on the exact finished dimension. */
export function edgeDeductionsMm(banding: EdgeBandMap): EdgeDeductionsMm {
  const net = (s?: EdgeBandSpec) => (s ? s.thicknessMm - s.preMillMm : 0);
  const u0 = net(banding.u0), u1 = net(banding.u1), v0 = net(banding.v0), v1 = net(banding.v1);
  const exact = (v: number) => Number(v.toPrecision(12));
  return { u0: exact(u0), u1: exact(u1), v0: exact(v0), v1: exact(v1), length: exact(u0 + u1), width: exact(v0 + v1) };
}

/** Compute cut size (cm) after per-edge banding deductions. */
export function cutSizeFromBanding(
  finished: { readonly length: number; readonly width: number; readonly thickness: number },
  banding: EdgeBandMap,
): { readonly length: number; readonly width: number; readonly thickness: number } {
  const d = edgeDeductionsMm(banding);
  const exact = (cm: number) => Number(cm.toPrecision(14));
  return {
    length: exact(finished.length - d.length / 10),
    width: exact(finished.width - d.width / 10),
    thickness: finished.thickness,
  };
}

/** Compact 4-edge diagram string for shop labels and CutRite/Ardis saw CSVs, ordered Front/Back/Left/Right (`v1/v0/u0/u1`).
 *  Example: `"1.0 / - / - / -"` for a front-banded shelf, `"2.0 / 2.0 / 2.0 / 2.0"` for a 4-side door. */
export function edgeMapTag(banding: EdgeBandMap): string {
  const cell = (s?: EdgeBandSpec) => (!s ? '-' : s.thicknessMm > 0 ? String(Number(s.thicknessMm.toFixed(1))) : 'B');
  return `${cell(banding.v1)} / ${cell(banding.v0)} / ${cell(banding.u0)} / ${cell(banding.u1)}`;
}
