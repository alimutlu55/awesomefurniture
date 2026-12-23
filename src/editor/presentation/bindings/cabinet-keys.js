/** What a key does to the piece in view: R turns it, Shift and an arrow moves what is chosen in it, an arrow walks through
 * it, Backspace and Delete take out, and a letter adds its fitting. Each answers whether the key was its own, so that a key
 * one of them leaves goes on to the next (keyboard.js). */
import { boardHeld } from '../../../furniture/presentation/board-focus';
import { quarterTurnCabinet } from '../../../layout/application/commands/cabinet-turn';
import { cabinetPiece } from '../../../layout/domain/pieces/pieces';
import { MODS } from '../../../furniture/domain/wardrobe/catalog.js';
import { chosenLeaf } from '../../../editing/presentation/selection-state.js';
import { takeOffDoor } from '../front-actions';
import { nextStanding } from '../../../design/domain/interior/chosen-part';

/** @typedef {import('./keyboard.ports').BindEscapeKeyPorts} Ports */

/** R: a quarter turn of the whole piece, one undo step. With no piece chosen, in the plan, with a part of the room chosen or
 * in Make, R is a fitting's letter instead.
 * @param {Pick<Ports, 'studioCtx' | 'dom' | 'interactionState' | 'selectionState' | 'model' | 'sceneCommands' | 'history' | 'inspector' | 'make'>} ports
 * @param {KeyboardEvent} e */
export function turnKey(ports, e) {
    const { selectionState, model, sceneCommands, history, inspector, make } = ports;
    if (e.key.toLowerCase() !== 'r' || selectionState.studioView === '2d' || !selectionState.focusOn || selectionState.room || make?.active) return false;
    if (handElsewhere(ports, e)) return true;
    const cabinet = pieceToTurn(ports);
    if (!cabinet) return true;
    e.preventDefault();
    if (e.repeat) return true;
    const snapshot = model.snapshot();
    if (quarterTurnCabinet(cabinet, sceneCommands)) history.checkpoint(snapshot);
    inspector.update(true);
    return true;
}

/** Whether the hand is on something else: a field or a popover of the page, a value slid by its label, or a gesture.
 * @param {Pick<Ports, 'dom' | 'interactionState'>} ports
 * @param {KeyboardEvent} e */
function handElsewhere({ dom, interactionState }, e) {
    const app = dom.$('#app'), root = /** @type {Document | ShadowRoot} */ (app.getRootNode());
    const target = /** @type {Element | null} */ (root.activeElement ?? e.target);
    if (target?.closest?.('input,select,textarea,[contenteditable],.contextual-popover') || app.dataset.scrubbing !== undefined) return true;
    return !!(interactionState.drag || interactionState.moveMode || interactionState.wardrobeGesture || interactionState.rotationGesture);
}

/** The piece in view, when it is chosen whole (no fitting, board or door of it) and is one that turns.
 * @param {Pick<Ports, 'studioCtx' | 'selectionState' | 'model'>} ports */
function pieceToTurn(ports) {
    const { studioCtx, selectionState, model } = ports;
    const cabinet = model.scene.wardrobes.find(c => c.id === model.scene.activeWardrobe);
    if (!cabinet || cabinet.chosen.item >= 0 || cabinet.chosen.divider >= 0 || chosenLeaf(selectionState, cabinet.id, cabinet.chosen)) return null;
    return cabinetPiece(studioCtx, cabinet).capabilities.turnable ? cabinet : null;
}

/** Shift and an arrow: the chosen fitting goes to the next place that way, the chosen divider or loose shelf a centimetre.
 * @param {Pick<Ports, 'model' | 'interactions' | 'commands'>} ports
 * @param {KeyboardEvent} e */
export function moveKey({ model, interactions, commands }, e) {
    if (!e.shiftKey) return false;
    const { state, chosen } = model.activeCabinet(), arrow = e.key.startsWith('Arrow');
    if (arrow && chosen.item >= 0) {
        e.preventDefault();
        interactions.keyboardMove(e.key);
        return true;
    }
    if (arrow && chosen.divider >= 0) {
        e.preventDefault();
        nudgeBoard(commands, state, chosen.divider, e.key);
        return true;
    }
    return false;
}

/** Which way each arrow moves a board: across it. */
const ACROSS = { horizontal: { ArrowUp: 1, ArrowDown: -1 }, vertical: { ArrowRight: 1, ArrowLeft: -1 } };

/** Divider or shelf `index` moves 1 cm with the arrows across it (up and down for a shelf); one along it does nothing.
 * @param {Ports['commands']} commands
 * @param {ReturnType<Ports['model']['activeCabinet']>['state']} state
 * @param {number} index @param {string} key */
function nudgeBoard(commands, state, index, key) {
    const divider = state.dividers?.[index], hor = divider?.orientation === 'horizontal';
    const dir = ACROSS[hor ? 'horizontal' : 'vertical'][key];
    if (divider && dir) commands.run(() => commands.moveDividerTo(index, (hor ? divider.y : divider.x) + dir));
}

/** An arrow: left and right to the next bay, round from the last to the first; up and down the bay over the things in it.
 * @param {Pick<Ports, 'model' | 'selectionState' | 'inspector'>} ports
 * @param {KeyboardEvent} e */
export function walkKey({ model, selectionState, inspector }, e) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const { state: { n }, chosen } = model.activeCabinet();
        model.choose({ bay: (chosen.bay + (e.key === 'ArrowRight' ? 1 : n - 1)) % n, item: -1 });
        selectionState.deep = selectionState.pillOn = true;
        inspector.update();
        return true;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const { state, chosen } = model.activeCabinet(), items = state.secs[chosen.bay];
        if (items.length) {
            // A space is not a thing in the bay (chosen-part.ts).
            model.choose({ item: nextStanding(items, chosen.item, e.key === 'ArrowUp' ? 1 : -1) });
            inspector.update();
        }
        return true;
    }
    return false;
}

/** Backspace and Delete take out what is chosen, and only that: a door, a divider or loose shelf, a shelf board as the board it
 * is, a fitting. With nothing chosen in the bay Backspace takes its topmost fitting, and Delete is not the piece's.
 * @param {Pick<Ports, 'model' | 'selectionState' | 'inspector' | 'commands' | 'redraw'>} ports
 * @param {KeyboardEvent} e */
export function deleteKey(ports, e) {
    const { model, selectionState, inspector, commands } = ports, { chosen } = model.activeCabinet();
    const door = chosenLeaf(selectionState, model.scene.activeWardrobe, chosen);
    if (e.key !== 'Backspace' && !(e.key === 'Delete' && (door || chosen.divider >= 0 || chosen.item >= 0))) return false;
    e.preventDefault();
    if (!selectionState.focusOn) inspector.update();
    else if (door) takeOffDoor(door, ports);
    else if (chosen.divider >= 0) commands.removeDivider();
    else if (boardHeld(selectionState, model.scene.activeWardrobe, chosen)) inspector.itemAction('del');
    else commands.removeTop();
    return true;
}

/** A fitting's letter adds it to the furniture in view: in Room the letters are the plan's (W draws a wall).
 * @param {Pick<Ports, 'selectionState' | 'commands'>} ports
 * @param {KeyboardEvent} e */
export function letterKey({ selectionState, commands }, e) {
    if (selectionState.viewMode === 'studio') return false;
    const letter = e.key.toLowerCase(), kind = Object.keys(MODS).find(x => MODS[x].k.toLowerCase() === letter);
    if (kind) commands.addMod(/** @type {import('../../../design/domain/wardrobe/wardrobe').ItemKind} */ (kind));
    return !!kind;
}
