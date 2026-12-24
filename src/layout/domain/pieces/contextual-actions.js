import { MAX_LEAVES } from '../../../design/domain/wardrobe/front-settings';
import { FURNITURE } from '../../../furniture/domain/furniture';
import { moduleCapabilities } from '../../../furniture/domain/part-capabilities';
import { onSectionPage, opensSection } from './left-bar-sections';
/** Selection-specific editing commands, independent of DOM and viewport layout. */
/** Furniture tools act on the selected piece. Moving needs no tool: drag the furniture, item or divider. */
/**
 * The tools of each part of a piece, in one fixed order, each with the capability it needs (part-capabilities.ts, D7):
 * a piece, a front hung on its carcass, a fitting, a board. A part's toolbar is these tools filtered by what it can do, as
 * a room piece's is (roomPieceActions): the same tools in the same order on every kind of furniture.
 */
const PART_TOOLS = {
    // A selected piece, ranked by how many people use each tool (production, 2026-12): its inside, Size, Make, Finish (its
    // boards), Fronts (its doors, laid out and drawn there too, and every front's style and handle), Legs & top (what it stands on, its top board and
    // the strips beside it, on a piece that has its own), then Auto design and Sketch where its kind has them and Open / close (every front of the piece: a preview, not an undo step, never saved). A phone's bar shows the first
    // of these (MAX_BAR_TOOLS) and the rest lead More.
    piece: [['add-item', 'Fittings', undefined, 'addInside'], ['resize', 'Size', undefined, 'size'], ['make', 'Make', 'Make: every part, measured', 'make'],
        ['fronts', 'Finish', undefined, 'finish'], ['handles', 'Fronts', undefined, 'doors'], ['legs-top', 'Legs & top', undefined, 'legsTop'],
        ['auto', 'Auto design', undefined, 'autoDesign'],
        ['sketch', 'Sketch', 'Redraw it as a sketch', 'sketch'], ['open-fronts', 'Open / close', undefined, 'open'], ['more', 'More']],
    /** More: duplicate, its technical drawings, reset. Remove is the bin beside the piece's name (removeTool). */
    pieceMore: [['duplicate', 'Duplicate', undefined, 'duplicate'], ['drawings', 'Drawings', undefined, 'drawings'], ['reset', 'Reset', undefined, 'reset'],
        ['remove', 'Remove', undefined, 'remove']],
    // A chosen front hung on the carcass (a door leaf, a fitting's door or flap): every action is scoped to it. Its bar is a
    // drawer's (`fitting`), tool for tool, on every front and every screen; what only a door can do is in its More.
    front: [['resize', 'Size', undefined, 'size'], ['leaf-front', 'Front', 'Style and handle for this door', 'front'],
        ['leaf-material', 'Finish', 'Finish for this door', 'material'], ['leaf-open', 'Open', 'Open or close this door', 'open'], ['more', 'More'],
        ['leaf-remove', 'Remove', 'Take this door off', 'takeOff']],
    // What puts a door grown too large right comes first, then how many hang in its opening (1 to MAX_LEAVES).
    frontMore: [['leaf-divide', 'Add divider', undefined, 'divide'], ['leaf-shelf', 'Add shelf', undefined, 'shelve'],
        ...Array.from({ length: MAX_LEAVES }, (_, n) => ['leaves-' + (n + 1), n ? n + 1 + ' doors' : '1 door', undefined, 'leaves' + (n + 1)]),
        ['leaf-hinge', 'Hinge side', 'Hang on the other side', 'hingeSide'],
        ['leaf-join-up', 'Join above', undefined, 'joinUp'], ['leaf-join-down', 'Join below', undefined, 'joinDown'],
        ['leaf-join-left', 'Join left', undefined, 'joinLeft'], ['leaf-join-right', 'Join right', undefined, 'joinRight'],
        ['leaf-separate', 'Separate doors', undefined, 'separate'], ['leaf-facts', 'Details', 'Door details', 'details']],
    // A chosen fitting, in priority order: its size, its front's style and handle, its front's finish, Open for a front it
    // carries that moves (a drawer, a pull-out), what it stores, the side its handle is pulled from, a copy. Remove is the bin.
    fitting: [['resize', 'Size', undefined, 'size'], ['drawer-front', 'Front', 'Style and handle for this front', 'front'],
        ['drawer-material', 'Finish', 'Finish for this front', 'material'], ['open-drawer', 'Open', 'Open or close this front', 'open'],
        ['stores', 'Stores', 'What it stores', 'stores'], ['item-hinge', 'Hinge side', 'Hang on the other side', 'side'],
        ['duplicate', 'Duplicate', undefined, 'duplicate'], ['remove', 'Remove', undefined, 'remove']],
    fittingMore: [],
    // A chosen board: a divider, or the shelf board an opening brings with it (board-focus.ts: Size is the room under it,
    // Remove joins its two rooms).
    board: [['resize', 'Size', undefined, 'size'], ['duplicate', 'Duplicate', undefined, 'duplicate'], ['shelf-held', 'Held', 'Held on pins or fixed', 'held'],
        ['remove', 'Remove', undefined, 'remove']],
};
/** The part a selection is: a piece of any furniture kind, a front (`leaf`), a fitting (`item`), a board. */
const partOf = selection => FURNITURE.some(m => m.key === selection) ? 'piece' : { leaf: 'front', item: 'fitting', divider: 'board', shelf: 'board' }[selection];
/** What a part can do when no design is read: every tool of its kind (a piece's kind states Auto design and Sketch). */
const DEFAULT_CAPABILITIES = {
    front: { size: true, front: true, open: true, hingeSide: true, style: true, handle: true, material: true, leaves: true, leaves1: true, leaves2: true, takeOff: true, details: true },
    fitting: { front: true, style: true, handle: true, open: true, side: true, size: true, material: true, duplicate: true, remove: true, stores: true },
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
    const need = can && [...PART_TOOLS[part] ?? [], ...PART_TOOLS[part + 'More'] ?? []].find(([k]) => k === key)?.[3];
    const value = need ? can[need] : undefined;
    return value && typeof value === 'object' ? value.blocked : undefined;
}
const actions = {
    // Nothing selected in Furniture: Add opens one sheet with a tab per kind of furniture; a piece is selected by tapping it.
    none: [['add', 'Add furniture'], ['more', 'More']],
    // Nothing selected, one piece or several in the room: what is done to every piece at once. Add first, then the finish and
    // the fronts of all of them (the panels open with every piece picked), the drawings of the design.
    all: [['add', 'Add furniture'], ['all-finish', 'Finish', 'Finish for every piece'], ['all-doors', 'Fronts', 'Fronts for every piece'],
        ['drawings', 'Drawings'], ['more', 'More']],
    // Nothing selected and every piece stands in one run (a kitchen): the same as every piece at once, in a kitchen's words.
    // A size is a selected cabinet's; a kitchen short of its wall is fitted by the suggestion over the bar (next-steps.ts).
    run: [['add', 'Add', 'Add a cabinet'], ['all-finish', 'Finish', 'Finish for every cabinet'],
        ['all-doors', 'Fronts', 'Fronts for every cabinet'], ['drawings', 'Drawings'], ['more', 'More']],
    // Several pieces picked with Select several: lined up, copied, finished, given fronts or a user together.
    several: [['line-up', 'Line up', 'Line them up along the wall'], ['several-duplicate', 'Duplicate'], ['all-finish', 'Finish', 'Finish for these pieces'],
        ['all-doors', 'Fronts', 'Fronts for these pieces']],
    // A divider or shelf being placed (editor/door-mode.ts): its own row holds Cancel, Middle and Place.
    placing: [],
    // Nothing selected in Studio: the room as a whole. Add opens one sheet with a tab per part of the room; Size is its
    // inside length, width and ceiling height; Paint is every wall's. Another room or wall is in Add; the room's outline
    // is shaped in the 2D plan.
    studio: [['new', 'Add'], ['room-size', 'Size'], ['room-paint', 'Paint']],
    // A sink or hob placed on its own has no inside or fronts: it is sized, copied or removed.
    installation: [['new', 'Add cabinet'], ['resize', 'Size'], ['fronts', 'Finish'], ['more', 'More']],
    fixture: [['new', 'Add cabinet'], ['resize', 'Size'], ['duplicate', 'Duplicate'], ['remove', 'Remove']],
    // Make, open on a piece: Done goes back to Furniture; the piece taken apart, its doors solid or as outlines, its
    // measurements on or off; View holds the square views, the looks and part numbers; Parts lists every part.
    make: [['make-done', 'Done'], ['make-assembly', 'Assembly'], ['make-fronts', 'Fronts'], ['make-measures', 'Sizes'], ['make-view', 'View'], ['make-parts', 'Parts']],
    // Size contains the wall's outline editor and dimension controls.
    wall: [['new', 'Add'], ['wall-size', 'Size'], ['wall-paint', 'Paint'], ['split', 'Split'], ['remove', 'Remove wall']],
    // A window, an archway or a wall utility; a door also says how it opens.
    opening: [['opening-size', 'Size'], ['duplicate', 'Duplicate'], ['remove', 'Remove']],
    door: [['opening-size', 'Size'], ['door-opens', 'Opens'], ['duplicate', 'Duplicate'], ['remove', 'Remove']],
    // A built-in (room-part-tools.ts builtInKind) is drawn and sized in the same Size section. One that rises along its
    // wall turns round; a sloped ceiling goes to another wall instead, and is the one built-in a wall holds once.
    ceiling: [['ceiling-size', 'Size'], ['duplicate', 'Duplicate'], ['remove', 'Remove']],
    stairs: [['ceiling-size', 'Size'], ['flip', 'Flip'], ['remove', 'Remove']],
    slope: [['ceiling-size', 'Size'], ['slope-wall', 'Other wall'], ['remove', 'Remove']],
};
/** @param {string} _key @returns {boolean} */
const allAllowed = _key => true;
/** The menus of each kind of furniture's tools, by its furniture kind (its More: what every piece of the kind can do). */
export const furnitureMenus = Object.fromEntries(FURNITURE.map(m => [m.key, { more: partTools(PART_TOOLS.pieceMore, moduleCapabilities(m)) }]));
/** The More menu of each kind of furniture, by its furniture kind. */
export const furnitureMoreActions = Object.fromEntries(FURNITURE.map(m => [m.key, furnitureMenus[m.key].more]));
/** A piece's More: what it can do of its kind's More (Open / close stays, blocked, when nothing on it opens); tools that
 * did not fit the bar (such as Auto design) lead it via `overflowActions`. */
/** @param {string} selection @param {(key: string) => boolean} [allowed] @param {object} [capabilities] @returns {string[][] | undefined} */
export function furnitureMoreFor(selection, allowed = allAllowed, capabilities) {
    if (partOf(selection) !== 'piece') return undefined;
    const can = capabilitiesOf(selection, capabilities), menu = partTools(PART_TOOLS.pieceMore, can);
    return menu.filter(([key]) => allowed(key));
}
export const wardrobeMoreActions = furnitureMoreActions.wardrobe;
export const studioMoreActions = [];
/** More with nothing selected: the design as a whole. */
export const allMoreActions = [['share', 'Share']];
/** Tools: each changes what a tap on the furniture does until Done, whatever is selected. They stand in every More of
 * Furniture under Tools (the toolbar's drawer). Copy finish is the panels' Select: the pieces that take a finish. */
export const TOOL_ACTIONS = [['measure', 'Measure'], ['copy-finish', 'Copy finish'], ['select-several', 'Select several']];
/** The tools that take a part away. On a bar they are the bin beside the part's name, never a tool among the others. */
const REMOVE_TOOLS = ['remove', 'leaf-remove'];
/** @param {string} key */
export const isRemoveTool = key => REMOVE_TOOLS.includes(key);
export const installationMoreActions = [['duplicate', 'Duplicate'], ['remove', 'Remove']];
const roomPieceType = {
    'room-fixture': ['fixture-type', 'Type', 'How it is fitted'],
    'room-furnishing': ['furnishing-type', 'Type', 'Its size'],
};
/** The selections that are a loose piece of the room; what one can do is its piece's own (piece-model.ts). */
export const roomPieceContexts = Object.keys(roomPieceType);
/** @param {string[]} type
 * @param {import('./piece-model').Capabilities} capabilities */
function roomPieceActions(type, capabilities) {
    return [...(capabilities.typed ? [type] : []), ...(capabilities.resizable ? [['fixture-size', 'Size']] : []),
        ...(capabilities.finishable ? [['fixture-finish', 'Finish']] : []), ...(capabilities.turnable ? [['turn', 'Turn']] : []),
        ...(capabilities.duplicable ? [['duplicate', 'Duplicate']] : []), ['remove', 'Remove']];
}
export const itemMoreActions = partTools(PART_TOOLS.fittingMore, DEFAULT_CAPABILITIES.fitting);
/** Make's View menu: the camera squared on the piece, how its boards look, and part numbers beside it. */
export const makeViewActions = [['view-iso', '3D'], ['view-front', 'Front'], ['view-side', 'Side'], ['view-top', 'Top'],
    ['look-lines', 'Lines'], ['look-material', 'Finish'], ['look-xray', 'X-ray'], ['make-open', 'Open doors'], ['make-numbers', 'Part numbers'], ['make-apart', 'Take apart']];
export const makeViewActionsFor = (allowed = allAllowed) => makeViewActions.filter(([key]) => allowed(key));
/** @param {string} selection @param {(key: string) => boolean} [allowed] @param {object} [capabilities] @returns {string[][] | undefined} */
export function moreActionsFor(selection, allowed = allAllowed, capabilities) {
    const part = partOf(selection), own = part === 'front' ? PART_TOOLS.frontMore : part === 'fitting' ? PART_TOOLS.fittingMore : undefined;
    const list = furnitureMoreFor(selection, allAllowed, capabilities)
        ?? (own && partTools(own, capabilitiesOf(selection, capabilities)))
        ?? ({ installation: installationMoreActions, studio: studioMoreActions, all: allMoreActions, run: allMoreActions, none: [], several: [], placing: [] }[selection])
        ?? wardrobeMoreActions;
    return list.filter(([key]) => allowed(key));
}
/** Every tool a person has, as `context:tool`: each part's tools and menus, the room's, and Make's. What an agent reaches
 * is held to this list (assistants/app/agent-reach.ts), so a new tool here is one an agent must reach too.
 * @returns {string[]} */
export function personTools() {
    const keys = list => list.map(([key]) => key).filter(key => key !== 'more');
    const contexts = {
        piece: [...PART_TOOLS.piece, ...PART_TOOLS.pieceMore, ...BESIDE_ONLY.piece], front: [...PART_TOOLS.front, ...PART_TOOLS.frontMore],
        fitting: [...PART_TOOLS.fitting, ...PART_TOOLS.fittingMore], board: PART_TOOLS.board,
        none: actions.none, studio: actions.studio,
        // The bars of several pieces at once hold the piece's own tools too (Add, Drawings): only theirs are listed here.
        all: [['all-finish'], ['all-doors'], ['line-up'], ['several-duplicate'], ['several-done'], OPEN_ALL], tools: [...TOOL_ACTIONS, PLAN], installation: [...actions.installation, ...installationMoreActions],
        fixture: [...actions.fixture, ...Object.values(roomPieceType), ['fixture-size'], ['fixture-finish'], ['turn']],
        make: [...actions.make, ...makeViewActions], wall: actions.wall,
        // A door is an opening and every built-in a ceiling shape: their bars differ, the parts an agent reaches do not.
        opening: [...actions.opening, ...actions.door], ceiling: [...actions.ceiling, ...actions.stairs, ...actions.slope],
    };
    return Object.entries(contexts).flatMap(([context, list]) => [...new Set(keys(list))].map(key => context + ':' + key));
}
/** Actions whose button opens fields in a popover instead of running a command. */
export const fieldActions = ['leaf-facts', 'stores'];
/** Selections whose toolbar is a piece of furniture's: one per furniture kind. */
export const furnitureContexts = FURNITURE.map(m => m.key);
/** The tools a selection shows on a phone's bar: a part's from what it can do (`capabilities`: a room piece's, or a piece's,
 * front's, fitting's or board's from part-capabilities.ts; absent: every tool of its kind), anything else its own list.
 * @param {string} selection
 * @param {object} [capabilities] */
export function contextualActions(selection, capabilities, allowed = allAllowed) {
    const { bar, overflow, more } = barOf(selection, capabilities, allowed);
    return [...bar, ...(more || overflow.length ? [['more', 'More']] : []), ...historyTools(selection)].filter(([key]) => allowed(key));
}
/** Undo and Redo stand beside every selection; while a board is being placed there is nothing to undo.
 * @param {string} selection */
export const historyTools = selection => selection === 'placing' ? [] : [['undo', 'Undo'], ['redo', 'Redo']];
/** The most tools a phone's bar shows before More. A selection lists its tools in priority order: the first of them show and
 * the rest go into More in that order, ahead of More's own, so a bar stays this long however many tools its selection gains.
 * Make is a mode with a bar of its own, not a selection's tools. */
export const MAX_BAR_TOOLS = 5;
const OWN_BAR = ['make'];
/** A selection's tools in priority order, split at MAX_BAR_TOOLS: those on the bar, those that go into More (`overflow`),
 * and whether the selection has a More of its own (`more`). */
function barOf(selection, capabilities, allowed) {
    const type = roomPieceType[selection], part = partOf(selection), can = part && capabilitiesOf(selection, capabilities);
    const tools = type ? capabilities ? roomPieceActions(type, capabilities) : [] : part
        ? partTools(PART_TOOLS[part], can, partTools(PART_TOOLS[part + 'More'] ?? [], can))
        : actions[selection] || actions.none;
    const listed = tools.filter(([key]) => key !== 'more' && !isRemoveTool(key) && allowed(key));
    const most = OWN_BAR.includes(selection) ? listed.length : MAX_BAR_TOOLS;
    return { bar: listed.slice(0, most), overflow: listed.slice(most), more: tools.some(([key]) => key === 'more'), remove: tools.find(([key]) => isRemoveTool(key) && allowed(key)) };
}
/** The room's parts and loose pieces whose bar or More has a Remove of its own. */
const REMOVABLE_CONTEXTS = Object.keys(actions).filter(context => [...actions[context], ...({ installation: installationMoreActions }[context] ?? [])].some(([key]) => key === 'remove'));
/** The tool that takes the selection away, shown as the bin beside its name: its own, else its More's.
 * @param {string} selection @param {object} [capabilities] @returns {string[] | undefined} */
export function removeTool(selection, capabilities, allowed = allAllowed) {
    // Nothing selected, several pieces, the room as a whole and Make are not things to take away.
    if (!partOf(selection) && !roomPieceType[selection] && !REMOVABLE_CONTEXTS.includes(selection)) return undefined;
    const { remove, more } = barOf(selection, capabilities, allowed);
    if (remove) return remove;
    return roomPieceType[selection] || !more ? undefined : moreActionsFor(selection, allowed, capabilities).find(([key]) => isRemoveTool(key));
}
/** The tools of a selection that do not fit a phone's bar, in priority order: they lead its More.
 * @param {string} selection @param {object} [capabilities] */
export const overflowActions = (selection, capabilities, allowed = allAllowed) => barOf(selection, capabilities, allowed).overflow;
/** Every tool a selection has, wherever it stands: on its bar or in its More, each once.
 * @param {string} selection @param {object} [capabilities] @returns {string[][]} */
function toolsOf(selection, capabilities, allowed = allAllowed) {
    const { bar, overflow, more } = barOf(selection, capabilities, allowed), tools = [...bar, ...overflow];
    return [...tools, ...(more ? moreActionsFor(selection, allowed, capabilities) : []).filter(([key]) => !tools.some(([other]) => other === key))];
}
/** The keys of those it can use now: a phone's, or those it has beside the left bar.
 * @param {string} selection @param {object} [capabilities] @param {(key: string) => boolean} [allowed] @param {boolean} [beside] @returns {string[]} */
export const usableTools = (selection, capabilities, allowed = allAllowed, beside = false) =>
    (beside ? toolsBeside : toolsOf)(selection, capabilities, allowed).map(([key]) => key).filter(key => !blockedReason(selection, capabilities, key));
/** Whether a selection has a More of its own (beside one that only holds the tools that did not fit its bar).
 * @param {string} selection @param {object} [capabilities] */
export const hasOwnMore = (selection, capabilities, allowed = allAllowed) => barOf(selection, capabilities, allowed).more;

const PLAN = ['plan', '2D plan', 'The room from above'], OPEN_ALL = ['open-all', 'Open doors', 'Open or close every front in the room'];
const [MEASURE, COPY_FINISH] = TOOL_ACTIONS;
/** What only the bar beside the left bar has: a phone turns a piece by its handle and has the plan in its Room switch. */
const BESIDE_ONLY = {
    piece: [['turn-piece', 'Turn', 'Turn it a quarter', 'turn']],
    none: [PLAN, MEASURE], all: [OPEN_ALL, PLAN], run: [OPEN_ALL, PLAN], studio: [PLAN, MEASURE], wall: [PLAN, MEASURE],
    several: [COPY_FINISH, ['several-done', 'Done']], make: [['drawings', 'Drawings']],
};
const EVERY_PIECE = ['open-all', 'measure', 'select-several', 'plan'];
/** What stands on the bar beside the left bar, in this order: what is done to the selection at once. Its other tools are in
 * More, so a new tool stands there until it is named here. */
const BESIDE_BAR = {
    piece: ['open-fronts', 'duplicate', 'turn-piece', 'measure'],
    front: ['leaf-open', 'leaf-divide', 'leaf-shelf', 'leaf-hinge', ...Array.from({ length: MAX_LEAVES }, (_, n) => 'leaves-' + (n + 1)), 'leaf-facts'],
    fitting: ['open-drawer', 'duplicate', 'stores', 'item-hinge'],
    board: ['shelf-held', 'duplicate'],
    none: ['plan', 'measure'], all: EVERY_PIECE, run: EVERY_PIECE, several: ['line-up', 'several-duplicate', 'copy-finish'],
    installation: ['duplicate'], fixture: ['duplicate'],
    make: ['make-assembly', 'make-fronts', 'make-measures', 'make-view'],
    studio: ['plan', 'measure'], wall: ['split', 'plan', 'measure'], opening: ['duplicate'], door: ['door-opens', 'duplicate'],
    ceiling: ['duplicate'], stairs: ['flip'], slope: ['slope-wall'], 'room-fixture': ['fixture-type', 'duplicate'], 'room-furnishing': ['furnishing-type', 'turn', 'duplicate'],
};
/** The tools that end what a person is in the middle of: on the bar beside the left bar, the arrow back beside its name. */
const LEAVE_TOOLS = ['make-done', 'several-done'];
/** Every tool a selection has there, each once. */
function toolsBeside(selection, capabilities, allowed) {
    const part = partOf(selection), only = BESIDE_ONLY[part ?? selection] ?? [];
    return [...toolsOf(selection, capabilities, allowed), ...(part ? partTools(only, capabilitiesOf(selection, capabilities)) : only).filter(([key]) => allowed(key))];
}
/**
 * The tools of a selection beside the left bar, on a wider screen: those on the `bar`, those in its `more`, and the one that
 * leaves it. A tool that a section of the left bar opens with (a size, a finish, what to add: left-bar-sections.ts) or has on its page stands
 * here nowhere. `shared`: the tools of TOOL_ACTIONS there are now; Make has a bar of its own.
 * @param {string} selection @param {object | undefined} capabilities @param {(key: string) => boolean} allowed @param {string[][]} [shared]
 * @returns {{ bar: string[][], more: string[][], leave: string[] | undefined }} */
export function besideTools(selection, capabilities, allowed = allAllowed, shared = []) {
    const order = BESIDE_BAR[partOf(selection) ?? selection] ?? [], own = toolsBeside(selection, capabilities, allowed);
    const also = OWN_BAR.includes(selection) ? [] : shared.filter(([key]) => !own.some(([other]) => other === key));
    const keys = own.map(([key]) => key), tools = [...own, ...also].filter(([key]) => !opensSection(key, keys) && !onSectionPage(key) && !isRemoveTool(key));
    return {
        bar: order.flatMap(key => tools.filter(([other]) => other === key)),
        more: tools.filter(([key]) => !order.includes(key) && !LEAVE_TOOLS.includes(key)),
        leave: tools.find(([key]) => LEAVE_TOOLS.includes(key)),
    };
}
