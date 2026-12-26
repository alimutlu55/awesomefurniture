import { frontTypeRefusal, HUNG_FRONT_TYPES } from '../../furniture/domain/wardrobe/front-type-fit';
import { doorHigh } from '../../furniture/domain/wardrobe/door-leaf';
import { doorFit } from '../../furniture/domain/wardrobe/door-fit';
import { doorFault, leafCountProblem, tooWideForDoors } from './door-offers';
import { partsAtShelf } from './door-shelves';
import { stayShutProblem } from '../../furniture/domain/wardrobe/door-contents';
import { doorAt, joinableSides } from '../../furniture/domain/wardrobe/door-shaping';
import { fitting } from '../../design/domain/wardrobe/fittings';
import { FRONT_TYPES } from '../../furniture/domain/wardrobe/front-types';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { parseLeafKey } from '../../furniture/domain/wardrobe/front-styles';
import { type Front, hungFrontAt } from '../../furniture/domain/drawings/fronts';
import { blocked, type BoardCapabilities, type Can, type FittingCapabilities, lookOf, type PieceCapabilities, STAYS_SHUT, widthsOf } from '../../furniture/domain/part-capabilities';

export interface FrontCapabilities {
  /** Size: a door is as large as its opening, so it is its piece that is sized. */
  readonly size?: Can;
  /** Front: the tool that opens its style and its handle, on a front that has either. */
  readonly front?: Can;
  readonly open?: Can; readonly hingeSide?: Can; readonly style?: Can; readonly handle?: Can; readonly material?: Can;
  /** How many doors hang in its opening: whether that is the person's to set, and each count it may have. */
  readonly leaves?: Can; readonly leaves1?: Can; readonly leaves2?: Can;
  /** What makes a door grown too large hang true again: a divider in its opening, or a shelf (door-offers.ts doorFault). */
  readonly divide?: Can; readonly shelve?: Can;
  readonly joinUp?: Can; readonly joinDown?: Can; readonly joinLeft?: Can; readonly joinRight?: Can; readonly separate?: Can; readonly takeOff?: Can; readonly details?: Can;
  /** Type: what kind of hung front it is, and each type it could be (`type-hinged`...), blocked with the reason it cannot
   * (front-type-fit.ts). */
  readonly type?: Can;
  readonly [type: `type-${string}`]: Can | undefined;
}

export type PartCapabilities = PieceCapabilities | FrontCapabilities | FittingCapabilities | BoardCapabilities;

/** How many leaves hang in a front's opening side by side: a unit door's as it is split, a fitting's wide door as two. A
 * blind corner's door is one leaf beside its blind panel. */
export const frontLeafCount = (front: Front, key: string) => front.of ?? (parseLeafKey(key)?.leaf !== undefined && !front.corner ? 2 : 1);

const inPair = (front: Front, key: string) => frontLeafCount(front, key) > 1;

/** A chosen front hung on the carcass, by its key in the fronts model (drawings/fronts.ts Front.leaf). Its type says what it
 * can do (front-types.ts tools); a front its fitting hangs (a fridge's door) comes and goes with its fitting, so its leaves
 * and taking it off are its fitting's to decide. A sliding leaf has a door's bar and nothing of its own beyond it: its style
 * and finish are set in the piece's Fronts. */
export function frontCapabilities(studioCtx: StudioContext, design: EditorDesign, key: string): FrontCapabilities {
  if (!parseLeafKey(key)) return { size: true, front: true, material: true, open: true };
  const front = hungFrontAt(studioCtx, design, key);
  if (!front?.type) return {};
  const type = FRONT_TYPES[front.type], tools = type.tools, item = front.item ? design.secs[front.item[0]]?.[front.item[1]] : undefined;
  const carried = item ? blocked(`It comes with its ${(fitting(item.k)?.zone.label ?? fitting(item.k)?.name ?? 'fitting').toLowerCase()}`) : undefined;
  const pair = inPair(front, key);
  const widths = item ? [] : widthsOf(studioCtx, design), door = item ? undefined : doorAt(studioCtx, design, widths, key);
  // A panel that does not open shuts in whatever pulls out behind it.
  const shutIn = door ? stayShutProblem(studioCtx, design, widths, door.openings) : undefined;
  const over = (door?.openings.length ?? 0) > 1;
  const fault = door && tools.leaves ? doorFault(studioCtx, design, door) : undefined, oneBay = !!door && door.openings.every(o => o.bay === door.bay);
  // Too tall, with a shelf in it that an upper and a lower door can meet at.
  const parts = fault?.problem === 'tall' && door!.openings.some(o => partsAtShelf(studioCtx, design, widths, o));
  // Too wide even for a pair: no count hangs true, only a divider does.
  const divide = fault?.problem === 'wide' && tooWideForDoors(door!.x1 - door!.x0, doorFit(studioCtx, design).reveal);
  const count = (n: number): Can => { const why = door && leafCountProblem(studioCtx, design, widths, key, n); return carried ?? (why ? blocked(why) : true); };
  const joins = door && tools.leaves ? joinableSides(studioCtx, design, widths, key) : [];
  // Type: a door of the piece takes any hung type its opening fits; a front a fitting hangs keeps its fitting's.
  const types = type.family === 'hung' && type.opens !== 'slide' ? Object.fromEntries(HUNG_FRONT_TYPES.map(k => {
    const behind = shutIn && !FRONT_TYPES[k].motion ? `${FRONT_TYPES[k].name}: ${shutIn}` : null;
    const refusal = k === front.type ? null : carried && carried !== true ? carried.blocked : behind ?? frontTypeRefusal(k, { ...(door ?? front), y1: doorHigh(studioCtx, design, door ?? front) }, design.d, !!front.glass);
    return ['type-' + k, refusal ? blocked(refusal) : true];
  })) : undefined;
  return {
    size: true, open: type.motion ? true : STAYS_SHUT,
    ...(types ? { type: true, ...types } : {}),
    // A pair hangs one leaf each side: a leaf of it has no side to choose (as on every kind).
    ...(tools.hingeSide ? { hingeSide: pair ? blocked('A pair hangs one door on each side.') : true } : {}),
    ...(divide && oneBay ? { divide: true } : {}), ...(fault?.problem === 'tall' && oneBay && !parts ? { shelve: true } : {}),
    ...(tools.leaves && !divide ? { leaves1: count(1), leaves2: count(2) } : {}),
    ...(joins.includes('up') ? { joinUp: true } : {}), ...(joins.includes('down') ? { joinDown: true } : {}),
    ...(joins.includes('left') ? { joinLeft: true } : {}), ...(joins.includes('right') ? { joinRight: true } : {}),
    ...lookOf(front.type), ...(type.cut ? { material: true } : {}),
    ...(tools.leaves ? { leaves: carried ?? true } : {}),
    ...(over || parts ? { separate: true } : {}),
    ...(tools.takeOff ? { takeOff: carried ?? true } : {}),
    ...(type.motion === FRONT_TYPES.hinged.motion ? { details: true } : {}),
  };
}
