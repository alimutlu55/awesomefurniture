import { jointMaking } from '../construction/joint-methods';
import { refitToInterior } from '../furniture/stand-refit';
import { CONFIRMAT_ENTRY } from '../hardware/hardware-registry';
import { fitPanelThickness } from '../make/panel-thickness';
import { constructionOf } from '../make/make-construction';
import { hasStockBackedRole } from '../make/board-values';
import { resolveMaterials } from '../materials/configured-materials';
import { findDecor, knownDecors } from '../materials/decor-catalog';
import { stocksOf } from '../materials/material-stocks';
import { interiorFloorOf } from './carcass';
import { keepSizing, keepsSizing, stretchStacks } from './drawer-stacks';
import type { EditorDesign } from './editor-design';
import { topOverFrontsProblem } from './top-over-fronts';
import { topInTwo, topReachRefusal } from './top-reach';
import { hasOwnTop, topThickness } from './top-values';

import type { StudioContext } from '../catalog/studio-context';
/** What of a piece's top is set, millimetres; null gives it back to the carcass (as thick as its boards, flush with them). */
export interface TopChange {
  readonly thicknessMm?: number | null | undefined;
  readonly frontMm?: number | null | undefined;
  readonly sideMm?: number | null | undefined;
}
/** What stands this near the top's underside reaches it, cm (as a stand's refit has it). */
const NEAR = .05;
export type TopChanged = { readonly design: EditorDesign } | { readonly refusal: string };

const FIELDS = { thicknessMm: 'topThicknessMm', frontMm: 'topFrontReachMm', sideMm: 'topSideReachMm' } as const;

/**
 * The piece with its top changed: the one way a top's thickness and reach are set, by a person, an agent, Sketch or a
 * business's default. The piece keeps its outer size. What a thicker top takes comes off the inside at its top, as a
 * plinth does (stand-refit.ts): the fittings that reach the top share it, and drawers set out by their fronts are set out
 * the same way again, over or under the top as it now stands. So setting it back gives back the same piece. Refused, with
 * the reason, where the inside cannot give it.
 */
export function withTop(studioCtx: StudioContext, design: EditorDesign, change: TopChange): TopChanged {
  if (!hasOwnTop(design)) return { refusal: 'Only a piece with a level top can have a top of its own.' };
  const saved: Record<string, unknown> = { ...constructionOf(design) };
  for (const [name, field] of Object.entries(FIELDS)) {
    const mm = change[name as keyof TopChange];
    if (mm === null) delete saved[field]; else if (mm !== undefined) saved[field] = mm;
  }
  if (change.frontMm != null || change.sideMm) {
    const refusal = topReachRefusal(studioCtx, { ...design, construction: saved as never }, saved['topSideReachMm'] as number | undefined ?? 0);
    if (refusal) return { refusal };
  }
  if (change.thicknessMm && hasStockBackedRole(design, 'carcass')) {
    const carcass = resolveMaterials(design).carcassDecorId;
    if (!stocksOf(knownDecors(studioCtx), carcass, 'carcass').some(s => s.thicknessMm === change.thicknessMm)) {
      return { refusal: `${findDecor(studioCtx, carcass)?.name ?? 'This material'} is not sold ${change.thicknessMm} mm thick.` };
    }
  }
  const next: EditorDesign = { ...design, construction: constructionOf({ construction: saved }) };
  // Too thick for a screw it is lowered onto dowels, and a half of it cannot also be pushed onto those of the upright beside it.
  const screwMm = CONFIRMAT_ENTRY.rules.boardThicknessMm.max;
  if (change.thicknessMm && change.thicknessMm > screwMm && topInTwo(studioCtx, next) && jointMaking(next.construction!.joints).closes !== 'inside') {
    return { refusal: `The top is longer than a sheet and cut in two: its halves cannot be joined up thicker than ${screwMm} mm.` };
  }
  const inside = insideOf(studioCtx, design, next);
  if (!inside) return { refusal: `What reaches the top cannot give up ${Math.round((topThickness(studioCtx, next) - topThickness(studioCtx, design)) * 10)} mm within its heights: make it lower first.` };
  const refitted = { ...next, secs: inside }, whole = fitPanelThickness(studioCtx, design, { ...refitted, secs: keepSizing(studioCtx, design, refitted) as EditorDesign['secs'] });
  if (!whole) return { refusal: 'What is inside leaves no room for a top this thick: move it down or make it lower first.' };
  if (!keepsSizing(studioCtx, design, whole)) return { refusal: 'The drawers are too low to stay in proportion under this top: make them taller or fewer first.' };
  const covered = topOverFrontsProblem(studioCtx, whole);
  return covered && !topOverFrontsProblem(studioCtx, design) ? { refusal: covered[0]!.toUpperCase() + covered.slice(1) + '.' } : { design: whole };
}

/**
 * The piece under a top as thick as its carcass's boards, for what sets the inside out by the carcass alone (Sketch), and
 * `back`, which puts its own top on what came of it, or says why it does not go on.
 */
export function underCarcassTop(studioCtx: StudioContext, design: EditorDesign): { readonly design: EditorDesign; readonly back: (next: EditorDesign) => TopChanged } {
  const thicknessMm = design.construction?.topThicknessMm;
  if (thicknessMm === undefined) return { design, back: next => ({ design: next }) };
  const set = (d: EditorDesign, mm?: number): EditorDesign => {
    const { topThicknessMm: _own, ...rest } = constructionOf(d);
    return { ...d, construction: mm === undefined ? rest : { ...rest, topThicknessMm: mm } };
  };
  const plain = hasOwnTop(design) ? withTop(studioCtx, design, { thicknessMm: null }) : { design: set(design) };
  return { design: 'design' in plain ? plain.design : set(design), back: next => hasOwnTop(next) ? withTop(studioCtx, next, { thicknessMm }) : { design: set(next, thicknessMm) } };
}

/** The piece's fittings under the top as `next` has it: what stands to the old top's underside follows it, and what stands
 * just short of it gives up only what the new top takes of its room. Null where the inside cannot give it. */
function insideOf(studioCtx: StudioContext, design: EditorDesign, next: EditorDesign): EditorDesign['secs'] | null {
  const cm = (v: number) => Math.round(v * 100) / 100, floor = interiorFloorOf(studioCtx, design);
  const under = cm(design.h - floor - topThickness(studioCtx, design)), now = cm(design.h - floor - topThickness(studioCtx, next)), by = cm(now - under);
  if (!by) return design.secs;
  const change = (top: number) => Math.abs(top - under) < NEAR ? by : Math.min(0, cm(now - top)) || 0;
  let secs: EditorDesign['secs'] | null = stretchStacks(studioCtx, design, highest => change((highest.y ?? NaN) + highest.h));
  const tops = [under, ...new Set(secs.map(items => cm(Math.max(0, ...items.map(it => (it.y ?? NaN) + it.h)))).filter(top => top > now + NEAR && top < under - NEAR))];
  for (const top of tops) secs = secs && refitToInterior(studioCtx, { ...next, secs }, top, change(top));
  return secs;
}
