import type { EditorDesign } from '../wardrobe/editor-design';
import { furnitureModule } from './furniture';
import type { FurnitureModule } from './furniture-module';
import { carriesFront, hungFrontAt, itemFrontTools, itemDoorLeaves, opensAFront, type Front } from '../drawings/fronts';
import { FRONT_TYPES, fittingFrontType, type FrontTypeKey } from '../wardrobe/front-types';
import { fitting, hasTrait } from '../wardrobe/fittings';
import { hangsItsFront } from '../kitchen/fitting-fronts';
import { parseLeafKey } from '../wardrobe/front-styles';
import { doorAt, joinableSides } from '../wardrobe/door-shaping';
import { doorFault, leafCountProblem, tooWideForDoors } from '../wardrobe/door-offers';
import { doorFit } from '../wardrobe/door-layout';
import { frontsBehindDoors, stayShutProblem } from '../wardrobe/door-contents';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { HUNG_FRONT_TYPES, frontTypeRefusal } from '../wardrobe/front-type-fit';
import { pieceForm } from '../kitchen/kitchen-units';
import { choosesQuality } from '../quality/offered-levels';

import type { StudioContext } from '../catalog/studio-context';
/**
 * What each part of a piece can do, read from the model (D7): a piece, a front hung on its carcass, a fitting, a board. The
 * toolbar is built from these, in one fixed order (contextual-actions.js), as a room piece's is from its capabilities: a
 * capability that is absent hides its tool; one that is present but blocked shows the tool with the reason it cannot be
 * used now. Nothing here names a kind of furniture: what truly differs by kind is the furniture module's (Auto design,
 * Sketch).
 */
export type Can = true | { readonly blocked: string };
const blocked = (reason: string): Can => ({ blocked: reason });

export interface PieceCapabilities {
  readonly autoDesign?: Can; readonly addInside?: Can; readonly size: Can; readonly sketch?: Can; readonly make?: Can; readonly drawings?: Can;
  readonly open?: Can; readonly finish?: Can; readonly doors?: Can; readonly quality?: Can; readonly duplicate: Can; readonly reset?: Can; readonly remove: Can;
}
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
export interface FittingCapabilities {
  /** The front it carries has a style and handle of its own, as a door does. */
  readonly front?: Can; readonly style?: Can; readonly handle?: Can;
  readonly open?: Can; readonly side?: Can; readonly size: Can; readonly material?: Can; readonly duplicate: Can; readonly remove: Can; readonly stores: Can;
}
export interface BoardCapabilities { readonly size: Can; readonly duplicate?: Can; readonly held?: Can; readonly remove: Can }
export type PartCapabilities = PieceCapabilities | FrontCapabilities | FittingCapabilities | BoardCapabilities;

/** What every piece of a kind can do, before its design is read: the kind states only Auto design and Sketch. */
export function moduleCapabilities(module: Pick<FurnitureModule, 'autoDesign' | 'sketch'>): PieceCapabilities {
  return { ...(module.autoDesign ? { autoDesign: true } : {}), addInside: true, size: true, ...(module.sketch ? { sketch: true } : {}), make: true, drawings: true,
    open: true, finish: true, doors: true, quality: true, duplicate: true, reset: true, remove: true };
}

/** A piece: derived from its physical form (cabinet, single cut board, or worktop appliance). On a cabinet, Open / close
 * is blocked while nothing on it opens (an oven, a microwave or a hood alone), and Quality is there where the business
 * offers more than one level (offered-levels.ts). */
export function pieceCapabilities(studioCtx: StudioContext, design: EditorDesign): PieceCapabilities {
  const form = pieceForm(design);
  if (form === 'board') return { size: true, finish: true, duplicate: true, remove: true };
  if (form === 'appliance') return { size: true, duplicate: true, remove: true };
  const { quality, ...can } = moduleCapabilities(furnitureModule(design));
  return { ...can, ...(quality && choosesQuality(studioCtx) ? { quality } : {}), open: opensAFront(studioCtx, design) ? true : blocked('Nothing on it opens') };
}

const widthsOf = (studioCtx: StudioContext, design: EditorDesign) => createWardrobeGeometry(studioCtx, () => ({ ...design, sel: 0, item: -1, divider: -1, space: null })).widths();

/** How many leaves hang in a front's opening side by side: a unit door's as it is split, a fitting's wide door as two. A
 * blind corner's door is one leaf beside its blind panel. */
export const frontLeafCount = (front: Front, key: string) => front.of ?? (parseLeafKey(key)?.leaf !== undefined && !front.corner ? 2 : 1);
/** Open on a front that does not move (a fixed panel): shown, as on every front, with why it cannot be used. */
const STAYS_SHUT = blocked('A fixed panel does not open');
const inPair = (front: Front, key: string) => frontLeafCount(front, key) > 1;

/** The style and handle a front of this type takes, and Front, the tool that opens them: read from its type alone, so a
 * drawer's front and a door's offer the same (`shown`: why it takes neither now). */
function lookOf(key: FrontTypeKey, shown: Can = true): Pick<FittingCapabilities, 'front' | 'style' | 'handle'> {
  const { cut, tools } = FRONT_TYPES[key];
  return { ...(cut || tools.handle ? { front: shown } : {}), ...(cut ? { style: shown } : {}), ...(tools.handle ? { handle: shown } : {}) };
}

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
  // Too wide even for a pair: no count hangs true, only a divider does.
  const divide = fault?.problem === 'wide' && tooWideForDoors(door!.x1 - door!.x0, doorFit(studioCtx, design).reveal);
  const count = (n: number): Can => { const why = door && leafCountProblem(studioCtx, design, widths, key, n); return carried ?? (why ? blocked(why) : true); };
  const joins = door && tools.leaves ? joinableSides(studioCtx, design, widths, key) : [];
  // Type: a door of the piece takes any hung type its opening fits; a front a fitting hangs keeps its fitting's.
  const types = type.family === 'hung' && type.opens !== 'slide' ? Object.fromEntries(HUNG_FRONT_TYPES.map(k => {
    const behind = shutIn && !FRONT_TYPES[k].motion ? `${FRONT_TYPES[k].name}: ${shutIn}` : null;
    const refusal = k === front.type ? null : carried && carried !== true ? carried.blocked : behind ?? frontTypeRefusal(k, { ...(door ?? front), y1: Math.min((door ?? front).y1, design.h) }, design.d, !!front.glass);
    return ['type-' + k, refusal ? blocked(refusal) : true];
  })) : undefined;
  return {
    size: true, open: type.motion ? true : STAYS_SHUT,
    ...(types ? { type: true, ...types } : {}),
    // A pair hangs one leaf each side: a leaf of it has no side to choose (as on every kind).
    ...(tools.hingeSide ? { hingeSide: pair ? blocked('A pair hangs one door on each side.') : true } : {}),
    ...(divide && oneBay ? { divide: true } : {}), ...(fault?.problem === 'tall' && oneBay ? { shelve: true } : {}),
    ...(tools.leaves && !divide ? { leaves1: count(1), leaves2: count(2) } : {}),
    ...(joins.includes('up') ? { joinUp: true } : {}), ...(joins.includes('down') ? { joinDown: true } : {}),
    ...(joins.includes('left') ? { joinLeft: true } : {}), ...(joins.includes('right') ? { joinRight: true } : {}),
    ...lookOf(front.type), ...(type.cut ? { material: true } : {}),
    ...(tools.leaves ? { leaves: carried ?? true } : {}),
    ...(over ? { separate: true } : {}),
    ...(tools.takeOff ? { takeOff: carried ?? true } : {}),
    ...(type.motion === FRONT_TYPES.hinged.motion ? { details: true } : {}),
  };
}

/** Whether a door stands before a fitting with a front of its own (door-contents.ts): a drawer in a wardrobe with doors. */
export const fittingBehindDoor = (studioCtx: StudioContext, design: EditorDesign, bay: number, index: number) => design.doors !== 'none' && frontsBehindDoors(studioCtx, design,
  createWardrobeGeometry(studioCtx, () => ({ ...design, sel: 0, item: -1, divider: -1, space: null })).widths()).has(bay + '.' + index);

/** A chosen fitting: open its front when it carries one that moves (a drawer, a pull-out, a dishwasher's door; a front it
 * hangs on the carcass is chosen as a front), the side of a single door or upright handle it carries, its front's own
 * decor, style and handle where the front is cut from board. A drawer a door covers has a plain board with a finger grip. */
export function fittingCapabilities(studioCtx: StudioContext, design: EditorDesign, bay: number, index: number): FittingCapabilities {
  const it = design.secs[bay]?.[index];
  if (!it) return { size: true, duplicate: true, remove: true, stores: true };
  const type = fittingFrontType(it.k), front = itemFrontTools(design, it);
  const moves = !hangsItsFront(it.k) && (hasTrait(it.k, 'pullout') || (!!type && FRONT_TYPES[type].motion !== null));
  const look = type && carriesFront(design, it) ? lookOf(type, fittingBehindDoor(studioCtx, design, bay, index) ? blocked('Behind a door it is a plain board with a finger grip') : true) : {};
  const side = front.side && (front.side === 'handle' || itemDoorLeaves(studioCtx, design, bay, index) === 1);
  return { ...(moves ? { open: true } : look.front ? { open: STAYS_SHUT } : {}), ...(side ? { side: true } : {}), size: true, ...look, ...(front.ownDecor ? { material: true } : {}),
    duplicate: true, remove: true, stores: true };
}

/** A chosen board: a divider is sized, copied and removed; the shelf board an opening brings with it (board-focus.ts) is
 * sized and removed, its two rooms joined; a shelf item (a loose shelf board, a Shelves fitting's shelf) is copied and
 * held on pins or fixed too (`shelf`: it is one). */
export function boardCapabilities(kind: 'divider' | 'shelf', shelf = false, held: string | null = null): BoardCapabilities {
  return { size: true, ...(kind === 'divider' || shelf ? { duplicate: true } : {}), ...(shelf ? { held: held ? blocked(held) : true } : {}), remove: true };
}
