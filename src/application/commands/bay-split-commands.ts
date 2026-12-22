import type { EditorState } from '../projects/editor-scene';
import type { EditorDivider, EditorItem } from '../../domain/wardrobe/editor-design';
import type { CommandEffects } from './command-effects';
import { WardrobePlanner } from '../../domain/planner/wardrobe-planner.js';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import { toMm } from '../../domain/geometry/millimetres';
import { wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import { fitting } from '../../domain/wardrobe/fittings';
import { carriedCableHoles, setCableHoles } from '../../domain/wardrobe/cable-hole';
import { openFloorsSplit, setOpenFloors } from '../../domain/wardrobe/open-floor';
import { leavesOfSplitBay } from '../../domain/wardrobe/fronts-kept';
import { sectionWidths } from '../../domain/wardrobe/shape/wardrobe-shape';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

/**
 * Splitting a bay as a carpenter does: a partition goes in under the middle, and the bay's layout stays on both sides.
 * A fitting or a loose shelf across the whole bay (a shelf, a rail) becomes one in each half at the same height; a
 * narrower fitting stays in the half it stands in. Doors stay where they hang: a pair becomes one door on each half. The
 * Sections control (layout-commands.ts) keeps every fitting whole on one side instead, so it refuses a bay of full-width
 * shelves; this is the split the engine's "Split the bay" fix makes.
 *
 * Detached first: the split is planned on a copy and checked with the editor's own geometry (every fitting inside its
 * bay, nothing overlapping, under the top) before it is committed as one undo step.
 */

/** Bays a wardrobe may have (as the Sections control allows). */
const MAX_BAYS = 6;
/** Within this, a fitting is as wide as its bay. Centimetres. */
const WHOLE = .05;

export type BaySplitPlan = { readonly ok: true; readonly state: EditorState } | { readonly ok: false; readonly reason: string };

const nameOf = (it: EditorItem) => fitting(it.k)?.name ?? it.k;

type BaySplitEffects = Required<Pick<CommandEffects, 'checkpoint' | 'changed' | 'report' | 'requestUndo'>>;

/** The loose boards of bay `i` once a partition with faces at `x0` and `x1` parts it: a shelf across it goes on in both
 * halves at its height, any other stays in its half. Nothing when one stands where the partition goes. */
function boardsOfSplitBay(dividers: readonly EditorDivider[], i: number, x0: number, x1: number, bw: number): EditorDivider[] | null {
  const result: EditorDivider[] = [];
  for (const d of dividers) {
    if (d.i !== i) { result.push(structuredClone(d.i > i ? { ...d, i: d.i + 1 } : d)); continue; }
    const from = d.orientation === 'vertical' ? d.x! : d.x0 ?? 0, to = d.orientation === 'vertical' ? d.x! : d.x1 ?? bw;
    if (d.orientation === 'vertical' && from > x0 - (x1 - x0) / 2 && from < x1 + (x1 - x0) / 2) return null;
    for (const half of [0, 1]) {
      const low = half ? x1 : 0, high = half ? bw : x0, a = Math.max(low, from), b = Math.min(high, to);
      if (d.orientation === 'vertical' ? from < low || from > high : b - a < WHOLE) continue;
      const { id: _id, area, ...own } = structuredClone(d), within = area && { ...area, x0: Math.max(low, area.x0) - low, x1: Math.min(high, area.x1) - low };
      result.push({ ...own, i: i + half, ...(d.orientation === 'vertical' ? { x: from - low } : { x0: a - low, x1: b - low }), ...(within ? { area: within } : {}) });
    }
  }
  return result;
}

/** Plans a bay split for one studio: the board its carcass is made of. */
export function createBaySplitPlan({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createBaySplitPlan');
  /** The bay `state.sel` split in two, or why it cannot be: under its middle, or with the partition's centre at `at` (from
   * the bay's left inside face) and the loose boards carried on in both halves. Never changes `state`. */
  return function planBaySplit(state: EditorState, at?: number): BaySplitPlan {
    const i = state.sel, items = state.secs[i] ?? [];
    if (i < 0 || i >= state.n) return { ok: false, reason: 'Select a bay to split' };
    if (state.n >= MAX_BAYS) return { ok: false, reason: 'A piece has at most ' + MAX_BAYS + ' bays' };
    const stock = wardrobePanelThickness(studioCtx, state), widths = sectionWidths(studioCtx, state), bw = widths[i]!, inner = toMm(bw - stock);
    const across = ({ orientation, x0, x1 }: EditorDivider) => orientation === 'horizontal' && x0! <= WHOLE && x1! >= bw - WHOLE;
    if (at === undefined && state.dividers.some(d => d.i === i && !across(d))) return { ok: false, reason: 'Remove the dividers in this bay first, then split it' };
    const first = at === undefined ? Math.floor(inner / 2) : toMm(at - stock / 2), left = first / 10, right = (inner - first) / 10;
    const boards = boardsOfSplitBay(state.dividers, i, left, left + stock, bw);
    if (!boards) return { ok: false, reason: 'A divider is in the way here.' };
    const halves: [EditorItem[], EditorItem[]] = [[], []], layout = WardrobePlanner.layoutSection(items, bw);
    for (let j = 0; j < items.length; j++) {
      const it = items[j]!, pos = layout[j]!, min = fitting(it.k)?.fits.minWidth ?? 0, pinned = { ...structuredClone(it), y: pos.y0 };
      delete pinned.id;
      if (pos.w >= bw - WHOLE) {
        if (min > Math.min(left, right) + .01) return { ok: false, reason: nameOf(it) + ' needs ' + min + ' cm; each half would be ' + Math.min(left, right) + ' cm' };
        const { x: _x, w: _w, ax: _ax, ...whole } = pinned;
        halves[0].push({ ...whole }); halves[1].push({ ...whole });
        continue;
      }
      const side = pos.x0 + pos.w / 2 < left + stock / 2 ? 0 : 1, room = side ? right : left;
      if (pos.w > room + .01) return { ok: false, reason: nameOf(it) + ' is ' + Math.round(pos.w * 10) / 10 + ' cm wide; a half is ' + room + ' cm' };
      const x = side ? Math.max(0, pos.x0 - left - stock) : Math.min(pos.x0, left - pos.w);
      halves[side].push({ ...pinned, x: Math.min(x, room - pos.w), w: pos.w });
    }
    const nextWidths = [...widths.slice(0, i), left, right, ...widths.slice(i + 1)];
    const candidate: EditorState = { ...structuredClone(state), n: state.n + 1,
      wt: nextWidths.concat(Array(MAX_BAYS).fill(100)).slice(0, MAX_BAYS),
      secs: [...state.secs.slice(0, i), ...halves, ...state.secs.slice(i + 1)].map(s => structuredClone(s ?? [])).concat([[], [], [], [], [], []]).slice(0, MAX_BAYS),
      dividers: boards,
      sel: i, item: -1, divider: -1, space: null, proposal: null };
    setOpenFloors(candidate, openFloorsSplit(state, i));
    setCableHoles(candidate, carriedCableHoles(state, widths, nextWidths, stock));
    if (state.fronts?.leaves) candidate.fronts = { ...candidate.fronts, leaves: leavesOfSplitBay(studioCtx, state, candidate, i) };
    const geometry = createWardrobeGeometry(studioCtx, () => candidate);
    for (let k = 0; k < candidate.n; k++) if (!geometry.sectionLayoutValid(k)) return { ok: false, reason: 'The fittings would not fit the bays once split' };
    if (!candidate.dividers.every((d, k) => geometry.dividerValid(d, k))) return { ok: false, reason: 'The dividers would not fit the bays once split' };
    return { ok: true, state: candidate };
  };
}

export function createBaySplitCommands({ studioCtx, getDesign, effects }: { readonly studioCtx: StudioContext; getDesign: () => EditorState; effects: BaySplitEffects }) {
  requireStudioCtx(studioCtx, 'createBaySplitCommands');
  const planBaySplit = createBaySplitPlan({ studioCtx });
  /** Splits the selected bay, keeping its layout on both sides; reports why when it cannot. */
  function splitBay(): boolean {
    const plan = planBaySplit(getDesign());
    if ('reason' in plan) { effects.report(plan.reason); return false; }
    effects.checkpoint();
    Object.assign(getDesign(), plan.state);
    setCableHoles(getDesign(), plan.state.cableHoles);
    effects.changed();
    return true;
  }
  return { splitBay };
}
