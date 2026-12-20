import * as shellBindings from './shell-bindings.js';
import { animateMobileSheetClose } from './mobile-sheet-motion.js';
import { OPENING_KINDS } from '../../domain/studio/wall-utilities';

/**
 * A tool of the room's own bars (a wall, a door or window, a fixture, a furnishing, the room with nothing selected):
 * what it opens or does. True when `key` was the room's; false: the furniture's tools take it.
 * @param {any} key
 * @param {{ dom: any, $: (selector: string) => any, elements: any, room: any, selectionState: any, inspector: any, shell: any, leftTitle: HTMLElement }} ports
 */
export function roomToolAction(key, { dom, $, elements, room, selectionState, inspector, shell, leftTitle }) {
    if (!room) return false;
    if (key === 'wall-paint') {
        if (elements.app.classList.contains('props-open') && $('#left').dataset.contextSection === 'material') {
            animateMobileSheetClose($('#left'));
            elements.app.classList.add('props-hidden');
            elements.app.classList.remove('props-open');
            return true;
        }
        room.resizePanel.openPaint();
        leftTitle.textContent = 'Paint';
        return true;
    }
    // The room as a whole, nothing chosen: its size, every wall's paint, and the ready-made rooms.
    if (key === 'room-size' || key === 'room-paint') {
        const section = key === 'room-size' ? 'resize' : 'wall-paint';
        if (room.resizePanel.whole() && room.resizePanel.showing(section)) { animateMobileSheetClose($('#left')); room.resizePanel.close(); return true; }
        leftTitle.textContent = key === 'room-size' ? 'Size' : 'Paint';
        if (key === 'room-size') room.resizePanel.open('room'); else room.resizePanel.openPaint(true);
        return true;
    }
    if (key === 'room-shape') {
        if ($('#pop2').classList.contains('show') && $('#pop2').dataset.addContext === 'room') { inspector.hidePop(); return true; }
        shellBindings.openSceneAdd({ dom, inspector, shell }, 'room'); return true;
    }
    if (key === 'door-opens') { leftTitle.textContent = 'Opens'; room.resizePanel.open('opens'); return true; }
    if (['fixture-type', 'fixture-finish', 'furnishing-type'].includes(key)) {
        leftTitle.textContent = key === 'fixture-finish' ? 'Finish' : 'Type';
        room.resizePanel.openFixture(key === 'fixture-finish' ? key : 'fixture-type'); return true;
    }
    // Nothing selected in Studio: Add opens the room's parts, a tab each (walls, ceiling, fixtures).
    if (key === 'new' && selectionState.viewMode === 'studio' && !selectionState.room) {
        if ($('#pop2').classList.contains('show') && $('#pop2').dataset.addContext === 'studio') { inspector.hidePop(); return true; }
        shellBindings.openSceneAdd({ dom, inspector, shell }, 'studio'); return true;
    }
    if (selectionState.viewMode === 'studio' && OPENING_KINDS.includes(key)) { room.actOnWall(key); return true; }
    if ((key === 'wall-size' || key === 'ceiling-size')) {
        if (room.resizePanel.showing('surface-shape')) { animateMobileSheetClose($('#left')); elements.app.classList.add('props-hidden'); elements.app.classList.remove('props-open'); return true; }
        leftTitle.textContent = 'Size'; room.openShape(); return true;
    }
    if (['opening-size', 'fixture-size'].includes(key)) { leftTitle.textContent = 'Size'; room.resizePanel.open(); return true; }
    if (selectionState.room?.kind === 'wall' && key === 'wardrobe-here') { inspector.addCabinet(false, undefined, selectionState.room.id); return true; }
    if (key === 'new' && selectionState.room?.kind === 'wall') {
        if ($('#pop2').classList.contains('show') && $('#pop2').dataset.addContext === 'wall') { inspector.hidePop(); return true; }
        shellBindings.openSceneAdd({ dom, inspector, shell }, 'wall'); return true;
    }
    if (selectionState.room) { room.editor.act(key); return true; }
    return false;
}
