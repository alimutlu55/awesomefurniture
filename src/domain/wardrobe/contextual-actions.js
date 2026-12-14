import { FURNITURE } from '../furniture/furniture';
import { MAX_LEAVES } from './front-styles';
import { moduleCapabilities } from '../furniture/part-capabilities';
/** Selection-specific editing commands, independent of DOM and viewport layout. */
/** Furniture tools act on the selected piece. Moving needs no tool: drag the furniture, item or divider. */
/**
 * The tools of each part of a piece, in one fixed order, each with the capability it needs (part-capabilities.ts, D7):
 * a piece, a front hung on its carcass, a fitting, a board. A part's toolbar is these tools filtered by what it can do, as
 * a room piece's is (roomPieceActions): the same tools in the same order on every kind of furniture.
 */
const PART_TOOLS = {
    // A selected piece, in priority order (MAX_BAR_TOOLS show, the rest lead More): Auto design where its kind has it, Add
    // item (its inside), Size, Make, Finish (its boards), then Sketch where its kind has it.
    piece: [['auto', 'Auto design', undefined, 'autoDesign'], ['add-item', 'Fittings', undefined, 'addInside'], ['resize', 'Size', undefined, 'size'],
        ['make', 'Make', 'Make: every part, measured', 'make'], ['fronts', 'Finish', undefined, 'finish'], ['sketch', 'Sketch', 'Redraw it as a sketch', 'sketch'], ['more', 'More']],
    /** More: open or close every front of the piece (a preview: not an undo step, never saved), its technical drawings,
     * its doors and handles (where its doors are laid out and drawn too), duplicate, reset, remove. */
    pieceMore: [['open-fronts', 'Open / close', undefined, 'open'], ['drawings', 'Drawings', undefined, 'drawings'], ['handles', 'Doors & handles', undefined, 'doors'],
        ['duplicate', 'Duplicate', undefined, 'duplicate'], ['reset', 'Reset', undefined, 'reset'], ['remove', 'Remove', undefined, 'remove']],
    // A chosen front hung on the carcass (a door leaf, a fitting's door or flap): every action is scoped to it.
    front: [['leaf-open', 'Open', 'Open or close this door', 'open'], ['leaf-hinge', 'Hinge side', 'Hang on the other side', 'hingeSide'],
        ['leaf-style', 'Style', 'Door style', 'style'], ['leaf-handle', 'Handle', 'Handle for this door', 'handle'],
        ['leaf-material', 'Finish', 'Finish for this door', 'material'], ['leaf-leaves', 'Doors', 'Shape this door', 'leaves'],
        ['leaf-facts', 'Details', 'Door details', 'details'], ['leaf-remove', 'Remove', 'Take this door off', 'takeOff']],
    // A chosen fitting, in priority order: Open first for a front it carries that moves (a drawer, a pull-out), then size, its
    // front's material, duplicate, remove, the side its door hangs on or its handle is pulled from, more (what it stores).
    fitting: [['open-drawer', 'Open', 'Open or close this front', 'open'], ['resize', 'Size', undefined, 'size'],
        ['drawer-material', 'Finish', 'Finish for this front', 'material'], ['duplicate', 'Duplicate', undefined, 'duplicate'], ['remove', 'Remove', undefined, 'remove'],
        ['item-hinge', 'Hinge side', 'Hang on the other side', 'side'], ['more', 'More']],
    fittingMore: [['stores', 'Stores', undefined, 'stores']],
    // A chosen board: a divider, or the shelf board an opening brings with it (board-focus.ts: Size is the room under it,
    // Remove joins its two rooms).
    board: [['resize', 'Size', undefined, 'size'], ['duplicate', 'Duplicate', undefined, 'duplicate'], ['shelf-held', 'Held', 'Held on pins or fixed', 'held'],
        ['remove', 'Remove', undefined, 'remove']],
};
/** The part a selection is: a piece of any furniture kind, a front (`leaf`), a fitting (`item`), a board. */
const partOf = selection => FURNITURE.some(m => m.key === selection) ? 'piece' : { leaf: 'front', item: 'fitting', divider: 'board', shelf: 'board' }[selection];
/** What a part can do when no design is read: every tool of its kind (a piece's kind states Auto design and Sketch). */
const DEFAULT_CAPABILITIES = {
    front: { open: true, hingeSide: true, style: true, handle: true, material: true, leaves: true, separate: true, takeOff: true, details: true },
    fitting: { open: true, side: true, size: true, material: true, duplicate: true, remove: true, stores: true },
    divider: { size: true, duplicate: true, remove: true },
    shelf: { size: true, remove: true },
};
const capabilitiesOf = (selection, capabilities) => capabilities
    ?? (partOf(selection) === 'piece' ? moduleCapabilities(FURNITURE.find(m => m.key === selection)) : DEFAULT_CAPABILITIES[partOf(selection) === 'board' ? selection : partOf(selection)]);
/** A part's tools from `list`, those it can do (`more` stays when its menu has any).
 * @param {readonly (readonly (string | undefined)[])[]} list @param {object} can @param {readonly unknown[]} [more]
 * @returns {string[][]} */
const partTools = (list, can, more = []) => list.filter(([key, , , need]) => need ? can[need] : key !== 'more' || more.length).map(([key, label, name]) => name ? [key, label, name] : [key, label]);
/** Why a part's tool cannot be used now (its capability is blocked), or undefined.
 * @param {string} selection @param {object | undefined} capabilities @param {string} key @returns {string | undefined} */
export function blockedReason(selection, capabilities, key) {
    const part = partOf(selection), can = part && capabilitiesOf(selection, capabilities);
    const need = can && [...PART_TOOLS[part] ?? [], ...PART_TOOLS[part + 'More'] ?? [], ...leafCountTools].find(([k]) => k === key)?.[3];
    const value = need ? can[need] : undefined;
    return value && typeof value === 'object' ? value.blocked : undefined;
}
const actions = {
    // Nothing selected in Furniture: Add opens one sheet with a tab per kind of furniture; a piece is selected by tapping it.
    none: [['add', 'Add furniture'], ['more', 'More']],
    // Nothing selected in Studio: Add opens one sheet with a tab per part of the room (walls and rooms, a ceiling shape, a fixture).
    studio: [['new', 'Add to room']],
    // A sink or hob placed on its own has no inside or fronts: it is sized, copied or removed.
    installation: [['new', 'Add cabinet'], ['resize', 'Size'], ['fronts', 'Finish'], ['more', 'More']],
    fixture: [['new', 'Add cabinet'], ['resize', 'Size'], ['duplicate', 'Duplicate'], ['remove', 'Remove']],
    // Make, open on a piece: Done goes back to Furniture; the piece taken apart, its doors solid or as outlines, its
    // measurements on or off; View holds the square views, the looks and part numbers; Parts lists every part.
    make: [['make-done', 'Done'], ['make-assembly', 'Assembly'], ['make-fronts', 'Fronts'], ['make-measures', 'Sizes'], ['make-view', 'View'], ['make-parts', 'Parts']],
    // Size contains the wall's outline editor and dimension controls.
    wall: [['new', 'Add to wall'], ['wall-size', 'Size'], ['wall-paint', 'Paint'], ['more', 'More']],
    opening: [['opening-size', 'Size'], ['remove', 'Remove']],
    // A ceiling is drawn and sized in the same Size section.
    ceiling: [['ceiling-size', 'Size'], ['flip', 'Flip'], ['remove', 'Remove']],
};
/** @param {string} _key @returns {boolean} */
const allAllowed = _key => true;
/** The menus of each kind of furniture's tools, by its furniture kind (its More: what every piece of the kind can do). */
export const furnitureMenus = Object.fromEntries(FURNITURE.map(m => [m.key, { more: partTools(PART_TOOLS.pieceMore, moduleCapabilities(m)) }]));
/** The More menu of each kind of furniture, by its furniture kind. */
export const furnitureMoreActions = Object.fromEntries(FURNITURE.map(m => [m.key, furnitureMenus[m.key].more]));
/** @param {string} selection @param {(key: string) => boolean} [allowed] @param {object} [capabilities] @returns {string[][] | undefined} */
export function furnitureMoreActionsFor(selection, allowed = allAllowed, capabilities) {
    return furnitureMoreFor(selection, false, allowed, capabilities);
}
/** A piece's More: what it can do of its kind's More (Open / close stays, blocked, when nothing on it opens); on a phone
 * Auto design first. */
/** @param {string} selection @param {boolean} [compact] @param {(key: string) => boolean} [allowed] @param {object} [capabilities] @returns {string[][] | undefined} */
export function furnitureMoreFor(selection, compact = false, allowed = allAllowed, capabilities) {
    if (partOf(selection) !== 'piece') return undefined;
    const can = capabilitiesOf(selection, capabilities), menu = partTools(PART_TOOLS.pieceMore, can);
    const items = compact && can.autoDesign ? [['auto', 'Auto design'], ...menu] : menu;
    return items.filter(([key]) => allowed(key));
}
export const wardrobeMoreActions = furnitureMoreActions.wardrobe;
export const studioMoreActions = [];
export const wallMoreActions = [['split', 'Split'], ['remove', 'Remove wall']];
export const installationMoreActions = [['duplicate', 'Duplicate'], ['remove', 'Remove']];
/** @param {import('../pieces/piece-model').Capabilities} capabilities */
export function roomPieceMoreActions(capabilities, allowed = allAllowed) {
    const items = [...(capabilities.turnable ? [['turn', 'Turn 90°']] : []), ...(capabilities.duplicable ? [['duplicate', 'Duplicate']] : []), ['remove', 'Remove']];
    return items.filter(([key]) => allowed(key));
}
const roomPieceType = {
    'room-fixture': ['fixture-type', 'Type', 'How it is fitted'],
    'room-furnishing': ['furnishing-type', 'Type', 'Its size'],
};
/** @param {string[]} type
 * @param {import('../pieces/piece-model').Capabilities} capabilities */
function roomPieceActions(type, capabilities) {
    return [...(capabilities.typed ? [type] : []), ...(capabilities.resizable ? [['fixture-size', 'Size']] : []),
        ...(capabilities.finishable ? [['fixture-finish', 'Finish']] : []), ['more', 'More']];
}
export const itemMoreActions = partTools(PART_TOOLS.fittingMore, DEFAULT_CAPABILITIES.fitting);
/** A chosen leaf's Doors menu: its door hung as one leaf up to MAX_LEAVES side by side; separated back into one door per
 * space (offered on a door over several); or taken off. Draw doors lives in piece-level Doors & handles. */
const leafCountTools = [...Array.from({ length: MAX_LEAVES }, (_, n) => ['leaves-' + (n + 1), n ? n + 1 + ' doors' : '1 door', undefined, 'leaves']),
    ['leaf-separate', 'Separate doors', undefined, 'separate'], ['leaves-0', 'Take door off', undefined, 'takeOff']];
export const leafCountActions = partTools(leafCountTools, DEFAULT_CAPABILITIES.front);
/** Make's View menu: the camera squared on the piece, how its boards look, and part numbers beside it. */
export const makeViewActions = [['view-iso', '3D'], ['view-front', 'Front'], ['view-side', 'Side'], ['view-top', 'Top'],
    ['look-lines', 'Lines'], ['look-material', 'Finish'], ['look-xray', 'X-ray'], ['make-open', 'Open doors'], ['make-numbers', 'Part numbers'], ['make-apart', 'Take apart']];
export const makeViewActionsFor = (allowed = allAllowed) => makeViewActions.filter(([key]) => allowed(key));
/** @param {(key: string) => boolean} [allowed] @param {object} [capabilities] */
export const leafCountActionsFor = (allowed = allAllowed, capabilities = undefined) => partTools(leafCountTools, capabilities ?? DEFAULT_CAPABILITIES.front).filter(([key]) => allowed(key));
/** @param {string} selection @param {(key: string) => boolean} [allowed] @param {object} [capabilities] @returns {string[][] | undefined} */
export function moreActionsFor(selection, allowed = allAllowed, capabilities) {
    const list = furnitureMoreFor(selection, false, allAllowed, capabilities)
        ?? (partOf(selection) === 'fitting' ? partTools(PART_TOOLS.fittingMore, capabilitiesOf(selection, capabilities)) : undefined)
        ?? ({ installation: installationMoreActions, wall: wallMoreActions, studio: studioMoreActions }[selection])
        ?? wardrobeMoreActions;
    return list.filter(([key]) => allowed(key));
}
/** Every tool a person has, as `context:tool`: each part's tools and menus, the room's, and Make's. What an agent reaches
 * is held to this list (application/spec/agent-reach.ts), so a new tool here is one an agent must reach too.
 * @returns {string[]} */
export function personTools() {
    const keys = list => list.map(([key]) => key).filter(key => key !== 'more');
    const contexts = {
        piece: [...PART_TOOLS.piece, ...PART_TOOLS.pieceMore], front: [...PART_TOOLS.front, ...leafCountTools],
        fitting: [...PART_TOOLS.fitting, ...PART_TOOLS.fittingMore], board: PART_TOOLS.board,
        none: actions.none, studio: actions.studio, installation: [...actions.installation, ...installationMoreActions],
        fixture: [...actions.fixture, ...Object.values(roomPieceType), ['fixture-size'], ['fixture-finish'], ['turn']],
        make: [...actions.make, ...makeViewActions], wall: [...actions.wall, ...wallMoreActions], opening: actions.opening, ceiling: actions.ceiling,
    };
    return Object.entries(contexts).flatMap(([context, list]) => [...new Set(keys(list))].map(key => context + ':' + key));
}
/** Actions whose button opens fields in a popover instead of running a command. */
export const fieldActions = ['leaf-facts'];
/** Selections whose toolbar is a piece of furniture's: one per furniture kind. */
export const furnitureContexts = FURNITURE.map(m => m.key);
/** The tools a selection shows: a part's from what it can do (`capabilities`: a room piece's, or a piece's, front's,
 * fitting's or board's from part-capabilities.ts; absent: every tool of its kind), anything else its own list.
 * @param {string} selection
 * @param {object} [capabilities] */
export function contextualActions(selection, capabilities, compact = false, allowed = allAllowed) {
    const { bar, overflow, more } = barOf(selection, capabilities, compact, allowed);
    return [...bar, ...(more || overflow.length ? [['more', 'More']] : []), ['undo', 'Undo'], ['redo', 'Redo']].filter(([key]) => allowed(key));
}
/** The most tools a selection's bar shows beside More, Undo and Redo. A selection lists its tools in priority order: the
 * first MAX_BAR_TOOLS show and the rest go into More in that order, ahead of More's own, so a bar stays this long however
 * many tools its selection gains. Make is a mode with a bar of its own, not a selection's tools. */
export const MAX_BAR_TOOLS = 5;
const OWN_BAR = ['make'];
/** A selection's tools in priority order, split at MAX_BAR_TOOLS: those on the bar, those that go into More (`overflow`),
 * and whether the selection has a More of its own (`more`). */
function barOf(selection, capabilities, compact, allowed) {
    const type = roomPieceType[selection], part = partOf(selection), can = part && capabilitiesOf(selection, capabilities);
    const tools = type ? capabilities ? roomPieceActions(type, capabilities) : [] : part
        ? partTools(PART_TOOLS[part], can, part === 'piece' ? PART_TOOLS.pieceMore : part === 'fitting' ? PART_TOOLS.fittingMore : [])
        : actions[selection] || actions.none;
    const listed = (compact && part === 'piece' ? tools.filter(([key]) => key !== 'auto') : tools).filter(([key]) => key !== 'more' && allowed(key));
    const most = OWN_BAR.includes(selection) ? listed.length : MAX_BAR_TOOLS;
    return { bar: listed.slice(0, most), overflow: listed.slice(most), more: tools.some(([key]) => key === 'more') };
}
/** The tools of a selection that do not fit its bar (MAX_BAR_TOOLS), in priority order: they lead its More.
 * @param {string} selection @param {object} [capabilities] */
export const overflowActions = (selection, capabilities, compact = false, allowed = allAllowed) => barOf(selection, capabilities, compact, allowed).overflow;
/** Whether a selection has a More of its own (beside one that only holds the tools that did not fit its bar).
 * @param {string} selection @param {object} [capabilities] */
export const hasOwnMore = (selection, capabilities, compact = false, allowed = allAllowed) => barOf(selection, capabilities, compact, allowed).more;
