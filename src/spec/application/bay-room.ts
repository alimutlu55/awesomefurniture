import type { ChosenInside } from '../../editing/application/projects/editor-scene';
import { fittingFit } from '../../furniture/domain/fitting-fit';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { createWardrobeGeometry } from '../../furniture/domain/geometry/wardrobe-geometry.js';
import { roomForPartition, roomForShelf } from '../../furniture/domain/interior/shelf-boards';
import { wholeFrontProblem } from '../../furniture/domain/kitchen/kitchen-fit';
import { interiorFloorOf } from '../../furniture/domain/wardrobe/carcass';
import { FITTINGS, type FittingKind } from '../../design/domain/wardrobe/fittings';
import type { StepOffer, StepRun } from './spec-step-types';

/**
 * What a bay still has room for, read from its open spaces: a shelf board, a partition, a fitting of each kind. The
 * actions tool offers a step only where one of these says yes, and the step is refused in the same words.
 */
const r1 = (v: number) => Math.round(v * 10) / 10;
const rulesOf = (offer: Pick<StepOffer, 'studioCtx'>, design: EditorDesign) => createWardrobeGeometry(offer.studioCtx, () => design);

/** The open spaces of a bay at least `need` wide and high, the highest first, from the inside floor (cm). */
const roomsOf = (design: EditorDesign, offer: Pick<StepOffer, 'studioCtx'>, bay: number, need: { readonly w: number; readonly h: number }) => {
  const floor = interiorFloorOf(offer.studioCtx, design);
  return rulesOf(offer, design).sectionSpaces(bay).filter(q => q.h >= need.h - 1e-9 && q.w >= need.w - 1e-9).sort((a, b) => b.h - a.h || b.w - a.w)
    .map(q => ({ x0: q.x0 ?? 0, x1: q.x1 ?? 0, y0: (q.y0 ?? 0) - floor, y1: (q.y1 ?? 0) - floor }));
};
const none = (what: string, { w, h }: { readonly w: number; readonly h: number }) => `No open space in this bay is big enough for a ${what}: it needs one ${r1(h)} cm high and ${r1(w)} cm wide.`;

/** Whether a bay takes one more shelf board, or what it would need. */
export const takesShelf = (design: EditorDesign, at: StepRun['at'], offer: StepOffer): true | string => {
  const need = roomForShelf(offer.studioCtx, design);
  return roomsOf(design, offer, at.bay, need).length ? true : none('shelf', need);
};
/** A height in the bay's highest open space, half way up it, and where that space is when it is not across the bay's middle. */
export function shelfExample(design: EditorDesign, at: StepRun['at'], offer: StepOffer) {
  const room = roomsOf(design, offer, at.bay, roomForShelf(offer.studioCtx, design))[0], mid = rulesOf(offer, design).widths()[at.bay]! / 2;
  if (!room) return {};
  return { at: r1((room.y0 + room.y1) / 2), ...(room.x0 <= mid && room.x1 >= mid ? {} : { left: r1(room.x0) }) };
}

/** Whether a bay takes a partition, or what it would need. */
export const takesPartition = (design: EditorDesign, at: StepRun['at'], offer: StepOffer): true | string => {
  const need = roomForPartition(offer.studioCtx, design);
  return roomsOf(design, offer, at.bay, need).length ? true : none('partition', need);
};
/** The middle of the bay's highest open space, and a height in it where it does not stand on the inside floor. */
export function partitionExample(design: EditorDesign, at: StepRun['at'], offer: StepOffer) {
  const room = roomsOf(design, offer, at.bay, roomForPartition(offer.studioCtx, design))[0];
  return room ? { at: r1((room.x0 + room.x1) / 2), ...(room.y0 > .5 ? { level: r1((room.y0 + room.y1) / 2) } : {}) } : {};
}

/** Every fitting the business offers, with what the piece says of it in this bay: it fits, or why it does not. */
const fitsHere = (design: EditorDesign, offer: StepOffer, bay: number) => FITTINGS.filter(f => f.key !== 'void' && offer.offersFitting(f.key))
  .map(f => { const fit = fittingFit(offer.studioCtx, design, f.key, bay); return { key: f.key as FittingKind, why: fit.ok === false ? fit.reason : null }; });
/** The same for one more fitting beside what the bay holds: the open space it goes in has to be high enough for it too. */
const addedHere = (design: EditorDesign, offer: StepOffer, bay: number) => {
  const rules = rulesOf(offer, design), spaces = rules.sectionSpaces(bay), inside = rules.ih(bay);
  return fitsHere(design, offer, bay).map(f => {
    if (f.why) return f;
    const most = Math.max(0, ...spaces.filter(q => rules.itemFeasible(f.key, q.w)).map(q => q.h)), least = rules.effectiveMin(f.key);
    if (most < least - .01) return { ...f, why: `Needs ${r1(least)} cm of height: the most that is open for it in this bay is ${r1(most)} cm` };
    return { ...f, why: design.product === 'kitchen' && wholeFrontProblem(f.key, design.unit ?? 'base', most, inside) ? 'Takes the whole front of the cabinet: take out what is in it first' : null };
  });
};
const taken = (all: readonly { readonly key: string; readonly why: string | null }[]) => all.filter(f => !f.why).map(f => f.key);
const refused = (all: readonly { readonly key: string; readonly why: string | null }[]) => Object.fromEntries(all.flatMap(f => f.why ? [[f.key, f.why]] : []));

/** What a fitting of this bay can be changed to, and why not the others. */
export const kinds = (design: EditorDesign, offer: StepOffer, bay: number) => taken(fitsHere(design, offer, bay));
export const kindsRefused = (design: EditorDesign, offer: StepOffer, bay: number) => refused(fitsHere(design, offer, bay));
/** What can be added to this bay, and why not the others. */
export const addedKinds = (design: EditorDesign, offer: StepOffer, bay: number) => taken(addedHere(design, offer, bay));
export const addedKindsRefused = (design: EditorDesign, offer: StepOffer, bay: number) => refused(addedHere(design, offer, bay));
/** Whether a bay takes one more fitting of any kind. */
export const takesFitting = (design: EditorDesign, at: StepRun['at'], offer: StepOffer): true | string =>
  addedKinds(design, offer, at.bay).length ? true : 'No open space in this bay is big enough for a fitting: take something out (remove-fitting, clear-bay) or make something in it lower (fitting-height) first.';
/** A point in the highest open space of a bay that takes a fitting of `kind`, as a person taps it before adding; null where none does. */
export function spaceFor(design: EditorDesign, offer: StepOffer, bay: number, kind: FittingKind): ChosenInside['space'] {
  const rules = rulesOf(offer, design), space = rules.sectionSpaces(bay).filter(q => rules.itemFeasible(kind, q.w) && q.h >= rules.effectiveMin(kind) - .01).sort((a, b) => b.h - a.h)[0];
  return space ? { i: bay, x: ((space.x0 ?? 0) + (space.x1 ?? 0)) / 2, y: ((space.y0 ?? 0) + (space.y1 ?? 0)) / 2 } : null;
}
