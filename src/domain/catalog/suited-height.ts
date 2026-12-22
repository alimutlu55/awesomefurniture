import { allows, limitEnds } from '../construction/parameter-limit';
import { type HomePerson, shoulderOf } from '../ergonomics/comfort';
import { suitedHeight } from '../ergonomics/piece-users';
import { workingHeight } from '../ergonomics/working-heights';
import { furnitureModule } from '../furniture/furniture';
import { furnitureOffer } from '../furniture/furniture-offer';
import { atHeight } from '../furniture/height-share';
import { buildStoragePiece } from '../furniture/new-storage-piece';
import { basePresetOf, piecePreset } from '../furniture/piece-presets';
import { sizeKindOf, storageKindOf } from '../furniture/size-kinds';
import { elevationKeyOf, startingSizeKeyOf } from '../furniture/starting-size-parameters';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { createKitchenDesign } from '../kitchen/kitchen-design';
import { isWorktopFixture, KITCHEN_UNITS, kitchenUnit, unitHangsOnWall, type KitchenUnitDef } from '../kitchen/kitchen-units';
import { defaultMaterials, worktopThickness } from '../materials/configured-materials';
import { createPresetDesign } from '../wardrobe/default-design';
import type { EditorDesign } from '../wardrobe/editor-design';
import { fitting } from '../wardrobe/fittings';
import { fittingHeightsOf } from '../wardrobe/fitting-size-values';
import { stampNewPiece, storagePieceSize, storagePieceStart } from './stamp';
import type { OwnStartingValues } from './starting-values';

import type { StudioContext } from './studio-context';
/**
 * The height a new piece starts at once the project says how tall the person is (ergonomics/working-heights.ts), for every
 * way a piece is made: Add furniture, a kitchen unit's own Add, a set, a room, Sketch, a design spec. What a piece's height
 * follows is stated on its entry (`heightFor`). A size asked for, a preset's own height and a run's worktop come first; the
 * business's starting size comes after. Held at the nearest height the business allows and the piece can be built at with
 * nothing in it left open: a person's height never refuses a piece.
 */

const tenth = (cm: number) => Math.round(cm * 10) / 10;

/** The height nearest to `asked` that `fits`, a centimetre at a time back to `usual`, the height without the person's. */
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

/** The top of the worktop (cm) a kitchen for this person starts with: at their height, or as near it as every one of its
 * floor units can stand (`units`; with none, a plain one). */
export function suitedWorktop(studioCtx: StudioContext, person: number, units: readonly EditorDesign[] = []): number {
  const usual = usualUnit(studioCtx), all = units.length ? units : [usual];
  return nearestHeight(workingHeight('worktop', person), worktopOn(studioCtx, usual),
    top => all.every(design => standsAt(studioCtx, design, tenth(top - worktopThickness(studioCtx, design)))));
}

/** Whether a new unit's height follows the worktop: it carries one, and neither its preset nor a business's own type gives
 * it a height of its own (`own`, its starting values). */
export function followsWorktop(studioCtx: StudioContext, own: OwnStartingValues, design: EditorDesign): boolean {
  const kind = sizeKindOf(studioCtx, design);
  return kitchenUnit(design.unit).heightFor === 'worktop' && !(kind && Object.hasOwn(own, startingSizeKeyOf(kind.key, 'h')));
}

/** A new kitchen unit, stamped, and how high it hangs, for a worktop whose top is `worktop` cm high: a floor unit stands
 * under it, a sink or hob on it, and what hangs on the wall keeps the clear space over it that it has over the usual one. */
export function suitedUnit(studioCtx: StudioContext, start: { readonly own: OwnStartingValues; readonly elevation: number }, design: EditorDesign, worktop: number): { readonly design: EditorDesign; readonly elevation: number } {
  const unit = kitchenUnit(design.unit);
  if (followsWorktop(studioCtx, start.own, design)) {
    const h = nearestStand(studioCtx, design, tenth(worktop - worktopThickness(studioCtx, design)));
    return { design: h === design.h ? design : atHeight(studioCtx, design, h)!, elevation: start.elevation };
  }
  if (isWorktopFixture(design)) return { design, elevation: worktop };
  if (!unitHangsOnWall(unit)) return { design, elevation: start.elevation };
  return { design, elevation: hungAt(studioCtx, design, start.elevation + worktop - worktopOn(studioCtx, usualUnit(studioCtx))) };
}

/** How high a wall unit may hang under the business, nearest to `elevation`. */
export function hungAt(studioCtx: StudioContext, design: EditorDesign, elevation: number): number {
  const kind = sizeKindOf(studioCtx, design), key = kind && elevationKeyOf(kind);
  const { min, max } = key ? limitEnds(studioCtx.limits.limitFor(studioCtx, key, design)) : { min: 0, max: Infinity };
  return tenth(Math.max(min / 10, Math.min(max / 10, elevation)));
}

/** How high a new wall unit hangs: at `elevation`, or as much lower as brings what something hot is lifted out of under the
 * person's shoulder. */
export function hungUnderShoulder(studioCtx: StudioContext, design: EditorDesign, elevation: number, person: number | undefined): number {
  if (!design.secs.some(items => items.some(item => fitting(item.k)?.works === 'hot'))) return elevation;
  const geometry = createWardrobeGeometry(studioCtx, () => ({ ...design, sel: 0, item: -1, divider: -1, space: null }));
  const feet = design.secs.slice(0, design.n).flatMap((items, bay) => (geometry.computeLayout(bay) as { y0: number }[]).filter((_, j) => fitting(items[j]!.k)?.works === 'hot').map(place => place.y0));
  return Math.min(elevation, hungAt(studioCtx, design, shoulderOf({ height: person }) - Math.max(...feet)));
}

/** What a new storage piece of `preset` starts with (`storagePieceStart`), its height the one that suits the person where
 * the preset follows one: as near it as what the preset opens with still fits. An own preset's own height stays. */
export function suitedStorageStart(studioCtx: StudioContext, preset: string, person: HomePerson | undefined): OwnStartingValues {
  const own = storagePieceStart(studioCtx, preset), found = piecePreset(studioCtx, preset), kind = found && storageKindOf(basePresetOf(found));
  const best = found?.heightFor && suitedHeight(found.heightFor, person);
  if (best === undefined || !kind || found!.ownSize?.h !== undefined) return own;
  const key = startingSizeKeyOf(kind.key, 'h'), usual = own[key]! / 10, at = (h: number): OwnStartingValues => ({ ...own, [key]: Math.round(h * 10) });
  const takes = { offersFitting: furnitureOffer(studioCtx).offersFitting, materials: studioCtx.offered('materials').map(entry => entry.item) };
  const opened = (h: number) => {
    const { design } = stampNewPiece(studioCtx, { ...createPresetDesign(studioCtx, preset)!, materials: defaultMaterials() }, at(h));
    const built = buildStoragePiece(studioCtx, found, design, takes);
    return { stands: Math.abs(design.h - h) < .05, whole: !built.problems.length, kept: withinHeights(built.design) };
  };
  // A preset holding what the business does not offer opens empty at any height (editor-state.ts); one whose fittings are
  // outside the heights the business sets at its usual height too is not held to them here.
  const { whole, kept } = opened(usual);
  return at(nearestHeight(best, usual, h => { const now = opened(h); return now.stands && (now.whole || !whole) && (now.kept || !kept); }));
}
/** Whether every fitting of a piece is as high as the heights set for its kind let it be: what a new height of the piece
 * keeps to as well (`atHeight`). */
const withinHeights = (design: EditorDesign) => design.secs.slice(0, design.n).every(items => items.every(({ k, h }) => {
  const { min, max } = fittingHeightsOf(design, k);
  return h >= min - .05 && h <= max + .05;
}));

/** The outer size (cm) a new storage piece of `preset` starts at for this person: Sketch's templates and the cards. */
export function suitedStorageSize(studioCtx: StudioContext, preset: string, person: HomePerson | undefined) {
  const size = storagePieceSize(studioCtx, preset), found = piecePreset(studioCtx, preset), kind = found && storageKindOf(basePresetOf(found));
  return !kind || !found.heightFor || suitedHeight(found.heightFor, person) === undefined ? size : { ...size, h: suitedStorageStart(studioCtx, preset, person)[startingSizeKeyOf(kind.key, 'h')]! / 10 };
}
