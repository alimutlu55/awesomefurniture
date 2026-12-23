/**
 * Sliding doors and what is behind them: which spaces a person reaches with the doors open, whether each drawer and
 * pull-out opens all the way, and what to change when one does not.
 *
 * The leaves keep their order on their own track and cannot pass each other there; on different tracks they pass. So any
 * position of the doors is, on each track, some leaves pushed to the left end and the rest to the right: the gap left on
 * that track runs between them. A space is open where the gaps of every track meet. `clearGaps` lists every such
 * opening; a pull-out opens all the way only if one of them is as wide as its front (with SLIDE_CLEARANCE each side, so
 * neither a leaf's edge nor an aluminium handle profile catches it).
 *
 * A gear whose bottom track (or top-hung guide) stands on the base asks a front coming out to pass over it: its lower
 * edge has to clear the track's top. The gears in the registry are let into the base flush, so nothing is caught.
 *
 * Centimetres, x from the piece's left face. Pure: a design in, data out.
 */
import { createWardrobeGeometry } from '../wardrobe-geometry.js';
import { interiorFloorOf, wardrobePanelThickness } from '../../wardrobe/carcass';
import { innerFrontFit } from '../../wardrobe/front-values';
import { fitting, hasTrait } from '../../../../design/domain/wardrobe/fittings';
import { fittingDepthOf } from '../../wardrobe/door-fit';
import type { EditorDesign } from '../../../../design/domain/wardrobe/editor-design';
import { slides, slidingDepth, slidingLeafCounts, slidingLeaves, slidingSetup, slidingSpan, type SlidingLeaf } from '../../wardrobe/sliding-doors';

import type { StudioContext } from '../../../../catalogue/domain/studio-context';
/** How far a pull-out's front keeps clear of a leaf's edge (or its handle profile) either side as it comes out. */
export const SLIDE_CLEARANCE = .3;
/** How far a pull-out's front keeps above the bottom track as it passes over it. */
export const TRACK_CLEARANCE = .3;

/** One way the doors can stand: its opening, and how many leaves of each track are pushed to the left. */
export interface ClearGap { readonly x0: number; readonly x1: number; readonly left: readonly number[] }

/** Every opening the leaves can leave, widest first. `span` is the leaves' run; `inner` the carcass between its sides: an
 * opening at an end, with no leaf left there, runs on to the side. */
export function clearGaps(leaves: readonly SlidingLeaf[], span: { x0: number; x1: number }, inner = span): ClearGap[] {
  const tracks = [...new Set(leaves.map(l => l.track))].sort((a, b) => a - b);
  const on = tracks.map(t => leaves.filter(l => l.track === t).map(l => l.x1 - l.x0));
  const out: ClearGap[] = [];
  const walk = (t: number, left: number[]) => {
    if (t === tracks.length) {
      let x0 = inner.x0, x1 = inner.x1;
      left.forEach((k, i) => {
        const widths = on[i]!, sum = (a: readonly number[]) => a.reduce((s, v) => s + v, 0);
        if (k > 0) x0 = Math.max(x0, span.x0 + sum(widths.slice(0, k)));
        if (k < widths.length) x1 = Math.min(x1, span.x1 - sum(widths.slice(k)));
      });
      if (x1 - x0 > 1e-6) out.push({ x0, x1, left: [...left] });
      return;
    }
    for (let k = 0; k <= on[t]!.length; k++) walk(t + 1, [...left, k]);
  };
  walk(0, []);
  return out.sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0));
}

/** How much of `x0..x1` the leaves always cover: its width less the most of it any opening leaves clear, and on which
 * side what stays covered is, for the opening that leaves the most clear (and of those the least to move). */
export function blockedBy(gaps: readonly ClearGap[], x0: number, x1: number): { blocked: number; left: number; right: number; gap: ClearGap | undefined } {
  let best: { clear: number; left: number; right: number; gap: ClearGap | undefined } = { clear: 0, left: x1 - x0, right: 0, gap: undefined };
  for (const g of gaps) {
    const clear = Math.max(0, Math.min(x1, g.x1) - Math.max(x0, g.x0)), left = Math.max(0, g.x0 - x0), right = Math.max(0, x1 - g.x1);
    if (clear > best.clear + 1e-6 || (Math.abs(clear - best.clear) <= 1e-6 && Math.max(left, right) < Math.max(best.left, best.right))) best = { clear, left, right, gap: g };
  }
  return { blocked: Math.max(0, x1 - x0 - best.clear), left: best.left, right: best.right, gap: best.gap };
}

/** A drawer or other pull-out behind sliding doors: where its front is, how much of it the leaves always cover (and on
 * which side), whether it opens all the way, and how far its front's lower edge sits below the bottom track's top. */
export interface PulloutAccess {
  readonly bay: number; readonly item: number; readonly kind: string; readonly name: string;
  readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number;
  readonly blocked: number; readonly left: number; readonly right: number;
  readonly overTrack: number;
  readonly opens: boolean;
}
/** A bay: how much of its width a person reaches at once with the doors open, and whether that is all of it. */
export interface BayAccess { readonly bay: number; readonly x0: number; readonly x1: number; readonly reach: number; readonly full: boolean }
export interface SlidingAccess {
  readonly leaves: readonly SlidingLeaf[];
  readonly gaps: readonly ClearGap[];
  readonly bays: readonly BayAccess[];
  readonly pullouts: readonly PulloutAccess[];
  /** Depth the tracks take from the front, and the depth left for fittings behind them. */
  readonly trackDepth: number;
  readonly fittingDepth: number;
  /** The widest opening, and how much of the front that is. */
  readonly widest: number;
}

const editing = (design: EditorDesign) => ({ ...design, sel: 0, item: -1, divider: -1, space: null });

/** What is reached behind a design's sliding doors; null when its doors do not slide. */
export function slidingAccess(studioCtx: StudioContext, design: EditorDesign): SlidingAccess | null {
  if (!slides(design)) return null;
  const stock = wardrobePanelThickness(studioCtx, design);
  const leaves = slidingLeaves(studioCtx, design), span = slidingSpan(studioCtx, design), inner = { x0: stock, x1: design.w - stock }, gaps = clearGaps(leaves, span, inner);
  const geometry = createWardrobeGeometry(studioCtx, () => editing(design)), widths = geometry.widths(), setup = slidingSetup(studioCtx, design);
  // A track let in flush (floor 0) has nothing a front could catch on; one standing on the base does.
  const trackTop = setup.system.floor > 0 ? interiorFloorOf(studioCtx, design) + setup.system.floor : -Infinity;
  const bays: BayAccess[] = [], pullouts: PulloutAccess[] = [], fit = innerFrontFit(design);
  let bayL = stock;
  widths.forEach((sw, i) => {
    const reach = sw - blockedBy(gaps, bayL, bayL + sw).blocked;
    bays.push({ bay: i, x0: bayL, x1: bayL + sw, reach, full: reach >= sw - .1 });
    geometry.computeLayout(i).forEach((pos, j) => {
      const it = design.secs[i]![j]!;
      if (!hasTrait(it.k, 'pullout')) return;
      // The front as it comes out (a drawer's own front stops a little inside its space), and the clearance either side.
      const fx0 = bayL + pos.off + fit.side, fx1 = bayL + pos.off + pos.w - fit.side;
      const b = blockedBy(gaps, Math.max(inner.x0, fx0 - SLIDE_CLEARANCE), Math.min(inner.x1, fx1 + SLIDE_CLEARANCE));
      const bottom = pos.y0 + (fitting(it.k)?.innerFront ? fit.reveal / 2 : 0), overTrack = Math.max(0, trackTop + TRACK_CLEARANCE - bottom);
      pullouts.push({ bay: i, item: j, kind: it.k, name: fitting(it.k)?.name ?? it.k, x0: fx0, x1: fx1, y0: pos.y0, y1: pos.y1,
        blocked: b.blocked, left: b.left, right: b.right, overTrack, opens: b.blocked < .05 && overTrack < .05 });
    });
    bayL += sw + stock;
  });
  const widest = gaps[0] ? gaps[0].x1 - gaps[0].x0 : 0;
  return { leaves, gaps, bays, pullouts, trackDepth: slidingDepth(studioCtx, design), fittingDepth: fittingDepthOf(studioCtx, design).depth, widest };
}

/** A change that frees a pull-out behind sliding doors, as data the editor turns into a command. */
export type SlidingRemedy =
  /** New bay widths (cm, left to right): a partition moved, or a bay moved along the front. */
  | { readonly kind: 'bay-widths'; readonly widths: readonly number[]; readonly label: string }
  /** Another leaf count. */
  | { readonly kind: 'leaves'; readonly leaves: number; readonly label: string }
  /** The pull-out raised by `by` cm in its space. */
  | { readonly kind: 'raise'; readonly bay: number; readonly item: number; readonly by: number; readonly label: string };

/** Whole millimetres, rounded up, and one more so the clearance holds after rounding. Centimetres in and out. */
const upMm = (cm: number) => (Math.ceil(cm * 10 - 1e-6) + 1) / 10;
const mmText = (cm: number) => Math.round(cm * 10) + ' mm';

/** Whether a design with these bay widths still holds every fitting of each bay (each at least its narrowest). */
function widthsHold(design: EditorDesign, widths: readonly number[]): boolean {
  return widths.every((w, i) => w >= 25 - 1e-6 && (design.secs[i] ?? []).every(it => w >= (fitting(it.k)?.fits.minWidth ?? 25) - 1e-6));
}
/** The design with these bay widths. */
const withWidths = (design: EditorDesign, widths: readonly number[]): EditorDesign => ({ ...design, wt: [...widths, ...design.wt.slice(widths.length)] });

/** The changes that let pull-out `p` open all the way without closing off another one, best first: a partition moved
 * off the leaves' overlap, the whole bay moved along the front, another leaf count, or the pull-out raised over the
 * bottom track. Each is checked on the changed design. */
export function slidingRemedies(studioCtx: StudioContext, design: EditorDesign, p: PulloutAccess): SlidingRemedy[] {
  const before = slidingAccess(studioCtx, design);
  if (!before) return [];
  // Counted by the leaves alone: raising a pull-out over the track is a remedy of its own.
  const stuck = (a: SlidingAccess | null) => a ? a.pullouts.filter(q => q.blocked >= .05).length : 0, now = stuck(before);
  const frees = (studioCtx: StudioContext, next: EditorDesign) => {
    const after = slidingAccess(studioCtx, next), q = after?.pullouts.find(r => r.bay === p.bay && r.item === p.item);
    return !!q && q.blocked < .05 && stuck(after) < now;
  };
  const out: SlidingRemedy[] = [], widths = createWardrobeGeometry(studioCtx, () => editing(design)).widths(), n = widths.length;
  if (p.blocked >= .05) {
    const tryWidths = (raw: number[], label: string) => {
      const next = raw.map(v => Math.round(v * 100) / 100);
      if (widthsHold(design, next) && frees(studioCtx, withWidths(design, next))) out.push({ kind: 'bay-widths', widths: next, label });
    };
    // The leaves cover its left edge: the partition on its left moves right (the bay narrows), or the whole bay does.
    if (p.left > 0 && p.bay > 0) {
      const by = upMm(p.left), a = [...widths], b = [...widths];
      a[p.bay - 1]! += by; a[p.bay]! -= by;
      tryWidths(a, `Move the partition on its left ${mmText(by)} right`);
      if (p.bay < n - 1) { b[p.bay - 1]! += by; b[p.bay + 1]! -= by; tryWidths(b, `Move the whole bay ${mmText(by)} right`); }
    }
    // Its right edge: the partition on its right moves left, or the whole bay does.
    if (p.right > 0 && p.bay < n - 1) {
      const by = upMm(p.right), a = [...widths], b = [...widths];
      a[p.bay + 1]! += by; a[p.bay]! -= by;
      tryWidths(a, `Move the partition on its right ${mmText(by)} left`);
      if (p.bay > 0) { b[p.bay + 1]! += by; b[p.bay - 1]! -= by; tryWidths(b, `Move the whole bay ${mmText(by)} left`); }
    }
    // Both edges: the partitions either side move in, so the bay narrows to the opening.
    if (p.left > 0 && p.right > 0 && p.bay > 0 && p.bay < n - 1) {
      const l = upMm(p.left), r = upMm(p.right), a = [...widths];
      a[p.bay - 1]! += l; a[p.bay + 1]! += r; a[p.bay]! -= l + r;
      tryWidths(a, `Move the partitions in (${mmText(l)} from the left, ${mmText(r)} from the right)`);
    }
    // Another leaf count, the nearest first.
    const current = slidingSetup(studioCtx, design).leaves;
    for (const leaves of slidingLeafCounts(studioCtx, design).filter(c => c !== current).sort((a, b) => Math.abs(a - current) - Math.abs(b - current))) {
      if (frees(studioCtx, { ...design, fronts: { ...design.fronts, sliding: { ...design.fronts?.sliding, leaves, ...(leaves !== 3 ? { tracks: 2 as const } : {}) } } })) {
        out.push({ kind: 'leaves', leaves, label: `Use ${leaves} leaves` });
        break;
      }
    }
  }
  if (p.overTrack >= .05) {
    const by = Math.ceil(p.overTrack * 2 - 1e-6) / 2, next = structuredClone(design), it = next.secs[p.bay]![p.item]!;
    const geometry = createWardrobeGeometry(studioCtx, () => editing(next)), pos = geometry.computeLayout(p.bay)[p.item];
    if (pos) {
      it.y = pos.relY0 + by;
      if (geometry.sectionLayoutValid(p.bay)) out.push({ kind: 'raise', bay: p.bay, item: p.item, by, label: `Raise it ${mmText(by)} over the track` });
    }
  }
  return out;
}

/** What to tell a person about a pull-out that does not open all the way, in a sentence: how much of it the doors cover
 * and on which side, or how far its front would catch the bottom track. */
export function pulloutNotice(p: PulloutAccess): string {
  const name = p.name.toLowerCase();
  if (p.blocked >= .05) {
    const side = p.left >= .05 && p.right >= .05 ? 'both sides' : p.left >= .05 ? 'its left side' : 'its right side';
    return `The sliding door stays ${mmText(p.blocked)} in front of this ${name} (${side}): it cannot open all the way.`;
  }
  return `This ${name}'s front would catch the bottom track by ${mmText(p.overTrack)} as it comes out.`;
}
