import { FURNITURE } from '../furniture/furniture';
import { MAX_LEAVES } from './front-styles';
/** Selection-specific editing commands, independent of DOM and viewport layout. */
/** Furniture tools act on the selected piece. Moving needs no tool: drag the furniture, item or divider. */
/** @param {import('../furniture/furniture').FurnitureModule} module */
const toolsOf = module => [...(module.autoDesign ? [['auto', 'Auto design']] : []), ['add-item', 'Add'], ['resize', 'Size'],
    ...(module.sketch ? [['sketch', 'Sketch', 'Redraw it as a sketch']] : []), ['make', 'Make', 'Make: every part, measured'], ['drawings', 'Drawings'], ['more', 'More']];
/** More: open or close every front of the piece (a preview: not an undo step, never saved), the piece's finish (its
 * boards), its doors and handles (where its doors are laid out and drawn too). The same on every kind of furniture. */
const menusOf = () => ({ more: [['open-fronts', 'Open / close'], ['fronts', 'Finish'], ['handles', 'Doors & handles'], ['duplicate', 'Duplicate'], ['reset', 'Reset'], ['remove', 'Remove']] });
const actions = {
    // Nothing selected in Furniture: Add opens one sheet with a tab per kind of furniture; a piece is selected by tapping it.
    none: [['add', 'Add'], ['more', 'More']],
    // Nothing selected in Studio: Add opens one sheet with a tab per part of the room (walls and rooms, a ceiling shape, a fixture).
    studio: [['new', 'Add', 'Add to the room']],
    // A selected piece of furniture: its kind's tools (the context is its furniture kind).
    ...Object.fromEntries(FURNITURE.map(m => [m.key, toolsOf(m)])),
    // A sink or hob placed on its own has no inside or fronts: it is sized, copied or removed.
    installation: [['new', 'Add', 'Add cabinet'], ['resize', 'Size'], ['fronts', 'Finish'], ['more', 'More']],
    fixture: [['new', 'Add', 'Add cabinet'], ['resize', 'Size'], ['duplicate', 'Duplicate'], ['remove', 'Remove']],
    // Make, open on a piece: Done goes back to Furniture; the piece taken apart, its doors solid or as outlines, its
    // measurements on or off; View holds the square views, the looks and part numbers; Parts lists every part.
    make: [['make-done', 'Done'], ['make-assembly', 'Assembly'], ['make-fronts', 'Fronts'], ['make-measures', 'Sizes'], ['make-view', 'View'], ['make-parts', 'Parts']],
    // A selected item or divider: Open/Close first for a front that moves (a drawer, a kitchen door), the side its door
    // hangs on or its handle is pulled from, then size, its front's material, duplicate, remove, more. Each shows only
    // where the chosen fitting has it (front-actions.ts leafToolState).
    item: [['open-drawer', 'Open', 'Open or close this front'], ['item-hinge', 'Hinge side', 'Hang on the other side'], ['resize', 'Size'],
        ['drawer-material', 'Material', 'Finish for this front'], ['duplicate', 'Duplicate'], ['remove', 'Remove'], ['more', 'More']],
    divider: [['resize', 'Size'], ['duplicate', 'Duplicate'], ['remove', 'Remove']],
    // The shelf board an opening brings with it (board-focus.ts): Size is the room under it, Remove joins its two rooms.
    shelf: [['resize', 'Size'], ['remove', 'Remove']],
    // A chosen door leaf: every action is scoped strictly to this selected door leaf.
    leaf: [['leaf-open', 'Open', 'Open or close this door'], ['leaf-hinge', 'Hinge side', 'Hang on the other side'],
        ['leaf-style', 'Style', 'Door style'], ['leaf-handle', 'Handle', 'Handle for this door'],
        ['leaf-material', 'Material', 'Finish for this door'], ['leaf-leaves', 'Doors', 'Shape this door'],
        ['leaf-facts', 'Details', 'Door details']],
    // Size contains the wall's outline editor and dimension controls.
    wall: [['new', 'Add', 'Add to wall'], ['wall-size', 'Size'], ['wall-paint', 'Paint / Finish'], ['more', 'More']],
    opening: [['opening-size', 'Size'], ['remove', 'Remove']],
    // A ceiling is drawn and sized in the same Size section.
    ceiling: [['ceiling-size', 'Size'], ['flip', 'Flip'], ['remove', 'Remove']],
};
/** @param {string} _key @returns {boolean} */
const allAllowed = _key => true;
/** The menus of each kind of furniture's tools, by its furniture kind. */
export const furnitureMenus = Object.fromEntries(FURNITURE.map(m => [m.key, menusOf()]));
/** The More menu of each kind of furniture, by its furniture kind. */
export const furnitureMoreActions = Object.fromEntries(FURNITURE.map(m => [m.key, menusOf().more]));
export function furnitureMoreActionsFor(selection, allowed = allAllowed) {
    return furnitureMoreActions[selection]?.filter(([key]) => allowed(key));
}
export function furnitureMoreFor(selection, compact = false, allowed = allAllowed) {
    const menu = furnitureMenus[selection]?.more;
    if (!menu) return undefined;
    const items = compact && actions[selection]?.some(([key]) => key === 'auto') ? [['auto', 'Auto design'], ...menu] : menu;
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
export const itemMoreActions = [['stores', 'Stores']];
/** A chosen leaf's Doors menu: its door hung as one leaf up to MAX_LEAVES side by side; separated back into one door per
 * space (offered on a door over several); or taken off. Draw doors lives in piece-level Doors & handles. */
export const leafCountActions = [...Array.from({ length: MAX_LEAVES }, (_, n) => ['leaves-' + (n + 1), n ? n + 1 + ' doors' : '1 door']),
    ['leaf-separate', 'Separate doors'], ['leaves-0', 'Take door off']];
/** Make's View menu: the camera squared on the piece, how its boards look, and part numbers beside it. */
export const makeViewActions = [['view-iso', '3D'], ['view-front', 'Front'], ['view-side', 'Side'], ['view-top', 'Top'],
    ['look-lines', 'Lines'], ['look-material', 'Material'], ['look-xray', 'X-ray'], ['make-open', 'Open doors'], ['make-numbers', 'Part numbers'], ['make-apart', 'Take apart']];
export const makeViewActionsFor = (allowed = allAllowed) => makeViewActions.filter(([key]) => allowed(key));
export const leafCountActionsFor = (allowed = allAllowed) => leafCountActions.filter(([key]) => allowed(key));
export function moreActionsFor(selection, allowed = allAllowed) {
    const list = furnitureMenus[selection]?.more
        ?? ({ installation: installationMoreActions, item: itemMoreActions, wall: wallMoreActions, studio: studioMoreActions }[selection])
        ?? wardrobeMoreActions;
    return list.filter(([key]) => allowed(key));
}
/** Actions whose button opens fields in a popover instead of running a command. */
export const fieldActions = ['leaf-facts'];
/** Selections whose toolbar is a piece of furniture's: one per furniture kind. */
export const furnitureContexts = FURNITURE.map(m => m.key);
/** @param {string} selection
 * @param {import('../pieces/piece-model').Capabilities} [capabilities] */
export function contextualActions(selection, capabilities, compact = false, allowed = allAllowed) {
    const type = roomPieceType[selection], tools = type ? capabilities ? roomPieceActions(type, capabilities) : [] : actions[selection] || actions.none;
    const base = [...(compact && furnitureMenus[selection] ? tools.filter(([key]) => key !== 'auto') : tools), ['undo', 'Undo'], ['redo', 'Redo']];
    return base.filter(([key]) => allowed(key));
}
