import { optionalControl } from '../../../kit/presentation/editor-dom.js';
import { roomOpen } from '../../../editing/application/layer';
import { goBack } from '../../../kit/presentation/page-head';
import { panelsOverRoom } from '../../../kit/presentation/panel-over-room';
import { deleteKey, letterKey, moveKey, turnKey, walkKey } from './cabinet-keys.js';
/** Escape and other global keys.
 * Event bindings only: each binder reads controls and calls commands or presenters it is given. */
/** @param {import('./keyboard.ports').BindEscapeKeyPorts} ports */
export function bindEscapeKey(ports) {
    const { dom, lifetime } = ports;
    lifetime.listen(dom.window, 'keydown', e => {
        if (e.key === 'Escape' && releaseOne(ports)) return;
        // In Room the furniture is locked, to the keys too: there the letters are the plan's (W draws a wall).
        if (roomOpen(ports.selectionState) || notForThePiece(dom, e)) return;
        // The first whose key it is takes it.
        turnKey(ports, e) || moveKey(ports, e) || walkKey(ports, e) || deleteKey(ports, e) || letterKey(ports, e);
    });
}

/** Escape lets go of one thing, the outermost first: a move under way, Auto design, the panel, Fronts, a page inside the panel,
 * then what is chosen, a step at a time from the part to the piece. Answers whether the key ends there: a cancelled move, a
 * closed panel and a page one goes back from end it, and every other release goes on to the keys below.
 * @param {import('./keyboard.ports').BindEscapeKeyPorts} ports */
function releaseOne({ dom, interactions, inspector, planner, shell, interactionState, selectionState, model, doors }) {
    const { $ } = dom;
    if (interactionState.drag || interactionState.moveMode) {
        interactionState.ptrs.clear();
        interactionState.moved = 99;
        interactions.cancelMovement();
        shell.toast('Move cancelled.');
        return true;
    }
    if (wizardOpen(dom)) {
        inspector.hidePop();
        planner.closeWizard();
    }
    else if (panelsOverRoom($('#app')) && $('#app').classList.contains('props-open')) {
        $('#left-close').click();
        return true;
    }
    // In Fronts: a board being placed is dropped, a chosen door let go, then Fronts ends.
    else if (doors?.back()) { /* done */ }
    else if (goBack($('#app'))) return true;
    else if (selectionState.leaf) {
        // A chosen door leaf lets go first, back to the bay it closes.
        selectionState.toFurniture({ leaf: null });
    }
    else if (selectionState.board) {
        // A chosen shelf board lets go first, back to the room it lies over.
        selectionState.toFurniture({ board: null });
    }
    else if (model.activeCabinet().chosen.item >= 0 || model.activeCabinet().chosen.divider >= 0) {
        inspector.goUp('section');
    }
    else if (selectionState.deep && selectionState.focusOn) {
        inspector.goUp('wardrobe');
    }
    else {
        inspector.clearFocus();
    }
    return false;
}

/** Whether a key is meant for something other than the piece in view: Auto design is open, a field or a button has the
 * focus, or it is pressed with Ctrl, Cmd or Alt.
 * @param {import('./keyboard.ports').BindEscapeKeyPorts['dom']} dom
 * @param {KeyboardEvent} e */
function notForThePiece(dom, e) {
    return wizardOpen(dom) || ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(/** @type {Element} */ (e.target).tagName) || e.metaKey || e.ctrlKey || e.altKey;
}

/** Whether Auto design is open, on a page that has it.
 * @param {import('./keyboard.ports').BindEscapeKeyPorts['dom']} dom */
function wizardOpen(dom) {
    const wizard = optionalControl(dom, '#wizard');
    return !!wizard && !wizard.hidden;
}
