import type { EditorDesign } from '../wardrobe/editor-design';
import { furnitureModule } from './furniture';
import type { FurnitureModule } from './furniture-module';
import { hungFrontAt, itemFrontTools, itemDoorLeaves, opensAFront, type Front } from '../drawings/fronts';
import { FRONT_TYPES, fittingFrontType } from '../wardrobe/front-types';
import { fitting, hasTrait } from '../wardrobe/fittings';
import { hangsItsFront } from '../kitchen/fitting-fronts';
import { parseLeafKey } from '../wardrobe/front-styles';
import { doorAt } from '../wardrobe/door-shaping';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';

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
  readonly autoDesign?: Can; readonly addInside: Can; readonly size: Can; readonly sketch?: Can; readonly make: Can; readonly drawings: Can;
  readonly open: Can; readonly finish: Can; readonly doors: Can; readonly duplicate: Can; readonly reset: Can; readonly remove: Can;
}
export interface FrontCapabilities {
  readonly open?: Can; readonly hingeSide?: Can; readonly style?: Can; readonly handle?: Can; readonly material?: Can;
  readonly leaves?: Can; readonly separate?: Can; readonly takeOff?: Can; readonly details?: Can;
}
export interface FittingCapabilities {
  readonly open?: Can; readonly side?: Can; readonly size: Can; readonly material?: Can; readonly duplicate: Can; readonly remove: Can; readonly stores: Can;
}
export interface BoardCapabilities { readonly size: Can; readonly duplicate?: Can; readonly remove: Can }
export type PartCapabilities = PieceCapabilities | FrontCapabilities | FittingCapabilities | BoardCapabilities;

/** What every piece of a kind can do, before its design is read: the kind states only Auto design and Sketch. */
export function moduleCapabilities(module: Pick<FurnitureModule, 'autoDesign' | 'sketch'>): PieceCapabilities {
  return { ...(module.autoDesign ? { autoDesign: true } : {}), addInside: true, size: true, ...(module.sketch ? { sketch: true } : {}), make: true, drawings: true,
    open: true, finish: true, doors: true, duplicate: true, reset: true, remove: true };
}

/** A piece: its kind's tools, Open / close blocked while nothing on it opens (an oven, a microwave or a hood alone). */
export function pieceCapabilities(design: EditorDesign): PieceCapabilities {
  return { ...moduleCapabilities(furnitureModule(design)), open: opensAFront(design) ? true : blocked('Nothing on it opens') };
}

/** How many leaves hang in a front's opening side by side: a unit door's as it is split, a fitting's wide door as two. A
 * blind corner's door is one leaf beside its blind panel. */
export const frontLeafCount = (front: Front, key: string) => front.of ?? (parseLeafKey(key)?.leaf !== undefined && !front.corner ? 2 : 1);
const inPair = (front: Front, key: string) => frontLeafCount(front, key) > 1;

/** A chosen front hung on the carcass, by its key in the fronts model (drawings/fronts.ts Front.leaf). Its type says what it
 * can do (front-types.ts tools); a front its fitting hangs (a fridge's door) comes and goes with its fitting, so its leaves
 * and taking it off are its fitting's to decide. Absent: no front under that key (a sliding leaf opens and closes only). */
export function frontCapabilities(design: EditorDesign, key: string): FrontCapabilities {
  if (!parseLeafKey(key)) return { open: true };
  const front = hungFrontAt(design, key);
  if (!front?.type) return {};
  const type = FRONT_TYPES[front.type], tools = type.tools, item = front.item ? design.secs[front.item[0]]?.[front.item[1]] : undefined;
  const carried = item ? blocked(`It comes with its ${(fitting(item.k)?.zone.label ?? fitting(item.k)?.name ?? 'fitting').toLowerCase()}`) : undefined;
  const pair = inPair(front, key);
  const over = !item && (doorAt(design, createWardrobeGeometry(() => ({ ...design, sel: 0, item: -1, divider: -1, space: null })).widths(), key)?.openings.length ?? 0) > 1;
  return {
    ...(type.motion ? { open: true } : {}),
    // A pair hangs one leaf each side: a leaf of it has no side to choose (as on every kind).
    ...(tools.hingeSide && !pair ? { hingeSide: true } : {}),
    ...(type.cut ? { style: true, material: true } : {}),
    ...(tools.handle ? { handle: true } : {}),
    ...(tools.leaves ? { leaves: carried ?? true } : {}),
    ...(over ? { separate: true } : {}),
    ...(tools.takeOff ? { takeOff: carried ?? true } : {}),
    ...(type.motion === FRONT_TYPES.hinged.motion ? { details: true } : {}),
  };
}

/** A chosen fitting: open its front when it carries one that moves (a drawer, a pull-out, a dishwasher's door; a front it
 * hangs on the carcass is chosen as a front), the side of a single door or upright handle it carries, its front's own
 * decor where the front is cut from board. */
export function fittingCapabilities(design: EditorDesign, bay: number, index: number): FittingCapabilities {
  const it = design.secs[bay]?.[index];
  if (!it) return { size: true, duplicate: true, remove: true, stores: true };
  const type = fittingFrontType(it.k), front = itemFrontTools(design, it);
  const moves = !hangsItsFront(it.k) && (hasTrait(it.k, 'pullout') || (!!type && FRONT_TYPES[type].family === 'carried' && FRONT_TYPES[type].motion !== null));
  const side = front.side && (front.side === 'handle' || itemDoorLeaves(design, bay, index) === 1);
  return { ...(moves ? { open: true } : {}), ...(side ? { side: true } : {}), size: true, ...(front.ownDecor ? { material: true } : {}),
    duplicate: true, remove: true, stores: true };
}

/** A chosen board: a divider is sized, copied and removed; the shelf board an opening brings with it (board-focus.ts) is
 * sized and removed, its two rooms joined. */
export function boardCapabilities(kind: 'divider' | 'shelf'): BoardCapabilities {
  return { size: true, ...(kind === 'divider' ? { duplicate: true } : {}), remove: true };
}
