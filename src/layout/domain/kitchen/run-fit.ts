import { shareMillimetres, toMm } from '../../../basics/domain/geometry/millimetres';

/**
 * Fitting a run to its wall: the run is one item with one length, and the cabinets share what the length changes by.
 * A person never sets them one by one. Pure and in centimetres along the run (left to right); nothing is built here,
 * so it can be worked out while a length is typed.
 */

/** One piece of the kitchen along the wall: its sides along the run, the widths it may take, and whether it keeps its
 * width (an appliance's housing, the cabinet under a sink). `row`: it stands in the floor row, the run itself; the
 * others (wall cabinets, a sink or a hob on the worktop) follow what stands under them. */
export interface RunFitPiece {
  readonly id: number | string;
  readonly from: number;
  readonly to: number;
  readonly range: readonly [number, number];
  readonly fixed: boolean;
  readonly row: boolean;
}

export interface FittedPiece { readonly id: number | string; readonly from: number; readonly to: number }

export type RunFit =
  | { readonly ok: true; readonly pieces: readonly FittedPiece[]; /** Pieces that take another width. */ readonly resized: number }
  /** The lengths the run can be, its cabinets at their narrowest and widest. */
  | { readonly ok: false; readonly least: number; readonly most: number };

const cm = (mm: number) => mm / 10;

/** The widths the open cabinets take to add up to `total`: shared in whole millimetres in proportion to the width each
 * has, then moved off any cabinet past its own limits onto the others. Null where their limits cannot make it. */
function shareWidths(total: number, pieces: readonly RunFitPiece[]): number[] | null {
  const out = pieces.map(p => p.to - p.from);
  let open = pieces.map((_, i) => i), left = total;
  for (let pass = 0; pass <= pieces.length && open.length; pass++) {
    const parts = shareMillimetres(toMm(left), open.map(i => pieces[i]!.to - pieces[i]!.from)).map(cm);
    const past = open.filter((i, k) => parts[k]! < pieces[i]!.range[0] - 1e-6 || parts[k]! > pieces[i]!.range[1] + 1e-6);
    if (!past.length) { open.forEach((i, k) => { out[i] = parts[k]!; }); return out; }
    for (const i of past) {
      const w = Math.min(pieces[i]!.range[1], Math.max(pieces[i]!.range[0], parts[open.indexOf(i)]!));
      out[i] = w; left -= w;
    }
    open = open.filter(i => !past.includes(i));
  }
  return Math.abs(left) < .05 ? out : null;
}

/**
 * The kitchen with its floor row `left` cm longer at its left end and `right` cm longer at its right (negative: shorter).
 * Cabinets that keep their width move; the others share the change. The joints between cabinets stay as they are.
 * What does not stand in the row keeps its place over the row: a wall cabinet as wide as the cabinet under it stays so.
 */
export function fitRun(pieces: readonly RunFitPiece[], left: number, right: number): RunFit {
  const row = pieces.filter(p => p.row).sort((a, b) => a.from - b.from);
  const width = (p: RunFitPiece) => p.to - p.from, sum = (list: readonly RunFitPiece[], of: (p: RunFitPiece) => number) => list.reduce((n, p) => n + of(p), 0);
  const length = row.length ? row[row.length - 1]!.to - row[0]!.from : 0;
  const open = row.filter(p => !p.fixed && p.range[1] > p.range[0]), held = sum(row, width) - sum(open, width);
  const joints = length - sum(row, width);
  const least = joints + held + sum(open, p => p.range[0]), most = joints + held + sum(open, p => p.range[1]);
  const widths = open.length ? shareWidths(sum(open, width) + left + right, open) : Math.abs(left + right) < .05 ? [] : null;
  if (!row.length || !widths) return { ok: false, least, most };
  // The row as it now stands: each cabinet after the one before it, the joint between them kept.
  const next = new Map<RunFitPiece, { from: number; to: number }>();
  let at = row[0]!.from - left;
  row.forEach((p, i) => {
    const w = open.includes(p) ? widths[open.indexOf(p)]! : width(p);
    next.set(p, { from: at, to: at + w });
    at += w + (i + 1 < row.length ? row[i + 1]!.from - p.to : 0);
  });
  /** Where a point along the old row stands along the new one: inside a cabinet it keeps its share of the width. */
  const moved = (x: number) => {
    const first = row[0]!, last = row[row.length - 1]!;
    if (x <= first.from) return x + next.get(first)!.from - first.from;
    if (x >= last.to) return x + next.get(last)!.to - last.to;
    for (const p of row) {
      const n = next.get(p)!;
      if (x <= p.to) return x < p.from ? x + n.from - p.from : n.from + (x - p.from) * (n.to - n.from) / width(p);
    }
    return x;
  };
  const tenth = (v: number) => Math.round(v * 10) / 10;
  const out = pieces.map(p => {
    const n = next.get(p);
    if (n) return { id: p.id, from: n.from, to: n.to };
    const from = moved(p.from), to = moved(p.to);
    // A sink, a hob or a hood keeps its width, in the middle of where it stood.
    const w = p.fixed ? width(p) : Math.min(p.range[1], Math.max(p.range[0], tenth(to - from)));
    const middle = Math.abs(w - (to - from)) < 1e-6 ? null : (from + to) / 2;
    return middle === null ? { id: p.id, from, to } : { id: p.id, from: middle - w / 2, to: middle + w / 2 };
  });
  const resized = pieces.filter((p, i) => Math.abs(out[i]!.to - out[i]!.from - width(p)) > .04).length;
  return { ok: true, pieces: out, resized };
}
