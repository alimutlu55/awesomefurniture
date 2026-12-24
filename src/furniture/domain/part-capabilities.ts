import type { FrontTypeKey } from '../../design/domain/wardrobe/front-settings';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { furnitureTraits } from '../../design/domain/furniture/furniture-traits';
import type { FurnitureModule } from './furniture-module';
import { carriesFront, itemFrontTools, itemDoorLeaves, opensAFront } from './drawings/fronts';
import { FRONT_TYPES, fittingFrontType } from './wardrobe/front-types';
import { hasTrait } from '../../design/domain/wardrobe/fittings';
import { hangsItsFront } from './kitchen/fitting-fronts';
import { frontsBehindDoors } from './wardrobe/door-contents';
import { createWardrobeGeometry } from './geometry/wardrobe-geometry.js';
import { pieceForm } from '../../design/domain/kitchen/kitchen-units';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/**
 * What each part of a piece can do, read from the model (D7): a piece, a front hung on its carcass, a fitting, a board. The
 * toolbar is built from these, in one fixed order (contextual-actions.js), as a room piece's is from its capabilities: a
 * capability that is absent hides its tool; one that is present but blocked shows the tool with the reason it cannot be
 * used now. Nothing here names a kind of furniture: what truly differs by kind is the furniture module's (Auto design,
 * Sketch).
 */
export type Can = true | { readonly blocked: string };
export const blocked = (reason: string): Can => ({ blocked: reason });

export interface PieceCapabilities {
  /** Legs & top: what it stands on, its top board and the strips that close the gap to a wall. */
  readonly legsTop?: Can;
  readonly autoDesign?: Can; readonly addInside?: Can; readonly size: Can; readonly sketch?: Can; readonly make?: Can; readonly drawings?: Can;
  readonly open?: Can; readonly finish?: Can; readonly doors?: Can; readonly duplicate: Can; readonly reset?: Can; readonly remove: Can;
  /** It turns where it stands: the room says so of a piece in it (cabinet-piece.ts), as a hung one does not. */
  readonly turn?: Can;
}
export interface FittingCapabilities {
  /** The front it carries has a style and handle of its own, as a door does. */
  readonly front?: Can; readonly style?: Can; readonly handle?: Can;
  readonly open?: Can; readonly side?: Can; readonly size: Can; readonly material?: Can; readonly duplicate: Can; readonly remove: Can; readonly stores: Can;
}
export interface BoardCapabilities { readonly size: Can; readonly duplicate?: Can; readonly held?: Can; readonly remove: Can }

/** What every piece of a kind can do, before its design is read: the kind states Auto design and Sketch, and a kind whose base and top are
 * its run's (a kitchen unit's plinth and worktop) has no Legs & top. */
export function moduleCapabilities(module: Pick<FurnitureModule, 'autoDesign' | 'sketch' | 'sharedPlinth'>): PieceCapabilities {
  return { ...(module.autoDesign ? { autoDesign: true } : {}), ...(module.sharedPlinth ? {} : { legsTop: true }), addInside: true, size: true, ...(module.sketch ? { sketch: true } : {}), make: true, drawings: true,
    open: true, finish: true, doors: true, duplicate: true, reset: true, remove: true };
}

/** A piece: derived from its physical form (cabinet, single cut board, or worktop appliance). On a cabinet, Open / close
 * is blocked while nothing on it opens (an oven, a microwave or a hood alone). */
export function pieceCapabilities(studioCtx: StudioContext, design: EditorDesign): PieceCapabilities {
  const form = pieceForm(design);
  if (form === 'board') return { size: true, finish: true, duplicate: true, remove: true };
  if (form === 'appliance') return { size: true, duplicate: true, remove: true };
  return { ...moduleCapabilities(furnitureTraits(design)), open: opensAFront(studioCtx, design) ? true : blocked('Nothing on it opens') };
}

export const widthsOf = (studioCtx: StudioContext, design: EditorDesign) => createWardrobeGeometry(studioCtx, () => design).widths();

/** Open on a front that does not move (a fixed panel): shown, as on every front, with why it cannot be used. */
export const STAYS_SHUT = blocked('A fixed panel does not open');

/** The style and handle a front of this type takes, and Front, the tool that opens them: read from its type alone, so a
 * drawer's front and a door's offer the same (`shown`: why it takes neither now). */
export function lookOf(key: FrontTypeKey, shown: Can = true): Pick<FittingCapabilities, 'front' | 'style' | 'handle'> {
  const { cut, tools } = FRONT_TYPES[key];
  return { ...(cut || tools.handle ? { front: shown } : {}), ...(cut ? { style: shown } : {}), ...(tools.handle ? { handle: shown } : {}) };
}

const behindDoor = (studioCtx: StudioContext, design: EditorDesign, bay: number, index: number) => design.doors !== 'none' && frontsBehindDoors(studioCtx, design,
  createWardrobeGeometry(studioCtx, () => design).widths()).has(bay + '.' + index);

/** A chosen fitting: open its front when it carries one that moves (a drawer, a pull-out, a dishwasher's door; a front it
 * hangs on the carcass is chosen as a front), the side of a single door or upright handle it carries, its front's own
 * decor, style and handle where the front is cut from board. A drawer a door covers has a plain board with a finger grip. */
export function fittingCapabilities(studioCtx: StudioContext, design: EditorDesign, bay: number, index: number): FittingCapabilities {
  const it = design.secs[bay]?.[index];
  if (!it) return { size: true, duplicate: true, remove: true, stores: true };
  const type = fittingFrontType(it.k), front = itemFrontTools(design, it);
  const moves = !hangsItsFront(it.k) && (hasTrait(it.k, 'pullout') || (!!type && FRONT_TYPES[type].motion !== null));
  const look = type && carriesFront(design, it) ? lookOf(type, behindDoor(studioCtx, design, bay, index) ? blocked('Behind a door it is a plain board with a finger grip') : true) : {};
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
