import { fittingAtOpening } from '../../view-3d/presentation/scene-picking.js';
import { createBoardFocus } from '../../furniture/presentation/board-focus';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
/** @typedef {Pick<import('./editor-gestures.ports').CreateEditorGesturesPorts, 'studioCtx' | 'dom' | 'picking' | 'renderState' | 'inspector' | 'selectionState' | 'model' | 'resources' | 'camera' | 'room'>} Ports */
/** What the pointer meets, as `picking.cast` answers it. @typedef {NonNullable<ReturnType<Ports['picking']['cast']>>} Hit */
/** @param {Ports} ports */
export function createSceneSelection({ studioCtx, dom, picking, renderState, inspector, selectionState, model, resources, camera, room }) {
    /** The wall or opening under the pointer, when no wardrobe is in front of it. */
    requireStudioCtx(studioCtx, 'createSceneSelection');
    const { boardUnder } = createBoardFocus({ studioCtx });
    const roomHit = (e, wardrobe) => {
        const hit = room ? picking.cast(e, room.pickables()) : undefined;
        return hit && (!wardrobe || hit.distance < wardrobe.distance) ? hit : undefined;
    };
    /** The last tap on empty space by finger: a second one soon after, close by, shows the whole scene. */
    let emptyTap = null;
    function pick(e) {
        const { h, fitting } = tapped({ picking, renderState, selectionState }, e), studioMode = selectionState.viewMode === 'studio';
        const part = selectionState.viewMode === 'furniture' ? null : roomHit(e, h);
        if (part && room.pick(part)) return;
        // A click anywhere else leaves the room part it had selected, and the door leaf.
        selectionState.room = null;
        selectionState.leaf = null;
        selectionState.board = null;
        // Clicking a front hung on the carcass (shut or swung open) chooses it, on every kind of furniture: a door leaf, a
        // fridge's door, a flap (door-renderer.ts hangs each as a leaf). Clicking into an open bay reaches its fittings; a
        // front a fitting carries (a drawer's, a dishwasher's, an oven's) chooses its fitting.
        const door = !studioMode && selectionState.focusOn ? picking.leafAt(e) : undefined;
        if (door && door.wardrobe === model.scene.activeWardrobe) {
            camera.camRelease();
            emptyTap = null;
            chooseDoor({ inspector, selectionState, model }, door);
            return;
        }
        // A tap on a wardrobe's frame (its sides, top or plinth) chooses it, or keeps it chosen, instead of letting go.
        const frame = !h && !studioMode ? picking.pieceAt(e) : undefined;
        // Selection must cancel a pending fit before panels or selection bounds
        // change. A later resize must not restart the old camera flight.
        camera.camRelease();
        if (!h && frame === undefined) {
            emptyTap = letGo({ inspector, selectionState }, e, emptyTap);
            // Letting go of the selection leaves the view where it was; a double tap/click shows everything.
            if (!emptyTap) camera.frameScene({ zoom: true });
            return;
        }
        emptyTap = null;
        // The frame selects the whole piece, including when a fitting in
        // that same piece was selected. Use the normal scope transition so
        // item/divider state, shape handles and the old panel leave together.
        if (!h) inspector.selectCabinet(frame);
        // Decide the selection scope before switching cabinet or rebuilding its hit boxes.
        else if (!selectionState.focusOn || h.object.userData.wardrobe !== model.scene.activeWardrobe) choosePiece({ inspector, model, renderState }, h);
        else if (fittingAtOpening(h, fitting) && fitting.object.userData.wardrobe === model.scene.activeWardrobe) {
            // A selection replaces the open editing surface instead of leaving stale content.
            const app = dom.$('#app'), panelOpen = app.matches('.props-open,.inspecting,.auto-design-open') || !!app.querySelector('.mobile-bottom-sheet.show,.dd:not([hidden])');
            const panel = fitting.object.userData.divider !== undefined ? chooseDivider({ inspector, selectionState, model }, fitting)
                : chooseFitting({ inspector, selectionState, model, picking, boardUnder }, e, fitting);
            if (panelOpen) inspector.showPop(e, panel);
        }
        else chooseSpace({ inspector, selectionState, model, renderState }, h);
    }
    function hover(e) {
        if (selectionState.viewMode === 'studio') {
            renderState.outs.forEach(o => { o.visible = false; });
            resources.cv.style.cursor = roomHit(e, null) ? 'pointer' : 'grab';
            return;
        }
        const m = inspector.inside() ? picking.cast(e, renderState.ihits) : null, h = m ? m.object : null, i = h ? -1 : inspector.inside() ? picking.hitAt(e) : -1;
        renderState.outs.forEach((o, j) => {
            o.visible = j === i && (!selectionState.focusOn || j !== model.activeCabinet().state.sel);
            if (o.userData.label) {
                o.userData.label.dataset.active = String(j === i);
            }
        });
        renderState.ihits.forEach(x => {
            const o = x.userData.o;
            if (!o) {
                return;
            }
            o.visible = x === h || !!o.userData.s;
        });
        const wardrobe = h || i >= 0 ? null : picking.cast(e, renderState.allHits);
        resources.cv.style.cursor = h || i >= 0 || wardrobe || (selectionState.viewMode !== 'furniture' && roomHit(e, wardrobe)) ? 'pointer' : 'grab';
    }
    return { pick, hover };
}

/** What of the furniture the pointer meets: the opening it is over (`h`), or a drawer pulled out in front of it; and the
 * `fitting` there, wherever it stands. In Studio only the room is tapped.
 * @param {Pick<Ports, 'picking' | 'renderState' | 'selectionState'>} ports @param {PointerEvent} e
 * @returns {{ h: Hit | null | undefined, fitting: Hit | null | undefined }} */
function tapped({ picking, renderState, selectionState }, e) {
    if (selectionState.viewMode === 'studio') return { h: null, fitting: null };
    const opening = picking.cast(e, renderState.allHits), fitting = picking.cast(e, renderState.allItemHits);
    // An extended drawer can be in front of a different opening, or outside the cabinet's silhouette.
    return { h: fitting?.object.userData.pulloutTravel > 0 && (!opening || fitting.distance <= opening.distance + .1) ? fitting : opening, fitting };
}
/** A point in the frame of the wardrobe the hit object belongs to.
 * @param {Ports['renderState']['wardrobeGroups']} groups @param {Hit} hit */
function inWardrobe(groups, { object, point }) {
    let group = object;
    while (group && !groups.includes(group)) group = group.parent;
    return group ? group.worldToLocal(point.clone()) : null;
}

/** A door of the chosen piece: it, and the bay it closes, with nothing in the bay chosen.
 * @param {Pick<Ports, 'inspector' | 'selectionState' | 'model'>} ports @param {NonNullable<ReturnType<Ports['picking']['leafAt']>>} door */
function chooseDoor({ inspector, selectionState, model }, door) {
    inspector.hidePop();
    Object.assign(model.activeCabinet().state, { sel: door.bay, item: -1, divider: -1, space: null });
    selectionState.leaf = door;
    selectionState.deep = selectionState.pillOn = true;
    inspector.update();
}

/** Beside everything: nothing stays chosen. Answers with the tap the next one is compared with; null: this was the second
 * one, soon after the first (`before`) and close by.
 * @param {Pick<Ports, 'inspector' | 'selectionState'>} ports @param {PointerEvent} e
 * @param {{ at: number, x: number, y: number } | null} before */
function letGo({ inspector, selectionState }, e, before) {
    inspector.clearFocus();
    selectionState.pendingStudioAction = null;
    const now = e.timeStamp ?? 0, again = before && now - before.at < 400 && Math.hypot(e.clientX - before.x, e.clientY - before.y) < 40;
    return again ? null : { at: now, x: e.clientX, y: e.clientY };
}

/** A piece that was not chosen yet: whole, with the bay it was tapped in.
 * @param {Pick<Ports, 'inspector' | 'model' | 'renderState'>} ports @param {Hit} h */
function choosePiece({ inspector, model, renderState }, h) {
    // Where it was tapped is the space the person means, not the section's top: Add item ranks for it.
    const u = h.object.userData, at = h.point ? inWardrobe(renderState.wardrobeGroups, h) : null;
    inspector.selectCabinet(u.wardrobe, false);
    model.activeCabinet().state.sel = u.i;
    model.activeCabinet().state.space = null;
    if (at) inspector.selectSpaceAt(u.i, at);
    inspector.update();
}

/** A bay of the chosen piece with nothing in it chosen, and the space of it that was tapped.
 * @param {Pick<Ports, 'inspector' | 'selectionState' | 'model' | 'renderState'>} ports @param {Hit} h */
function chooseSpace({ inspector, selectionState, model, renderState }, h) {
    const bay = h.object.userData.i;
    inspector.hidePop();
    Object.assign(model.activeCabinet().state, { sel: bay, item: -1, divider: -1, space: null });
    const at = h.point ? inWardrobe(renderState.wardrobeGroups, h) : null;
    if (at) inspector.selectSpaceAt(bay, at);
    selectionState.deep = true;
    selectionState.pillOn = true;
    inspector.update();
}

/** A divider or loose shelf of the chosen piece. Answers with the panel that shows it.
 * @param {Pick<Ports, 'inspector' | 'selectionState' | 'model'>} ports @param {Hit} m */
function chooseDivider({ inspector, selectionState, model }, m) {
    const { divider, i } = m.object.userData;
    Object.assign(model.activeCabinet().state, { divider, sel: i, item: -1 });
    selectionState.deep = true;
    selectionState.pillOn = false;
    inspector.update();
    return '#pop4';
}

/** A fitting of the chosen piece, or the shelf board it was tapped on. Answers with the panel that shows it.
 * @param {Pick<Ports, 'inspector' | 'selectionState' | 'model' | 'picking'> & Pick<ReturnType<typeof createBoardFocus>, 'boardUnder'>} ports
 * @param {PointerEvent} e @param {Hit} m */
function chooseFitting({ inspector, selectionState, model, picking, boardUnder }, e, m) {
    const { i, j } = m.object.userData, { state } = model.activeCabinet();
    state.divider = -1;
    selectionState.deep = true;
    selectionState.pillOn = false;
    state.sel = i;
    // On the board an opening brings with it, the board is what is chosen (board-focus.ts), not the room.
    // A Shelves fitting is taken only on a shelf: the one it was met on (scene-picking.js drawnUnder).
    const at = picking.frontPoint(e), board = m.board ?? (at ? boardUnder(state, i, at) : null);
    state.item = board ? board.item : j;
    selectionState.board = board ? { ...board, wardrobe: model.scene.activeWardrobe } : null;
    inspector.update();
    return '#pop3';
}
