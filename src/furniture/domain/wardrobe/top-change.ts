import { constructionOf } from '../../../catalogue/domain/make/saved-construction';
import { jointMaking } from '../../../catalogue/domain/construction/joint-methods';
import { CONFIRMAT_ENTRY } from '../../../catalogue/domain/hardware/hardware-registry';
import { hasStockBackedRole } from '../../../catalogue/domain/make/board-values';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import { findDecor, knownDecors } from '../../../catalogue/domain/materials/decor-catalog';
import { stocksOf } from '../../../catalogue/domain/materials/material-stocks';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { withInside } from './inside-change';
import { topOverFrontsProblem } from './top-over-fronts';
import { topInTwo, topReachRefusal } from './top-reach';
import { hasOwnTop, topThickness } from './top-values';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** What of a piece's top is set, millimetres; null gives it back to the carcass (as thick as its boards, flush with them). */
export interface TopChange {
  readonly thicknessMm?: number | null | undefined;
  readonly frontMm?: number | null | undefined;
  readonly sideMm?: number | null | undefined;
}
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
  const fitted = withInside(studioCtx, design, next);
  const thicker = Math.round((topThickness(studioCtx, next) - topThickness(studioCtx, design)) * 10);
  if ('refusal' in fitted) return { refusal: fitted.refusal === 'heights' ? `What reaches the top cannot give up ${thicker} mm within its heights: make it lower first.`
    : fitted.refusal === 'room' ? 'What is inside leaves no room for a top this thick: move it down or make it lower first.'
    : 'The drawers are too low to stay in proportion under this top: make them taller or fewer first.' };
  const whole = fitted.design;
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
