import { allows, limitEnds } from '../../../catalogue/domain/construction/parameter-limit';
import { SHOULDER } from '../ergonomics/comfort';
import { furnitureModule } from '../furniture';
import { atHeight } from '../height-share';
import { sizeKindOf } from '../size-kinds';
import { elevationKeyOf, startingSizeKeyOf } from '../starting-size-parameters';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { createKitchenDesign } from '../kitchen/kitchen-design';
import { KITCHEN_UNITS, type KitchenUnitDef } from '../../../design/domain/kitchen/kitchen-units';
import { worktopThickness } from '../../../catalogue/domain/materials/configured-materials';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { fitting } from '../../../design/domain/wardrobe/fittings';
import { stampNewPiece } from './stamp';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * How high a piece can stand and hang: the height nearest to one asked for that the business allows and the piece can be
 * built at with nothing in it left open, and where a new wall unit hangs over a worktop and under the shoulder. What a
 * piece's height is for (a worktop, a desk, a seat) is stated on its entry (`heightFor`, ergonomics/working-heights.ts).
 */

const tenth = (cm: number) => Math.round(cm * 10) / 10;

/** The height nearest to `asked` that `fits`, a centimetre at a time back to `usual`, the height it has. */
export function nearestHeight(asked: number, usual: number, fits: (height: number) => boolean): number {
  const step = asked > usual ? -1 : 1;
  for (let h = asked; (usual - h) * step > .05; h = tenth(h + step)) if (fits(h)) return h;
  return usual;
}

/** Whether a new piece of this design may start `h` cm high here: the business's size limits and its starting height's. */
function mayStart(studioCtx: StudioContext, design: EditorDesign, h: number): boolean {
  const [least, most] = furnitureModule(design).sizes(studioCtx, design).h, kind = sizeKindOf(studioCtx, design);
  return h >= least! - 1e-6 && h <= most! + 1e-6
    && (!kind || allows(studioCtx.limits.limitFor(studioCtx, startingSizeKeyOf(kind.key, 'h'), design), Math.round(h * 10)));
}
const standsAt = (studioCtx: StudioContext, design: EditorDesign, h: number) => mayStart(studioCtx, design, h) ? atHeight(studioCtx, design, h) : null;

/** Whether a piece as it stands can be made `h` cm high. The person's own loose boards are left out of it: a new height
 * leaves those where they are. */
export const canStand = (studioCtx: StudioContext, design: EditorDesign, h: number): boolean =>
  !!standsAt(studioCtx, design.dividers.length ? { ...design, dividers: [] } : design, h);
/** The height nearest to `asked` that a piece as it stands can be made at. */
export const nearestStand = (studioCtx: StudioContext, design: EditorDesign, asked: number): number =>
  nearestHeight(asked, design.h, h => canStand(studioCtx, design, h));

/** The business's plain floor unit under a worktop: what "the usual worktop" stands on. */
function usualUnit(studioCtx: StudioContext): EditorDesign {
  const unit = (KITCHEN_UNITS as readonly KitchenUnitDef[]).find(entry => entry.heightFor && !entry.installation)!;
  return stampNewPiece(studioCtx, createKitchenDesign(studioCtx, unit.key as never)).design;
}
/** The top of the worktop on a floor unit (cm over the floor). */
export const worktopOn = (studioCtx: StudioContext, design: EditorDesign) => design.h + worktopThickness(studioCtx, design);

/** How high a wall unit hangs over a worktop whose top is `top` cm high: the clear space it has over the usual one
 * (`elevation`), kept. */
export const hungOver = (studioCtx: StudioContext, design: EditorDesign, elevation: number, top: number): number =>
  hungAt(studioCtx, design, elevation + top - worktopOn(studioCtx, usualUnit(studioCtx)));

/** How high a wall unit may hang under the business, nearest to `elevation`. */
export function hungAt(studioCtx: StudioContext, design: EditorDesign, elevation: number): number {
  const kind = sizeKindOf(studioCtx, design), key = kind && elevationKeyOf(kind);
  const { min, max } = key ? limitEnds(studioCtx.limits.limitFor(studioCtx, key, design)) : { min: 0, max: Infinity };
  return tenth(Math.max(min / 10, Math.min(max / 10, elevation)));
}

/** How high a new wall unit hangs: at `elevation`, or as much lower as brings what something hot is lifted out of under the
 * shoulder. */
export function hungUnderShoulder(studioCtx: StudioContext, design: EditorDesign, elevation: number): number {
  if (!design.secs.some(items => items.some(item => fitting(item.k)?.works === 'hot'))) return elevation;
  const geometry = createWardrobeGeometry(studioCtx, () => ({ ...design, sel: 0, item: -1, divider: -1, space: null }));
  const feet = design.secs.slice(0, design.n).flatMap((items, bay) => (geometry.computeLayout(bay) as { y0: number }[]).filter((_, j) => fitting(items[j]!.k)?.works === 'hot').map(place => place.y0));
  return Math.min(elevation, hungAt(studioCtx, design, SHOULDER - Math.max(...feet)));
}
