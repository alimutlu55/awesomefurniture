import { createItemTypeChoices } from '../../furniture/presentation/item-type-choices';
import * as THREE from "three";
import { wardrobePanelThickness } from '../../furniture/domain/wardrobe/carcass';
import { createBoardFocus } from '../../furniture/presentation/board-focus';
import { barPlace, barWords } from './item-bar';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
/** @param {Pick<import('./inspector-presenter.ports').CreateInspectorPresenterPorts, 'studioCtx' | 'dom' | 'selectionState' | 'model' | 'commands' | 'interactions' | 'interactionState' | 'renderState' | 'geometry' | 'resources' | 'offer'> & { callbacks: Pick<ReturnType<typeof import('./inspector-presenter.js').createInspectorPresenter>, 'inside' | 'divWord'> }} ports */
export function createItemActions({ studioCtx, dom, selectionState, model, commands, interactions, interactionState, renderState, geometry, resources, offer, callbacks }) {
    requireStudioCtx(studioCtx, 'createItemActions');
    const { offersItemType } = createItemTypeChoices({ studioCtx });
    const { chosenBoard } = createBoardFocus({ studioCtx });
    const { $, document } = dom;
    const chosenShelf = () => chosenBoard(selectionState, model.scene.activeWardrobe, model.activeCabinet(), renderState.buildStamp);
    function closeItemMenus() {
        if (selectionState.itemTypeMenu) {
            selectionState.itemTypeMenu.hidden = true;
        }
        if (selectionState.ctxMenu) {
            selectionState.ctxMenu.hidden = true;
        }
    }
    function itemAction(a) {
        closeItemMenus();
        if (model.activeCabinet().chosen.item < 0) {
            return;
        }
        // A chosen shelf board (board-focus.ts) is taken out as a board: its two rooms join. It has no copy of its own.
        const board = chosenShelf();
        if (a === 'dup') {
            if (!board) commands.duplicateItem();
        }
        else if (a === 'del') {
            // Once it is out no board is chosen: the room its rooms became is. A board that has to stay stays chosen.
            const held = selectionState.board;
            if (board) selectionState.board = null;
            if (board && !commands.removeShelfBoard(board)) selectionState.board = held;
            if (!board) commands.deleteItem();
        }
        else if (a === 'swap') {
            interactions.armMovement('swap');
        }
        else if (a === 'full') {
            ( /** @type {HTMLElement} */($('#pop3').querySelector('[data-iwfull]')))?.click();
        }
        else if (a.startsWith('al-')) {
            ( /** @type {HTMLElement} */($('#pop3').querySelector('[data-al="' + a.slice(3) + '"]')))?.click();
        }
        else if (a.startsWith('t-')) {
            ( /** @type {HTMLElement} */($('#itype').querySelector('[data-t="' + a.slice(2) + '"]')))?.click();
        }
    }
    function placeFloating(el, x, y) {
        const vr = $('#view').getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
        el.style.transform = 'translate(' + Math.round(Math.max(6, Math.min(vr.width - w - 6, x))) + 'px,' + Math.round(Math.max(6, Math.min(vr.height - h - 6, y))) + 'px)';
    }
    function placeItemTypeMenu() {
        // Only the kinds this furniture takes and the business offers, and the fitting's own (item-type-choices.ts).
        const piece = model.activeCabinet();
        selectionState.itemTypeMenu.querySelectorAll('[data-itm]').forEach(o => { o.hidden = !offersItemType(piece, o.dataset.itm, offer.offersFitting); });
        const b = selectionState.itemBar.getBoundingClientRect(), vr = $('#view').getBoundingClientRect(), h = selectionState.itemTypeMenu.offsetHeight, below = b.bottom - vr.top + 6;
        placeFloating(selectionState.itemTypeMenu, b.right - vr.left - selectionState.itemTypeMenu.offsetWidth, below + h > vr.height - 6 ? b.top - vr.top - h - 6 : below);
    }
    function updateItemBar() {
        const { itemBar, itemTypeMenu } = selectionState;
        if (!itemBar) {
            return;
        }
        try {
            const piece = model.activeCabinet(), { state } = piece, part = barPart(piece);
            if (!part || !selectionState.focusOn || !callbacks.inside() || underWay({ interactionState, renderState, document })) {
                itemBar.hidden = true;
                itemTypeMenu.hidden = true;
                return;
            }
            const { divider } = part, { g, canDup } = keptMeasures(selectionState, piece, renderState.buildStamp,
                () => divider ? dividerMeasures(geometry, piece.chosen.divider, divider, wardrobePanelThickness(studioCtx, state)) : fittingMeasures(geometry, piece.chosen));
            if (!g || !renderState.Gr) {
                itemBar.hidden = true;
                return;
            }
            const picture = resources.cv.getBoundingClientRect(), view = $('#view').getBoundingClientRect(), corners = cornersOnPicture(g, state, renderState.Gr, resources.cam, picture);
            if (corners.tl.z > 1) {
                itemBar.hidden = true;
                return;
            }
            const shelf = !divider && !!chosenShelf(), word = divider ? callbacks.divWord(piece.chosen.divider) : shelf ? 'shelf' : 'item';
            nameBar(itemBar, { word, divider: !!divider, shelf, canDup }, closeItemMenus);
            itemBar.hidden = false;
            const width = itemBar.offsetWidth, height = itemBar.offsetHeight, at = barPlace(corners, { width, height }, picture);
            itemBar.style.transform = 'translate(' + Math.round(picture.left - view.left + at.x - width / 2) + 'px,' + Math.round(picture.top - view.top + at.y - height / 2) + 'px)';
            if (!itemTypeMenu.hidden) {
                placeItemTypeMenu();
            }
        }
        catch (err) {
            itemBar.hidden = true;
        }
    }
    return { closeItemMenus, itemAction, placeFloating, placeItemTypeMenu, updateItemBar, chosenShelf };
}

/** @typedef {import('../../editing/application/projects/editor-scene').WorkedPiece} WorkedPiece */
/** @typedef {import('./inspector-presenter.ports').CreateInspectorPresenterPorts['geometry']} Geometry */

/** What of the piece the bar is for: the chosen divider or loose shelf, or else the chosen fitting (`divider` is then null).
 * Null: nothing in it is chosen, or what was is no more.
 * @param {WorkedPiece} piece */
function barPart({ state, chosen }) {
    if (chosen.divider >= 0) {
        const divider = state.dividers?.[chosen.divider];
        return divider ? { divider } : null;
    }
    return chosen.item >= 0 && state.secs[chosen.bay]?.[chosen.item] ? { divider: null } : null;
}

const GESTURES = ['moveMode', 'drag', 'dividerGesture', 'wardrobeGesture', 'rotationGesture', 'itemEdgeGesture'];
/** Whether something is being moved, turned or resized, or a size typed on the picture: the bar would be in its way. */
function underWay({ interactionState, renderState, document }) {
    return GESTURES.some(gesture => interactionState[gesture]) || renderState.overlayHeld || !!document.querySelector('#labels .measurement-badge.is-editing');
}

/** Where the chosen part is in the piece, and whether another one goes in: worked out once (`measure`), until the piece is
 * built anew (`stamp`) or something else is chosen, as this is asked every frame.
 * @param {{ itemBarCache: any }} selectionState @param {WorkedPiece} piece @param {unknown} stamp
 * @param {() => ReturnType<typeof dividerMeasures> | ReturnType<typeof fittingMeasures>} measure */
function keptMeasures(selectionState, { state, chosen: { bay, item, divider } }, stamp, measure) {
    const kept = selectionState.itemBarCache;
    if (kept && kept.stamp === stamp && kept.S === state && kept.bay === bay && kept.item === item && kept.divider === divider) return kept;
    return selectionState.itemBarCache = { stamp, S: state, bay, item, divider, ...measure() };
}
/** The edges of divider `index` from the piece's left side and its floor (`stock`: how thick the boards beside its section are).
 * @param {Geometry} geometry @param {number} index @param {{ i: number }} divider @param {number} stock */
function dividerMeasures(geometry, index, divider, stock) {
    const m = geometry.dividerMeasurements(index), bayL = stock + geometry.widths().slice(0, divider.i).reduce((a, b) => a + b + stock, 0);
    return { g: m && { x0: bayL + m.x0, x1: bayL + m.x1, y0: geometry.interiorFloor() + m.y0, y1: geometry.interiorFloor() + m.y1 }, canDup: geometry.boardCopy(index) != null };
}
/** @param {Geometry} geometry @param {WorkedPiece['chosen']} chosen */
function fittingMeasures(geometry, { bay, item }) {
    return { g: geometry.itemMeasurements(bay, item), canDup: geometry.fittingCopy(bay, item) != null };
}

/** The corners of a part of the piece's front on the picture, in pixels; a `z` over 1 is behind the eye.
 * @param {{ x0: number, x1: number, y0: number, y1: number }} g @param {{ w: number, d: number }} piece @param {THREE.Object3D} group
 * @param {THREE.Camera} cam @param {{ width: number, height: number }} picture */
function cornersOnPicture(g, piece, group, cam, picture) {
    const at = (x, y) => {
        const q = group.localToWorld(new THREE.Vector3(-piece.w / 2 + x, y, piece.d / 2 + 4));
        q.project(cam);
        return { x: (q.x * .5 + .5) * picture.width, y: (-q.y * .5 + .5) * picture.height, z: q.z };
    };
    return { tl: at(g.x0, g.y1), tr: at(g.x1, g.y1), bl: at(g.x0, g.y0) };
}

/** Writes on the bar what it is for. A shelf board an opening brought has no copy of its own, and only a fitting has other
 * types to choose from: for a board or a divider the open menus close.
 * @param {HTMLElement} bar @param {import('./item-bar').BarSubject} subject @param {() => void} closeMenus */
function nameBar(bar, subject, closeMenus) {
    const dup = /** @type {HTMLButtonElement} */ (bar.querySelector('[data-ib=dup]')), typ = /** @type {HTMLElement} */ (bar.querySelector('[data-ib=typ]')), words = barWords(subject);
    dup.disabled = !subject.canDup;
    dup.hidden = subject.shelf;
    typ.hidden = subject.divider || subject.shelf;
    if (subject.divider || subject.shelf) closeMenus();
    dup.title = words.again;
    /** @type {HTMLElement} */ (bar.querySelector('[data-ib=del]')).title = words.out;
    bar.setAttribute('aria-label', words.name);
}
