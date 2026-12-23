import { hungFrontAt } from '../../furniture/domain/drawings/fronts';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { createWardrobeGeometry } from '../../furniture/domain/geometry/wardrobe-geometry.js';
import type { DoorSide } from '../../furniture/domain/wardrobe/door-groups';
import { cabinetDoorLeaves, cabinetDoors } from '../../furniture/domain/wardrobe/door-layout';
import { doorOver } from '../../doors/domain/door-plans';
import { doorAt, joinableSides, joinProblem } from '../../furniture/domain/wardrobe/door-shaping';
import { leafKey, parseLeafKey } from '../../furniture/domain/wardrobe/front-styles';
import type { StepOffer, StepRun } from './spec-step-types';

/**
 * What can be done to the door on the space a step names, as it hangs now: whether one hangs there at all, which side it
 * can be joined on, how far one can reach over from there. Read by the actions tool and before a step runs.
 */
const widthsOf = (offer: StepOffer, design: EditorDesign) => createWardrobeGeometry(offer.studioCtx, () => design).widths();
type Fits = (design: EditorDesign, at: StepRun['at'], offer: StepOffer) => true | string;

/** Every place of the piece a door goes, as an action names each: a space, or the first of those one door covers. */
export const spacesOf = (design: EditorDesign, offer: StepOffer) => cabinetDoors(offer.studioCtx, design, widthsOf(offer, design)).map(d => leafKey(d.bay, d.row));

const leavesOn = (design: EditorDesign, offer: StepOffer, key: string) => {
  const at = parseLeafKey(key);
  return !at || design.doors === 'none' ? [] : cabinetDoorLeaves(offer.studioCtx, design, widthsOf(offer, design)).filter(l => l.bay === at.bay && l.row === at.row);
};
/** A door hangs on the space: one of the piece's, or the one a fitting there brings. */
export const hasDoor: Fits = (design, at, offer) => {
  const here = parseLeafKey(at.door);
  return here && (leavesOn(design, offer, at.door).length || hungFrontAt(offer.studioCtx, design, leafKey(here.bay, here.row, 0))?.item) ? true
    : 'No door hangs there: put one on with door-on or door-column.';
};
/** A single leaf hangs there, whose side can be chosen. */
export const hasSingleLeaf: Fits = (design, at, offer) => {
  const leaf = leavesOn(design, offer, at.door)[0];
  return !leaf ? 'No door hangs there: put one on with door-on or door-column.'
    : leaf.of > 1 ? 'A pair of doors hinges outwards and meets in the middle: set it to one leaf (door-leaves) to choose its side.' : true;
};

const SIDES: readonly DoorSide[] = ['up', 'down', 'left', 'right'];
/** Why the door cannot be joined on each side it cannot be, by the side. */
export function notJoined(design: EditorDesign, offer: StepOffer, key = ''): Record<string, string> {
  const widths = widthsOf(offer, design), door = doorAt(offer.studioCtx, design, widths, key);
  return door ? Object.fromEntries(SIDES.flatMap(side => { const why = joinProblem(offer.studioCtx, design, widths, door, side); return why ? [[side, why]] : []; })) : {};
}
export const joinedSides = (design: EditorDesign, offer: StepOffer, key: string) => joinableSides(offer.studioCtx, design, widthsOf(offer, design), key);
/** The door can be joined with one beside it. */
export const hasNeighbour: Fits = (design, at, offer) => {
  const hung = hasDoor(design, at, offer);
  return hung !== true ? hung : joinedSides(design, offer, at.door).length ? true : [...new Set(Object.values(notJoined(design, offer, at.door)))].join(' ');
};

/** Why one door cannot hang from the space to each other it cannot reach over, by that space. */
export function notAcross(design: EditorDesign, offer: StepOffer, key = ''): Record<string, string> {
  const widths = widthsOf(offer, design), own = cabinetDoors(offer.studioCtx, design, widths).some(d => d.of > 0 && d.openings.length === 1 && leafKey(d.bay, d.row) === key);
  return Object.fromEntries(spacesOf(design, offer).flatMap(to => {
    if (to === key && own) return [[to, 'This space has a door of its own already.']];
    const result = doorOver(offer.studioCtx, design, widths, key, to);
    return 'reason' in result ? [[to, result.reason]] : [];
  }));
}
/** The spaces one door can hang to from this one. */
export const across = (design: EditorDesign, offer: StepOffer, key: string) => { const no = notAcross(design, offer, key); return spacesOf(design, offer).filter(to => !(to in no)); };
/** One door can hang from the space over another. */
export const reachesAcross: Fits = (design, at, offer) =>
  across(design, offer, at.door).length ? true : [...new Set(Object.values(notAcross(design, offer, at.door)))].join(' ') || 'This piece has no space for a door.';
