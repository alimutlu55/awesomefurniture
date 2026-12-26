import type { CommandEffects } from '../../../editing/application/commands/command-effects';
import type { EditorDesign, EditorDivider } from '../../../design/domain/wardrobe/editor-design';
import type { PieceWorkbench } from '../../../furniture/application/commands/piece-design-commands';
import { planBaySplit } from '../../../furniture/domain/geometry/wardrobe-rules/bay-split';
import { createWardrobeGeometry } from '../../../furniture/domain/geometry/wardrobe-geometry.js';
import { fittingsShowFronts } from '../../../design/domain/furniture/furniture-traits';
import { dividerBoardRect, horizontalDividerCenterOffset, horizontalDividerOrdinate, interiorFloorOf, wardrobePanelThickness, wardrobeShelfThickness } from '../../../furniture/domain/wardrobe/carcass';
import { cabinetDoors, doorSpaces, type DoorOpening } from '../../../furniture/domain/wardrobe/door-layout';
import { autoLeafCount, type DoorArea } from '../../../furniture/domain/wardrobe/door-leaf';
import { doorFit } from '../../../furniture/domain/wardrobe/door-fit';
import { doorOffers, tooWideForDoors } from '../../domain/door-offers';
import { tooTallForDoors } from '../../domain/door-shelves';
import { hang, keptDoor, type TopEdge } from '../../domain/door-plans';
import { fitting } from '../../../design/domain/wardrobe/fittings';
import { leafKey, resolveFronts } from '../../../furniture/domain/wardrobe/front-styles';
import { frontsKept } from '../../../furniture/domain/wardrobe/fronts-kept';
import { HINGE_LEAST_EDGE } from '../../../furniture/domain/wardrobe/hinge-rules';
import { setOpenFloors } from '../../../furniture/domain/wardrobe/open-floor';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';

/**
 * A board put in an opening whose doors would be too large, where the person puts it: a divider in one too wide, a fixed
 * shelf in one too tall (Fronts, door-offers.ts). It is shown while it is moved (`boardPreview`: what each side would be)
 * and put in once, as one undo step (`placeBoard`). The board alone is added: an opening without doors has none after it.
 * Doors that had become too large for their opening close both parts of it, each with the leaves its width takes.
 *
 * A divider stands between the shelves of its opening, which stay whole; where a fitting (a rail, drawers) runs across
 * the bay it is a partition and the bay is two, its fittings and shelves carried on in both (wardrobe-rules/bay-split.ts).
 * Planned on a copy and checked with the editor's own geometry before anything is changed.
 */
export type OpeningBoard = 'divider' | 'shelf';
/** One side of the board: how wide (a shelf: how tall) its opening would be, and the leaves its doors would have. */
export interface BoardSide { readonly size: number; readonly leaves: number; readonly problem?: 'wide' | 'tall' | undefined }
export interface BoardPreview {
  /** Where the board's middle is: from the piece's left outer face (a shelf: from the floor), held between `min` and `max`. */
  readonly at: number; readonly min: number; readonly max: number;
  /** The opening it stands in, as its doors would cover it. */
  readonly area: DoorArea;
  /** Its upper edge, along the piece's top. */
  readonly top: TopEdge;
  /** Left and right of a divider; under and over a shelf. */
  readonly sides: readonly [BoardSide, BoardSide];
  /** Why it cannot stand here. */
  readonly reason?: string | undefined;
}

/** The least room left beside a divider: what the narrowest fitting takes. */
const LEAST_SIDE = 25;
/** The shortest divider (wardrobe-rules/dividers.js). */
const LEAST_DIVIDER = 15;
interface Target { readonly openings: readonly DoorOpening[]; readonly area: DoorArea; readonly top: TopEdge }
type Plan = { readonly state: EditorDesign } | { readonly reason: string };
type Effects = Required<Pick<CommandEffects, 'checkpoint' | 'changed' | 'report'>>;

export function createOpeningBoardCommands({ studioCtx, getDesign, choose, effects }: Pick<PieceWorkbench, 'studioCtx' | 'getDesign' | 'choose'> & { readonly effects: Effects }) {
  requireStudioCtx(studioCtx, 'createOpeningBoardCommands');
  const rulesOf = (state: EditorDesign) => createWardrobeGeometry(studioCtx, () => state);

  /** The opening named `key` when doors do not fit it, with no doors or with ones that have become too large. */
  function target(state: EditorDesign, key: string): Target | undefined {
    const widths = rulesOf(state).widths(), { misfits, faults } = doorOffers(studioCtx, state, widths);
    const found = [...misfits, ...faults].find(o => o.key === key);
    if (!found) return undefined;
    // Its spaces as the piece has them now: another space of the bay may be parted at a shelf in what Fronts offers.
    const { x0, x1, y0, y1 } = found.area, openings = doorSpaces(studioCtx, state, widths).filter(o => o.x0 > x0 - .05 && o.x1 < x1 + .05 && o.y0 > y0 - .05 && o.y0 < y1);
    return openings.length && openings.every(o => o.bay === openings[0]!.bay) ? { ...found, openings } : undefined;
  }
  const bayLeft = (state: EditorDesign, bay: number, widths: readonly number[]) => {
    const stock = wardrobePanelThickness(studioCtx, state);
    return widths.slice(0, bay).reduce((x, w) => x + w + stock, stock);
  };

  /** `state` with the board in, its doors left as they are, or why it cannot stand there. */
  function withBoard(state: EditorDesign, { openings, area }: Target, kind: OpeningBoard, at: number): Plan {
    const rules = rulesOf(state), widths = rules.widths(), i = openings[0]!.bay, bw = widths[i]!, floor = interiorFloorOf(studioCtx, state);
    const items = rules.computeLayout(i).map((q, j) => ({ x0: q.x0, x1: q.x1, y0: q.relY0, y1: q.relY1, name: fitting(state.secs[i]?.[j]?.k)?.name ?? 'Fitting', item: true, upright: false }));
    const boards = state.dividers.filter(d => d.i === i).map(d => ({ ...dividerBoardRect(studioCtx, state, d), name: d.orientation === 'vertical' ? 'Divider' : 'Shelf', item: false, upright: d.orientation === 'vertical' }));
    const all = [...items, ...boards], low = area.y0 - floor, high = area.y1 - floor;
    const stopped = (q: { readonly name: string }) => ({ reason: `The ${q.name.toLowerCase()} is in the way here.` });
    const added: EditorDivider[] = [];
    if (kind !== 'divider') {
      const thickness = wardrobeShelfThickness(studioCtx, state), y0 = at - floor - thickness / 2, y1 = y0 + thickness, mid = (area.x0 + area.x1) / 2 - bayLeft(state, i, widths);
      const sides = boards.filter(q => q.upright && q.y0 < y1 && q.y1 > y0);
      const x0 = Math.max(0, ...sides.filter(q => q.x1 <= mid).map(q => q.x1)), x1 = Math.min(bw, ...sides.filter(q => q.x0 >= mid).map(q => q.x0));
      const block = all.find(q => q.x0 < x1 - .01 && q.x1 > x0 + .01 && q.y0 < y1 - .01 && q.y1 > y0 + .01);
      if (block) return stopped(block);
      added.push({ i, orientation: 'horizontal', x0, x1, y: horizontalDividerOrdinate(y0), area: { x0, x1, y0: Math.max(0, low), y1: high } });
    } else {
      const x = at - bayLeft(state, i, widths), half = wardrobePanelThickness(studioCtx, state) / 2, band = all.filter(q => q.x0 < x + half - .01 && q.x1 > x - half + .01);
      const inside = band.filter(q => q.y0 < high - .01 && q.y1 > low + .01), upright = inside.find(q => q.upright), block = inside.find(q => q.item);
      if (upright) return stopped(upright);
      // The free heights at `x`, between the shelves and the fittings that cross it.
      const free: [number, number][] = [];
      let from = 0;
      const top = rules.ceilingIn(i, x - half, x + half);
      for (const q of [...band].sort((a, b) => a.y0 - b.y0)) { if (q.y0 > from + .01) free.push([from, q.y0]); from = Math.max(from, q.y1); }
      if (top > from + .01) free.push([from, top]);
      const mine = free.filter(([a, b]) => (a + b) / 2 > low && (a + b) / 2 < high);
      if (block || mine.some(([a, b]) => b - a < LEAST_DIVIDER)) {
        const whole = !items.some(q => q.y1 <= low + .01 || q.y0 >= high - .01) && !boards.some(q => q.upright);
        if (fittingsShowFronts(state) || !whole) return stopped(block ?? { name: 'Shelf' });
        const split = planBaySplit(studioCtx, state, i, x);
        return 'reason' in split ? { reason: split.reason } : { state: split.design };
      }
      added.push(...mine.map(([y0, y1]) => rules.clampDivider({ i, orientation: 'vertical' as const, x, y0, y1, area: { x0: 0, x1: bw, y0, y1 } })));
    }
    const next: EditorDesign = { ...structuredClone(state), proposal: null };
    next.dividers = [...next.dividers, ...added];
    const checked = rulesOf(next);
    if (!next.dividers.every((d, n) => d.i !== i || checked.dividerValid(d, n))) return { reason: 'There is no room for a board here.' };
    if (state.doors !== 'none' || state.fronts?.leaves) next.fronts = frontsKept(studioCtx, state, next).fronts;
    return { state: next };
  }

  /** Doors over the opening made into doors over each part of it: their style, handles and decor stay. */
  function partDoors(before: EditorDesign, state: EditorDesign, from: Target, at: number, kind: OpeningBoard): Plan {
    const old = before.doors === 'none' ? undefined : cabinetDoors(studioCtx, before, rulesOf(before).widths()).find(d => d.of > 0 && d.openings.some(o => o.bay === from.openings[0]!.bay && o.row === from.openings[0]!.row));
    // A bay made two has its doors parted already (leavesOfSplitBay).
    if (!old || state.n !== before.n) return { state };
    const widths = rulesOf(state).widths(), { leaves } = resolveFronts(studioCtx, state), { reveal } = doorFit(studioCtx, state);
    const blocks = cabinetDoors(studioCtx, state, widths).filter(d => d.of > 0).flatMap(d => {
      if (d.bay !== old.bay || d.x0 > at || d.x1 < at || d.y0 > from.area.y1 || d.y1 < from.area.y0) return [keptDoor(leaves, d)];
      const kept = keptDoor(leaves, d).kept, middle = (o: DoorOpening) => kind === 'divider' ? (o.x0 + o.x1) / 2 : (o.y0 + Math.min(o.y1, state.h)) / 2;
      return [d.openings.filter(o => middle(o) < at), d.openings.filter(o => middle(o) >= at)].filter(part => part.length)
        .map(openings => ({ openings, kept: { ...kept, leaves: autoLeafCount(Math.max(...openings.map(o => o.x1)) - Math.min(...openings.map(o => o.x0)), reveal) } }));
    });
    const made = hang(studioCtx, state, widths, blocks, leafKey(old.bay, old.row) + '.0');
    return 'reason' in made ? made : { state: { ...state, fronts: made.fronts, doors: made.doors } };
  }

  function range(state: EditorDesign, { area: { x0, x1, y0, y1 } }: Target, kind: OpeningBoard): [number, number] {
    const [low, high, least] = kind === 'divider' ? [x0, x1, LEAST_SIDE + wardrobePanelThickness(studioCtx, state)] : [y0, y1, HINGE_LEAST_EDGE + horizontalDividerCenterOffset(wardrobeShelfThickness(studioCtx, state))];
    return [Math.ceil((low + least) * 10) / 10, Math.floor((high - least) * 10) / 10];
  }

  /** What a board at `at` in opening `key` would make of it; nothing when the opening takes none. Changes nothing. */
  function boardPreview(key: string, kind: OpeningBoard, at: number): BoardPreview | null {
    const state = getDesign(), from = target(state, key);
    if (!from || !Number.isFinite(at)) return null;
    const [min, max] = range(state, from, kind);
    if (min > max) return null;
    const { reveal } = doorFit(studioCtx, state), { x0, x1, y0, y1 } = from.area, place = Math.round(Math.max(min, Math.min(max, at)) * 10) / 10;
    const side = (width: number, height: number): BoardSide => {
      const problem = tooWideForDoors(width, reveal) ? 'wide' as const : tooTallForDoors(height) ? 'tall' as const : undefined;
      return { size: Math.round(kind === 'divider' ? width : height), leaves: problem ? 0 : autoLeafCount(width, reveal), problem };
    };
    const sides: [BoardSide, BoardSide] = kind === 'divider' ? [side(place - x0, y1 - y0), side(x1 - place, y1 - y0)] : [side(x1 - x0, place - y0), side(x1 - x0, y1 - place)];
    const plan = withBoard(state, from, kind, place);
    return { at: place, min, max, area: from.area, top: from.top, sides, ...('reason' in plan ? { reason: plan.reason } : {}) };
  }

  /** Puts the board in at `at`, as one undo step; says why when it cannot stand there. */
  function placeBoard(key: string, kind: OpeningBoard, at: number): boolean {
    const state = getDesign(), from = target(state, key), shown = boardPreview(key, kind, at);
    if (!from || !shown) { effects.report('There is no room for a board here.'); return false; }
    const put = withBoard(state, from, kind, shown.at), plan = 'reason' in put ? put : partDoors(state, put.state, from, shown.at, kind);
    if ('reason' in plan) { effects.report(plan.reason); return false; }
    effects.checkpoint();
    const { n, wt, secs, dividers, fronts, doors } = plan.state;
    Object.assign(state, { n, wt, secs, dividers, fronts, doors, proposal: null });
    choose({ item: -1, divider: -1, space: null });
    setOpenFloors(state, plan.state.openFloors);
    effects.changed();
    return true;
  }
  return { boardPreview, placeBoard };
}
