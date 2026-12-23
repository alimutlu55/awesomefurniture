import type { StudioContext } from '../../catalogue/domain/studio-context';
import { fitting, FITTINGS, hasTrait, type FittingDef, type FittingKind } from '../../design/domain/wardrobe/fittings';
import { fittingHeightsOf } from '../../furniture/domain/wardrobe/fitting-size-values';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { purposeDef, type Purpose } from '../../design/domain/wardrobe/purposes';
import { shareHeight } from '../../furniture/domain/kitchen/kitchen-fill';
import { horizontalDividerOrdinate, wardrobeShelfThickness } from '../../catalogue/domain/make/board-values';
import { SHELF_SPAN, shelfSpanFor } from '../../furniture/domain/wardrobe/carcass';
import { pulloutCarries } from '../../checks/domain/physics/pullout-load';
import { addKinds, fittingFit } from '../../furniture/domain/fitting-fit';

/**
 * What goes in one empty bay for what it keeps: a pull-out, drawers or shelves, each at its height. The thing says how it
 * is kept (`kept`, purposes.ts), the fittings what they fit in (fitting-fit.ts), and the bay where it is: a drawer is looked
 * down into, so none goes high up, and nothing square comes out of a front that a row turning the corner covers. Data only:
 * what adds them is the editor's own commands (fill-step.ts). Centimetres, heights above the bay's inside floor.
 */
export interface KeepPlace {
  /** How wide and high the bay is inside, and how high its inside floor is off the room's. */
  readonly width: number; readonly height: number; readonly floor: number;
  /** The piece hangs on its wall. */
  readonly hung: boolean;
  /** The row on the next wall stands in front of part of it. */
  readonly behindRow: boolean;
  readonly offers: (kind: string) => boolean;
}
export interface KeptFitting { readonly kind: FittingKind; readonly from: number; readonly height: number; readonly purpose: Purpose }
export type KeepPlan = { readonly fittings: readonly KeptFitting[]; /** Each shelf board's place, as a loose board saves it. */ readonly shelves: readonly number[];
  /** How thick the shelves are, millimetres: the piece's own, or the next board that carries that far. */ readonly shelfMm: number } | { readonly refused: string };

/** The highest a drawer's top edge is still looked into, off the floor (the least of Auto design's own limit), and how much
 * higher a cabinet's top may be for its drawers to go on to it: a bar-height counter. */
const LOOK_INTO = 100, COUNTER = 15;
/** A shelf's clear height where what is kept says none: over drawers of cutlery, in a tall cabinet. */
const SPARE = 30;
/** As high as a pull-out goes in a cabinet too tall for it to fill, as the platform's own larder and tall cargo are set out. */
const PULL_OUT = 160;
/** The least clear height of a room between two boards, as a shelf board keeps it. */
const LEAST = 15;
const r1 = (v: number) => Math.round(v * 10) / 10;

/** The shelf boards that share the height from `from` to `to` into rooms `clear` high or more, evenly; with `closed`, one
 * right at `from` too, over what stands under it. */
function shelvesIn(from: number, to: number, clear: number, board: number, closed = false): number[] {
  const low = closed ? from + board : from, most = Math.floor((to - low + board) / (clear + board));
  // Two rooms where only one would be its full height, as long as each still takes something.
  const rooms = Math.max(1, most, to - low >= 2 * LEAST + board && most < 2 ? 2 : 1), room = (to - low - (rooms - 1) * board) / rooms;
  return [...(closed && to - low >= LEAST ? [from] : []), ...Array.from({ length: rooms - 1 }, (_, i) => low + (i + 1) * room + i * board)].map(under => r1(horizontalDividerOrdinate(under)));
}

export function keepIn(studioCtx: StudioContext, design: EditorDesign, bay: number, purpose: Purpose, { width, height, floor, hung, behindRow, offers }: KeepPlace): KeepPlan {
  const def = purposeDef(purpose), kept = def?.kept, own = wardrobeShelfThickness(studioCtx, design);
  const carries = [own, ...Object.keys(SHELF_SPAN).map(mm => Number(mm) / 10).filter(t => t > own).sort((a, b) => a - b)].find(t => shelfSpanFor(t) >= width), board = carries ?? own;
  if (!def || !kept) return { refused: 'Nothing says how that is kept: add its fittings one by one (place-fitting, place-shelf).' };
  const takes = addKinds(studioCtx, design).map(a => fitting(a.kind) as FittingDef & { readonly key: FittingKind })
    .filter(f => f.purposes.includes(purpose) && offers(f.key) && fittingFit(studioCtx, design, f.key, bay).ok)
    .map(f => ({ f, ...fittingHeightsOf(design, f.key) })).filter(q => q.min <= height + .05)
    .sort((a, b) => (b.f.kitchen?.score ?? 0) - (a.f.kitchen?.score ?? 0));
  const shelves = (from: number, closed = false) => shelvesIn(from, height, kept.shelf ?? SPARE, board, closed);
  /** What goes in, unless a shelf in it runs further than a board carries. */
  const plan = (fittings: readonly KeptFitting[], at: readonly number[]): KeepPlan => at.length && carries === undefined
    ? { refused: `A shelf in it runs ${r1(width)} cm, further than a board carries: make it two bays first (bays), then fill each.` }
    : { fittings, shelves: at, shelfMm: Math.round(board * 10) };
  /** How high one fitting from the floor up goes: as the bay, or as it is made. */
  const aloneHigh = ({ f, max }: typeof takes[number]) => height <= max + .05 ? r1(height) : Math.max(f.height, Math.min(max, PULL_OUT));
  /** That fitting, with shelves in what is left over it. */
  const alone = (q: typeof takes[number]): KeepPlan => {
    const { f } = q, h = aloneHigh(q);
    return plan([{ kind: f.key, from: 0, height: h, purpose }], height - h > LEAST ? shelves(h, true) : []);
  };
  if (!hung && behindRow && kept.shelf) {
    const corner = takes.find(q => hasTrait(q.f.key, 'blindCorner'));
    if (corner) return alone(corner);
  }
  if (!hung && !behindRow) {
    const out = kept.pullout && takes.find(q => hasTrait(q.f.key, 'pullout') && hasTrait(q.f.key, 'front') && !hasTrait(q.f.key, 'drawerBox') && !hasTrait(q.f.key, 'blindCorner')
      && pulloutCarries(studioCtx, design, bay, { k: q.f.key, h: aloneHigh(q), purpose }));
    if (out) return alone(out);
    const drawer = kept.drawer ? takes.find(q => hasTrait(q.f.key, 'drawerBox')) : undefined;
    if (drawer) {
      const to = floor + height <= LOOK_INTO + COUNTER ? height : LOOK_INTO - floor, deep = Math.floor((to + .05) / kept.drawer!), rest = to - deep * kept.drawer!;
      // What is over a whole number of them is a shallow top drawer where it makes one, else shared out among them.
      const parts = [...Array.from({ length: Math.max(1, deep) }, () => [drawer.f.key, kept.drawer!, purpose] as const), ...(deep && rest >= drawer.min ? [[drawer.f.key, rest] as const] : [])];
      const items = shareHeight(parts, to, () => drawer);
      let at = 0;
      const fittings = items.map(item => { const from = r1(at); at += item.h; return { kind: item.k as FittingKind, from, height: item.h, purpose: item.purpose as Purpose }; });
      return plan(fittings, height - at > LEAST ? shelves(at, true) : []);
    }
  }
  if (!kept.shelf && !kept.drawer) {
    const own = FITTINGS.find(f => (f.purposes as readonly Purpose[]).includes(purpose) && hasTrait(f.key, 'pullout')), fit = own && fittingFit(studioCtx, design, own.key, bay);
    return { refused: `${def.label}: ${own?.name.toLowerCase() ?? 'a pull-out'}, which come out of a cabinet that stands on the floor, away from the corner.${fit?.ok === false ? ` ${fit.reason}.` : ''}` };
  }
  if (!kept.shelf) {
    const least = FITTINGS.find(f => (f.purposes as readonly Purpose[]).includes(purpose) && hasTrait(f.key, 'drawerBox'))?.fits;
    return { refused: `${def.label} go in drawers, which are looked down into: keep them in a cabinet that stands on the floor, ${least?.minWidth ?? 25} cm wide inside or more, away from the corner.` };
  }
  const at = shelves(0);
  return at.length ? plan([], at) : { refused: `It is ${r1(height)} cm high inside: one room already, with no height for a shelf in it.` };
}
