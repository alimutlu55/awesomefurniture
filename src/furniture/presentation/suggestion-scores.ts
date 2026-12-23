import type { EditorProfile } from '../../design/domain/wardrobe/editor-design';
import { hasTrait, type FittingKind } from '../../design/domain/wardrobe/fittings';
import type { PossessionKey } from '../../design/domain/wardrobe/possessions';
import { measureNumber, unitSuffix } from '../../kit/presentation/editor-format.js';

/** How well each fitting suits the space a person chose in a wardrobe or storage piece, and why: what Add item's cards are ranked
 * by and say (add-suggestions.js). Also the space in words, and what a fitting that does not fit there needs. Presentation
 * copy: the sizing rules are the wardrobe rules' own (furniture/domain/geometry/wardrobe-rules). Centimetres. */

/** The space a person chose, as the scores ask about it. */
export interface SuggestedSpace {
    readonly width: number;
    readonly height: number;
    /** Where it starts, above the room's floor. */
    readonly bottom: number;
    /** It starts at the piece's own floor. */
    readonly onFloor: boolean;
    /** How high the person reaches, and how high a drawer may be for them to look down into it. */
    readonly reach: number;
    readonly drawerReach: number;
    /** All of it is above their reach. */
    readonly high: boolean;
    /** How much of it is above their reach. */
    readonly above: number;
}

/** The space for a person: what the wardrobe rules measured (`y0`, `y1` above the room's floor), in a piece whose inside
 * starts at `floor`. */
export function suggestedSpace(measured: { readonly w: number; readonly h: number; readonly y0: number; readonly y1: number }, floor: number,
    { reach, accessible }: Pick<EditorProfile, 'reach' | 'accessible'>): SuggestedSpace {
    const { w: width, h: height, y0: bottom, y1: top } = measured;
    return { width, height, bottom, onFloor: bottom - floor <= 1, reach,
        drawerReach: accessible ? 105 : Math.max(100, Math.min(135, Math.round(reach * .7))),
        high: bottom >= reach - 1, above: Math.max(0, top - Math.max(bottom, reach)) };
}

/** A fitting's score in a space (the higher is suggested first) and the reason its card gives. */
interface Suits { readonly s: number; readonly why: string }

/** How well each kind suits a space, before reach and what the person stores. `top` is where the fitting's top comes at its
 * least height, standing at the bottom of the space. A kind that is not here scores nothing and gives no reason. */
const SUITS: Partial<Record<FittingKind, (space: SuggestedSpace, top: number) => Suits>> = {
    seasonal: ({ high, above, bottom, reach }) => ({
        s: high ? 100 : above >= 34 ? (bottom >= reach - 60 ? 70 : 50) : bottom >= reach - 40 ? 25 : -10,
        why: 'Occasional items belong above your reach' }),
    shelf: ({ high, above, height }) => ({ s: 40 + (high ? 25 : 0) + (above >= 34 ? 10 : 0) + (height >= 150 ? 10 : 0), why: 'Flexible shelf' }),
    short: ({ height, bottom }) => ({ s: 55 + (height >= 100 ? 20 : 0) + (bottom >= 30 && bottom <= 130 ? 5 : 0), why: 'Daily hanging' }),
    long: ({ onFloor, bottom, height }) => ({ s: 40 + (onFloor ? 25 : bottom <= 50 ? 10 : -30) + (height >= 170 ? 5 : 0), why: 'Long garments need floor-length hanging' }),
    lift: ({ reach }, top) => ({ s: top - 6 > reach ? 50 : 10, why: 'Brings a high rail down to reach' }),
    pants: ({ bottom }) => ({ s: 45 + (bottom <= 60 ? 20 : -10), why: 'Trousers hang best low to mid' }),
    shoe: ({ onFloor, bottom, height }) => ({
        s: (onFloor ? 75 : bottom < 30 ? 55 : bottom < 60 ? 20 : -30) - (height >= 130 ? 25 : 0) + (height <= 60 ? 10 : 0),
        why: 'Shoes sit best at floor level' }),
    drawer: ({ bottom, height }) => ({
        s: 50 + (bottom >= 20 && bottom <= 90 ? 20 : 0) + (height <= 45 ? 15 : 0) - (bottom > 100 ? 20 : 0) - (height >= 130 ? 5 : 0),
        why: 'Drawers keep folded clothes easy to reach' }),
    sdrawer: ({ bottom }) => ({ s: 30 + (bottom >= 60 && bottom <= 110 ? 25 : 0), why: 'Small items sit best at hand height' }),
    basket: ({ onFloor, bottom }) => ({ s: 35 + (onFloor ? 20 : bottom < 60 ? 10 : 0), why: 'Low pull-out for laundry or bulky items' }),
    folded: ({ bottom, height }) => ({
        s: 48 + (bottom >= 60 && bottom <= 150 ? 18 : 0) + (height <= 45 ? 10 : 0) - (height >= 140 ? 15 : 0),
        why: 'Folded clothes work best at chest height' }),
};

/** Whether a fitting whose top comes at `top` is in easy reach: a rail where its hangers go on, `railDrop` under its top; a
 * pull-down rail 65 cm lower, where it comes down to; a drawer where one looks into it. Boxes and shelves may be anywhere. */
function inReach(kind: FittingKind, top: number, { reach, drawerReach }: SuggestedSpace, railDrop: number): boolean {
    if (kind === 'seasonal' || kind === 'shelf' || kind === 'void') return true;
    if (hasTrait(kind, 'fixedRail')) return top - railDrop <= reach + .03;
    if (kind === 'lift') return top - railDrop - 65 <= reach + .03;
    if (hasTrait(kind, 'drawerBox')) return top <= Math.min(reach, drawerReach) + .03;
    return top <= reach + .03;
}

/** What a person must have to store for a fitting to be wanted more. */
const STORES: Partial<Record<FittingKind, PossessionKey>> = { short: 'short', long: 'long', pants: 'pants', folded: 'folded', drawer: 'folded', shoe: 'shoes', sdrawer: 'small' };

/** What a person said they store and how they use the top (`engaged`: they said so) adds to a fitting's score. */
function wanted(kind: FittingKind, profile: Pick<EditorProfile, 'engaged' | 'needs' | 'upper'>): number {
    if (!profile.engaged) return 0;
    const stored = STORES[kind];
    if (stored) return (profile.needs[stored] ?? 0) > 0 ? 8 : -8;
    return kind === 'seasonal' && profile.upper === 'none' ? -30 : 0;
}

/** A fitting's score in a space it fits, the reason its card gives, and whether it would be out of reach there (`warn`).
 * `least` is the least height it is made in; `railDrop`, how far under its top the piece hangs a rail. */
export function fittingScore(kind: FittingKind, space: SuggestedSpace, least: number, railDrop: number, profile: EditorProfile): Suits & { readonly warn: boolean } {
    const top = space.bottom + least, suits = SUITS[kind]?.(space, top) ?? { s: 0, why: '' }, added = wanted(kind, profile);
    return inReach(kind, top, space, railDrop) ? { s: suits.s + added, why: suits.why, warn: false }
        : { s: suits.s - 45 + added, why: 'Out of easy reach here', warn: true };
}

/** "Needs 45 cm width", in the unit the person chose. */
export const sizeNeeded = (cm: number, what: string): string => 'Needs ' + measureNumber(cm) + unitSuffix() + ' ' + what;

/** What a fitting that does not fit needs: what its shortfall names (`fitShortfall`, wardrobe-rules/sizes.js), else its
 * least height. */
export function whyItDoesNotFit(short: { readonly what: string; readonly need: number } | null, least: number): string {
    if (short?.what === 'off') return 'Pull-down is off';
    if (short?.what === 'width' || short?.what === 'depth') return sizeNeeded(short.need, short.what);
    if (short?.what === 'wide') return 'Up to ' + measureNumber(short.need) + unitSuffix() + ' wide';
    return sizeNeeded(least, short?.what === 'limits' ? 'height, above this piece\'s highest' : 'height');
}

/** The space in words, over the cards: where it is for the person's reach and what it is good for. */
export function spaceDescription({ high, reach, onFloor, height, above, bottom }: SuggestedSpace): string {
    const line = measureNumber(reach) + unitSuffix();
    if (high) return '<b>High space</b>, above your ' + line + ' reach. Best for seasonal boxes and occasional storage.';
    if (onFloor && height >= 130) return '<b>Full-height space.</b> Good for hanging, long garments and pull-outs.';
    if (above >= 34) return '<b>Reaches above your ' + line + ' line.</b> Keep daily items below it and boxes on top.';
    if (onFloor && height <= 60) return '<b>Low space at floor level.</b> Good for shoes, drawers and folded clothes.';
    if (height >= 100) return '<b>Roomy space within reach.</b> Good for hanging and everyday storage.';
    if (bottom >= 100) return '<b>Upper shelf zone.</b> Good for folded clothes and light storage.';
    return '<b>Compact space.</b> Good for drawers, shelves and folded clothes.';
}
