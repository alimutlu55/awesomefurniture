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
import { leafKey, type LeafSettings, parseLeafKey } from '../../domain/wardrobe/front-styles';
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

/** The doors' own settings (front-styles.ts `leaves`) once bay `i` is two: the bays after it are one further along; the
 * leaves over it are shared by its halves, so a pair is one door on each, meeting in the middle as the pair did; and a
 * door carried over it from the bay before is carried on over both halves. */
function splitLeaves(leaves: Readonly<Record<string, LeafSettings>>, i: number): Record<string, LeafSettings> {
  const out: Record<string, LeafSettings> = {};
  /** The leaves each half keeps of an opening's `count`; one door is one on each. */
  const share = (count: number) => count < 2 ? [count, count] : [Math.ceil(count / 2), Math.floor(count / 2)];
  for (const [key, set] of Object.entries(structuredClone(leaves))) {
    const at = parseLeafKey(key);
    if (!at || at.bay !== i) { out[at && at.bay > i ? leafKey(at.bay + 1, at.row, at.leaf) : key] = set; continue; }
    const count = leaves[leafKey(i, at.row)]?.leaves, inLeft = share(count ?? 2)[0]!;
    if (at.leaf !== undefined) out[at.leaf < inLeft ? leafKey(i, at.row, at.leaf) : leafKey(i + 1, at.row, at.leaf - inLeft)] = set;
    else (['left', 'right'] as const).forEach((side, half) => {
      const kept = count === undefined ? undefined : share(count)[half]!;
      out[leafKey(i + half, at.row)] = { ...set, ...(kept === undefined ? {} : { leaves: kept }), ...(count !== undefined && count > 1 && kept === 1 ? { hinge: side } : {}) };
    });
  }
  for (const [key, set] of Object.entries(leaves)) {
    const at = parseLeafKey(key);
    if (at?.bay !== i - 1 || at.leaf !== undefined || !set.join?.includes('right')) continue;
    const here = leafKey(i, at.row), join = out[here]?.join ?? [];
    if (!join.includes('right')) out[here] = { ...out[here], join: [...join, 'right'] };
  }
  return out;
}

export type BaySplitPlan = { readonly ok: true; readonly state: EditorState } | { readonly ok: false; readonly reason: string };

const nameOf = (it: EditorItem) => fitting(it.k)?.name ?? it.k;

type BaySplitEffects = Required<Pick<CommandEffects, 'checkpoint' | 'changed' | 'report' | 'requestUndo'>>;

export function createBaySplitCommands({ studioCtx, getDesign, effects }: { readonly studioCtx: StudioContext; getDesign: () => EditorState; effects: BaySplitEffects }) {
  requireStudioCtx(studioCtx, 'createBaySplitCommands');
  /** The bay `state.sel` split in two, or why it cannot be. Never changes `state`. */
  function planBaySplit(state: EditorState): BaySplitPlan {
    const i = state.sel, items = state.secs[i] ?? [];
    if (i < 0 || i >= state.n) return { ok: false, reason: 'Select a bay to split' };
    if (state.n >= MAX_BAYS) return { ok: false, reason: 'A piece has at most ' + MAX_BAYS + ' bays' };
    const stock = wardrobePanelThickness(studioCtx, state), widths = sectionWidths(studioCtx, state), bw = widths[i]!, across = ({ orientation, x0, x1 }: EditorDivider) =>
      orientation === 'horizontal' && x0! <= WHOLE && x1! >= bw - WHOLE;
    if (state.dividers.some(d => d.i === i && !across(d))) return { ok: false, reason: 'Remove the dividers in this bay first, then split it' };
    const inner = toMm(bw - stock), left = Math.floor(inner / 2) / 10, right = (inner - Math.floor(inner / 2)) / 10;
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
      dividers: state.dividers.flatMap((d): EditorDivider[] => d.i !== i ? [{ ...structuredClone(d), i: d.i > i ? d.i + 1 : d.i }] : [left, right].map((x1, half) => {
        const { id: _id, area, ...board } = structuredClone(d);
        return { ...board, i: i + half, x0: 0, x1, ...(area ? { area: { ...area, x0: 0, x1 } } : {}) };
      })),
      ...(state.fronts?.leaves ? { fronts: { ...structuredClone(state.fronts), leaves: splitLeaves(state.fronts.leaves, i) } } : {}),
      sel: i, item: -1, divider: -1, space: null, proposal: null };
    setOpenFloors(candidate, openFloorsSplit(state, i));
    setCableHoles(candidate, carriedCableHoles(state, widths, nextWidths, stock));
    const geometry = createWardrobeGeometry(studioCtx, () => candidate);
    for (let k = 0; k < candidate.n; k++) if (!geometry.sectionLayoutValid(k)) return { ok: false, reason: 'The fittings would not fit the bays once split' };
    if (!candidate.dividers.every((d, k) => geometry.dividerValid(d, k))) return { ok: false, reason: 'The dividers would not fit the bays once split' };
    return { ok: true, state: candidate };
  }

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
