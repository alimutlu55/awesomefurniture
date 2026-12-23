import { fittingsShowFronts } from '../../../design/domain/furniture/furniture-traits';
import { shareMillimetres } from '../../../basics/domain/geometry/millimetres';
import { drawerStacks, type BoardRect } from '../geometry/shared-board-spans';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { bayPanels, overlayFrontAt, type LaidFitting } from '../interior/bay-panels';
import { kitchenItemFrontRects } from '../kitchen/owned-fronts';
import { wardrobePanelThickness } from './carcass';
import { frontsBehindDoors } from './door-contents';
import { drawerFrontForm, overlaysDrawers, type DrawerFrontForm } from './drawer-fronts';
import type { EditorDesign, EditorItem } from '../../../design/domain/wardrobe/editor-design';
import { fittingHeightsOf } from './fitting-size-values';
import { fitting, ownsFront } from '../../../design/domain/wardrobe/fittings';
import { frontRevealOf } from './front-values';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * How the fronts of a stack of drawers share their height. A drawer's front over the carcass also covers the boards round
 * it, so drawers alike inside do not show alike: the lowest and the highest front come out taller. A workshop sets out the
 * fronts first, equal or growing towards the floor, and gives each drawer the height that is left behind its front. So
 * does this: the fronts are read as they are cut (overlayFrontAt, kitchenItemFrontRects), the new ones shared out in whole
 * millimetres that add back up to the same height, and each drawer made taller or lower by what its front changes. What
 * the fronts cover, and what stands round the stack, stays where it is.
 *
 * Which way a stack is set out is read from its fronts and never saved: a drawer dragged to a height of its own is neither.
 */
export const DRAWER_SIZINGS = { equal: 'Equal', growing: 'Taller at the bottom' } as const;
export type DrawerSizing = keyof typeof DRAWER_SIZINGS;
/** Such fronts as a refusal names them. */
export const SIZED_FRONTS: Readonly<Record<DrawerSizing, string>> = { equal: 'Equal fronts', growing: 'Fronts taller at the bottom' };

/** How much taller the lowest front of a growing stack is than the highest, where the drawers' heights allow it. No trade
 * figure was found for it: to confirm with a workshop. */
export const GROWING_RATIO = 1.5;
/** The least each front of a growing stack is taller than the one over it, millimetres: less is not seen as growing. */
const LEAST_STEP_MM = 5;

/** A run of drawers one over another in a bay, each showing its front: their places in the bay and the height of their
 * fronts as cut (cm), the lowest first. */
export interface FrontStack { readonly bay: number; readonly items: readonly number[]; readonly fronts: readonly number[] }

type Geometry = ReturnType<typeof createWardrobeGeometry>;
const between = (b: BoardRect, low: LaidFitting, high: LaidFitting) => b.x0 < low.x1 - .01 && b.x1 > low.x0 + .01 && b.y0 > low.y1 - .1 && b.y1 < high.y0 + .1;

/** The bay's drawer stacks (shared-board-spans.ts drawerStacks) as runs of fittings that `show` a front, parted where one
 * does not and at a loose board between two drawers: moving the seam there would run into the board. */
function runsOf(geometry: Geometry, items: readonly EditorItem[], bay: number, lay: readonly LaidFitting[], show: (index: number) => boolean): number[][] {
  const floor: number = geometry.interiorFloor();
  const loose = geometry.sectionDividers(bay).map(q => geometry.dividerRect(q) as BoardRect).map(r => ({ ...r, y0: floor + r.y0, y1: floor + r.y1 }));
  return drawerStacks(lay.map((q, j) => ({ ...q, k: items[j]!.k }))).flatMap(stack => stack.reduce<number[][]>((runs, j) => {
    const run = runs.at(-1)!, under = run.at(-1);
    if (!show(j)) return run.length ? [...runs, []] : runs;
    if (under !== undefined && loose.some(b => between(b, lay[under]!, lay[j]!))) return [...runs, [j]];
    run.push(j);
    return runs;
  }, [[]])).filter(run => run.length > 1);
}

/**
 * Every stack of two or more drawers whose fronts show: over the carcass, or with `form` 'inner' set inside it with no
 * door over them. A kitchen unit's fittings all show their fronts over its carcass.
 */
export function frontStacks(studioCtx: StudioContext, design: EditorDesign, form: DrawerFrontForm = 'overlay'): FrontStack[] {
  const kitchen = fittingsShowFronts(design);
  if (kitchen ? form === 'inner' : overlaysDrawers(design) !== (form === 'overlay')) return [];
  const geometry = createWardrobeGeometry(studioCtx, () => ({ ...design, sel: 0, item: -1, divider: -1, space: null })), widths = geometry.widths() as number[];
  if (kitchen) {
    const rects = kitchenItemFrontRects(studioCtx, design), gap = frontRevealOf(design);
    return widths.flatMap((_, bay) => {
      const items = design.secs[bay] ?? [], front = (j: number) => { const r = rects.find(f => f.bay === bay && f.index === j)!; return r.y1 - r.y0 - gap; };
      return runsOf(geometry, items, bay, geometry.computeLayout(bay) as LaidFitting[], j => ownsFront(items[j]!.k)).map(run => ({ bay, items: run, fronts: run.map(front) }));
    });
  }
  if (!design.secs.some(items => items.filter(it => fitting(it.k)?.innerFront).length > 1)) return [];
  const behind = frontsBehindDoors(studioCtx, design, widths), stock = wardrobePanelThickness(studioCtx, design);
  let left = stock;
  return widths.flatMap((width, bay) => {
    const items = design.secs[bay] ?? [], { lay, panels } = bayPanels(studioCtx, design, geometry, bay), at = left;
    left += width + stock;
    const shows = (j: number) => drawerFrontForm(design, bay, j, behind) === form && !behind.has(bay + '.' + j);
    const front = (j: number) => {
      const r = form === 'overlay' ? overlayFrontAt(studioCtx, design, geometry, bay, at, lay[j]!, panels[j]!, 0) : panels[j]!.front;
      return r.y1 - r.y0;
    };
    return runsOf(geometry, items, bay, lay, shows).map(run => ({ bay, items: run, fronts: run.map(front) }));
  });
}

/** `total` cm shared over fronts of these `weights` (the lowest first) in whole millimetres; what is left of a millimetre
 * goes to the highest. */
function shareFronts(total: number, weights: readonly number[]): number[] {
  const whole = Math.floor(total * 10 + 1e-6), shares = shareMillimetres(whole, weights).map(mm => mm / 10);
  shares[shares.length - 1]! += total - whole / 10;
  return shares;
}

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
/** To a hundredth of a millimetre, without floating-point drift. */
const cm = (n: number) => Math.round(n * 1000) / 1000;

/** The height each drawer of a stack takes behind fronts of these `weights`, the stack `change` cm taller than it is
 * (lower when negative); or the first drawer its kind's heights for the piece refuse. */
type Heights = { readonly fronts: readonly number[]; readonly heights: readonly number[] } | { readonly wrong: { readonly kind: string; readonly height: number } };
function heightsBehind(design: EditorDesign, stack: FrontStack, weights: readonly number[], change: number): Heights {
  const items = stack.items.map(j => design.secs[stack.bay]![j]!), fronts = shareFronts(sum(stack.fronts) + change, weights);
  const heights = items.map((it, k) => cm(it.h + fronts[k]! - stack.fronts[k]!));
  const wrong = items.findIndex((it, k) => { const { min, max } = fittingHeightsOf(design, it.k); return heights[k]! < min - 1e-6 || heights[k]! > max + 1e-6; });
  return wrong < 0 ? { fronts, heights } : { wrong: { kind: items[wrong]!.k, height: heights[wrong]! } };
}

type SetOut = Exclude<Heights, { readonly wrong: unknown }> | { readonly refused: string };
/** The stack's fronts set out one way, with the height each drawer takes; or why its drawers cannot. Growing: an even step
 * down from the lowest front to the highest, as steep as the drawers' heights take, while each is still seen to grow. */
function setOut(design: EditorDesign, stack: FrontStack, way: DrawerSizing, change = 0): SetOut {
  const n = stack.items.length;
  let wrong: { readonly kind: string; readonly height: number } | undefined;
  for (let ratio = way === 'equal' ? 1 : GROWING_RATIO; ratio >= 1; ratio = cm(ratio - .01)) {
    const made = heightsBehind(design, stack, stack.items.map((_, k) => 1 + (ratio - 1) * (n - 1 - k) / (n - 1)), change);
    if ('wrong' in made) { wrong = made.wrong; continue; }
    if (way === 'growing' && made.fronts.some((f, k) => k > 0 && made.fronts[k - 1]! - f < LEAST_STEP_MM / 10 - 1e-6)) break;
    return made;
  }
  if (!wrong) return { refused: 'These drawers are too low for fronts that grow towards the floor.' };
  const { min, max } = fittingHeightsOf(design, wrong.kind);
  return { refused: `${SIZED_FRONTS[way]} do not fit here: one drawer would be ${Math.round(wrong.height * 10) / 10} cm high, and ${min} to ${max} cm is allowed.` };
}

/** Whether a stack's fronts stand as `way` sets them out, to the millimetre. Inner fronts were shared by their openings,
 * where the highest drawer took what rounding left (sketch-fittings.ts spaceItems): up to a millimetre a drawer. */
function standsAs(design: EditorDesign, stack: FrontStack, way: DrawerSizing, slack = 1): boolean {
  if (way === 'equal') return Math.max(...stack.fronts) - Math.min(...stack.fronts) < slack / 10 + .005;
  const set = setOut(design, stack, way);
  return !('refused' in set) && set.fronts.every((f, k) => Math.abs(f - stack.fronts[k]!) < .105);
}
const WAYS = Object.keys(DRAWER_SIZINGS) as DrawerSizing[];

/** The way these stacks are all set out; null when they are not one way, or neither. */
export const sizingOf = (design: EditorDesign, stacks: readonly FrontStack[]): DrawerSizing | null =>
  !stacks.length ? null : WAYS.find(way => stacks.every(s => standsAs(design, s, way))) ?? null;

/** Whether the piece's drawers show their fronts inside the frame. */
const frontsInside = (design: EditorDesign) => !fittingsShowFronts(design) && !overlaysDrawers(design);
/** The piece's stacks as its drawers show their fronts now, inside the frame or over it. */
export const shownStacks = (studioCtx: StudioContext, design: EditorDesign): FrontStack[] => frontStacks(studioCtx, design, frontsInside(design) ? 'inner' : 'overlay');
/** The way one of those stacks stands; undefined for one sized by hand. */
const wayOf = (design: EditorDesign, stack: FrontStack) => WAYS.find(way => standsAs(design, stack, way, frontsInside(design) ? stack.items.length - 1 : 1));
/** The way all of those stacks stand; null when they are not one way, or neither. */
export function shownSizing(design: EditorDesign, stacks: readonly FrontStack[]): DrawerSizing | null {
  const way = stacks[0] && wayOf(design, stacks[0]);
  return way && stacks.every(stack => wayOf(design, stack) === way) ? way : null;
}

type Secs = EditorDesign['secs'];
/** The fittings with a stack's drawers these heights: each stands on the one under it as it did. */
function withHeights(secs: Secs, stack: FrontStack, heights: readonly number[]): Secs {
  const items = [...secs[stack.bay]!];
  let rise = 0;
  stack.items.forEach((j, k) => {
    const it = items[j]!;
    items[j] = { ...it, h: heights[k]!, ...(Number.isFinite(it.y) ? { y: cm(it.y! + rise) } : {}) };
    rise += heights[k]! - it.h;
  });
  return secs.map((bay, i) => i === stack.bay ? items : bay);
}

/** The piece's fittings with these stacks' fronts set out `way`, or why one cannot be. */
export function sizeFronts(design: EditorDesign, stacks: readonly FrontStack[], way: DrawerSizing): { readonly secs: Secs } | { readonly refused: string } {
  let secs = design.secs;
  for (const stack of stacks) {
    const set = setOut(design, stack, way);
    if ('refused' in set) return set;
    secs = withHeights(secs, stack, set.heights);
  }
  return { secs };
}

/** The piece's fittings with each stack's fronts in the proportions `parts` gives its drawers; a stack whose drawers
 * cannot take them stays as it is. Parts within a millimetre of each other are alike. */
export function proportionFronts(design: EditorDesign, stacks: readonly FrontStack[], parts: (stack: FrontStack) => readonly number[]): Secs {
  return stacks.reduce((secs, stack) => {
    const given = parts(stack), made = heightsBehind(design, stack, given.map(p => { const alike = given.filter(q => Math.abs(p - q) < .105); return sum(alike) / alike.length; }), 0);
    return 'wrong' in made ? secs : withHeights(secs, stack, made.heights);
  }, design.secs);
}

/** The stacks of a piece that were set out one way, each with that way: a stack someone sized by hand is not among them. */
function sized(studioCtx: StudioContext, design: EditorDesign): (FrontStack & { readonly way: DrawerSizing })[] {
  return shownStacks(studioCtx, design).flatMap(stack => {
    const way = wayOf(design, stack);
    return way ? [{ ...stack, way }] : [];
  });
}

/** The fittings of `after`, the same piece edited, with every stack that was equal in `before` equal again and every
 * growing one growing: a change of what the fronts cover or of their room does not unsettle them. With `resized`, only the
 * stacks whose drawers the edit made taller or lower. A stack the edit took a drawer from is still that stack; one that
 * cannot be so any more stays as the edit left it. */
export function keepSizing(studioCtx: StudioContext, before: EditorDesign, after: EditorDesign, resized = false): Secs {
  const had = sized(studioCtx, before);
  if (!had.length) return after.secs;
  return shownStacks(studioCtx, after).reduce((secs, stack) => {
    const was = had.find(s => s.bay === stack.bay && stack.items.every(j => s.items.includes(j)));
    if (!was || resized && stack.items.every(j => before.secs[stack.bay]![j]!.h === after.secs[stack.bay]![j]!.h)) return secs;
    const set = setOut(after, stack, was.way);
    return 'refused' in set ? secs : withHeights(secs, stack, set.heights);
  }, after.secs);
}

/** Whether every stack that was equal or growing in `before` still is in `after`, the same piece edited. */
export function keepsSizing(studioCtx: StudioContext, before: EditorDesign, after: EditorDesign): boolean {
  const now = sized(studioCtx, after);
  return sized(studioCtx, before).every(was => now.some(s => s.bay === was.bay && s.way === was.way && s.items.join() === was.items.join()));
}

/** The piece's fittings with each stack set out one way made taller or lower by what `change` says of its highest drawer
 * (cm) and set out that way again, so its drawers share the change as their fronts do. A stack sized by hand, or one that
 * cannot take it, stays as it is. */
export function stretchStacks(studioCtx: StudioContext, design: EditorDesign, change: (highest: EditorItem) => number): Secs {
  return sized(studioCtx, design).reduce((secs, stack) => {
    const by = change(design.secs[stack.bay]![stack.items.at(-1)!]!), set = by ? setOut(design, stack, stack.way, by) : undefined;
    return !set || 'refused' in set ? secs : withHeights(secs, stack, set.heights);
  }, design.secs);
}
