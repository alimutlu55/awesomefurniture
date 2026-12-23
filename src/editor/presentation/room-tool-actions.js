import * as shellBindings from './shell-bindings.js';
import { animateMobileSheetClose } from '../../kit/presentation/mobile-sheet-motion.js';
import { OPENING_KINDS } from '../../design/domain/studio/wall-utilities';

/** @typedef {{ dom: any, $: (selector: string) => any, elements: any, room: any, selectionState: any, inspector: any, shell: any, leftTitle: HTMLElement }} RoomToolPorts */

/**
 * A tool of the room's own bars (a wall, a door or window, a fixture, a furnishing, the room with nothing selected):
 * what it opens or does. True when `key` was the room's; false: the furniture's tools take it.
 * @param {any} key
 * @param {RoomToolPorts} ports
 */
export function roomToolAction(key, ports) {
    if (!ports.room) return false;
    return paintTool(key, ports) || wholeRoomTool(key, ports) || partPanelTool(key, ports) || shapeTool(key, ports)
        || addTool(key, ports) || partTool(key, ports);
}

/** A wall's paint; pressed again while the finishes are open, it puts them away.
 * @param {any} key @param {RoomToolPorts} ports */
function paintTool(key, { $, elements, room, leftTitle }) {
    if (key !== 'wall-paint') return false;
    if (elements.app.classList.contains('props-open') && $('#left').dataset.contextSection === 'material') putPanelAway($, elements);
    else {
        room.resizePanel.openPaint();
        leftTitle.textContent = 'Paint';
    }
    return true;
}

/** The room as a whole, nothing chosen: its size and every wall's paint. Pressed again, it closes them.
 * @param {any} key @param {RoomToolPorts} ports */
function wholeRoomTool(key, { $, room, leftTitle }) {
    if (key !== 'room-size' && key !== 'room-paint') return false;
    const section = key === 'room-size' ? 'resize' : 'wall-paint';
    if (room.resizePanel.whole() && room.resizePanel.showing(section)) { animateMobileSheetClose($('#left')); room.resizePanel.close(); return true; }
    leftTitle.textContent = key === 'room-size' ? 'Size' : 'Paint';
    if (key === 'room-size') room.resizePanel.open('room'); else room.resizePanel.openPaint(true);
    return true;
}

/** The buttons that open a panel of the chosen part, and the panel's title. @type {Map<any, { title: string, open(panel: any): void }>} */
const PART_PANELS = new Map([
    ['door-opens', { title: 'Opens', open: panel => panel.open('opens') }],
    ['opening-size', { title: 'Size', open: panel => panel.open() }],
    ['fixture-size', { title: 'Size', open: panel => panel.open() }],
    ['fixture-type', { title: 'Type', open: panel => panel.openFixture('fixture-type') }],
    ['furnishing-type', { title: 'Type', open: panel => panel.openFixture('fixture-type') }],
    ['fixture-finish', { title: 'Finish', open: panel => panel.openFixture('fixture-finish') }],
]);
/** @param {any} key @param {RoomToolPorts} ports */
function partPanelTool(key, { room, leftTitle }) {
    const panel = PART_PANELS.get(key);
    if (!panel) return false;
    leftTitle.textContent = panel.title;
    panel.open(room.resizePanel);
    return true;
}

/** The shape of a wall or a ceiling; pressed again while it is open, it puts it away.
 * @param {any} key @param {RoomToolPorts} ports */
function shapeTool(key, { $, elements, room, leftTitle }) {
    if (key !== 'wall-size' && key !== 'ceiling-size') return false;
    if (room.resizePanel.showing('surface-shape')) putPanelAway($, elements);
    else { leftTitle.textContent = 'Size'; room.openShape(); }
    return true;
}

/** Add: with nothing selected in Studio the room's parts, a tab each (walls, ceiling, fixtures); with a wall selected what
 * goes in it. Pressed again, it closes the sheet. With another part selected or outside Studio, Add is not the room's.
 * @param {any} key @param {RoomToolPorts} ports */
function addTool(key, { dom, $, selectionState, inspector, shell }) {
    if (key !== 'new') return false;
    const context = selectionState.viewMode === 'studio' && !selectionState.room ? 'studio' : selectionState.room?.kind === 'wall' ? 'wall' : null;
    if (!context) return false;
    if ($('#pop2').classList.contains('show') && $('#pop2').dataset.addContext === context) inspector.hidePop();
    else shellBindings.openSceneAdd({ dom, inspector, shell }, context);
    return true;
}

/** What is done to the selected part itself: a door, window or socket goes in its wall, a wardrobe against it, and every
 * other button is the room editor's.
 * @param {any} key @param {RoomToolPorts} ports */
function partTool(key, { room, selectionState, inspector }) {
    if (selectionState.viewMode === 'studio' && OPENING_KINDS.includes(key)) { room.actOnWall(key); return true; }
    if (!selectionState.room) return false;
    if (selectionState.room.kind === 'wall' && key === 'wardrobe-here') inspector.addCabinet(false, undefined, selectionState.room.id);
    else room.editor.act(key);
    return true;
}

/** The panel at the left slides away.
 * @param {RoomToolPorts['$']} $ @param {RoomToolPorts['elements']} elements */
function putPanelAway($, elements) {
    animateMobileSheetClose($('#left'));
    elements.app.classList.add('props-hidden');
    elements.app.classList.remove('props-open');
}
