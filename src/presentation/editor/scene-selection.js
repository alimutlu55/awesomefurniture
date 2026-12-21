import { fittingAtOpening } from './scene-picking.js';
import { createBoardFocus } from './board-focus';
import { requireStudioCtx } from '../../domain/catalog/studio-context';
/** @param {Pick<import('./editor-gestures.ports').CreateEditorGesturesPorts, 'studioCtx' | 'dom' | 'picking' | 'renderState' | 'inspector' | 'selectionState' | 'model' | 'resources' | 'camera' | 'room'>} ports */
export function createSceneSelection({ studioCtx, dom, picking, renderState, inspector, selectionState, model, resources, camera, room }) {
    /** The wall or opening under the pointer, when no wardrobe is in front of it. */
    requireStudioCtx(studioCtx, 'createSceneSelection');
    const { boardUnder } = createBoardFocus({ studioCtx });
    const roomHit = (e, wardrobe) => {
        const hit = room ? picking.cast(e, room.pickables()) : undefined;
        return hit && (!wardrobe || hit.distance < wardrobe.distance) ? hit : undefined;
    };
    /** A point in the frame of the wardrobe the hit object belongs to. */
    const inWardrobe = (object, point) => {
        let group = object;
        while (group && !renderState.wardrobeGroups.includes(group)) group = group.parent;
        return group ? group.worldToLocal(point.clone()) : null;
    };
    /** The last tap on empty space by finger: a second one soon after, close by, shows the whole scene. */
    let emptyTap = null;
    function pick(e) {
        const studioMode = selectionState.viewMode === 'studio';
        const opening = studioMode ? null : picking.cast(e, renderState.allHits);
        const fitting = studioMode ? null : picking.cast(e, renderState.allItemHits);
        // An extended drawer can be in front of a different opening, or outside the cabinet's silhouette.
        const h = fitting?.object.userData.pulloutTravel > 0 && (!opening || fitting.distance <= opening.distance + .1) ? fitting : opening;
        const part = selectionState.viewMode === 'furniture' ? null : roomHit(e, h);
        if (part && room.pick(part)) return;
        // A click anywhere else leaves the room part it had selected, and the door leaf.
        selectionState.room = null;
        selectionState.leaf = null;
        selectionState.board = null;
        // Clicking a front hung on the carcass (shut or swung open) chooses it, on every kind of furniture: a door leaf, a
        // fridge's door, a flap (door-renderer.ts hangs each as a leaf). Clicking into an open bay reaches its fittings; a
        // front a fitting carries (a drawer's, a dishwasher's, an oven's) chooses its fitting.
        const state = !studioMode && selectionState.focusOn ? model.activeCabinet().state : null;
        const door = state ? picking.leafAt(e) : undefined;
        if (door && door.wardrobe === model.scene.activeWardrobe) {
            camera.camRelease();
            emptyTap = null;
            inspector.hidePop();
            Object.assign(state, { sel: door.bay, item: -1, divider: -1, space: null });
            selectionState.leaf = door;
            selectionState.deep = selectionState.pillOn = true;
            inspector.update();
            return;
        }
        // A tap on a wardrobe's frame (its sides, top or plinth) chooses it, or keeps it chosen, instead of letting go.
        const frame = !h && !studioMode ? picking.pieceAt(e) : undefined;
        // Selection must cancel a pending fit before panels or selection bounds
        // change. A later resize must not restart the old camera flight.
        camera.camRelease();
        if (frame !== undefined) {
            // The frame selects the whole piece, including when a fitting in
            // that same piece was selected. Use the normal scope transition so
            // item/divider state, shape handles and the old panel leave together.
            emptyTap = null;
            inspector.selectCabinet(frame);
            return;
        }
        if (!h) {
            inspector.clearFocus();
            selectionState.pendingStudioAction = null;
            // Letting go of the selection leaves the view where it was; a double tap/click shows everything.
            const now = e.timeStamp ?? 0, again = emptyTap && now - emptyTap.at < 400 && Math.hypot(e.clientX - emptyTap.x, e.clientY - emptyTap.y) < 40;
            emptyTap = !again ? { at: now, x: e.clientX, y: e.clientY } : null;
            if (again) camera.frameScene({ zoom: true });
            return;
        }
        emptyTap = null;
        const u = h.object.userData;
        // Decide the selection scope before switching cabinet or rebuilding its hit boxes.
        if (!selectionState.focusOn || u.wardrobe !== model.scene.activeWardrobe) {
            // Where it was tapped is the space the person means, not the section's top: Add item ranks for it.
            const at = h.point ? inWardrobe(h.object, h.point) : null;
            inspector.selectCabinet(u.wardrobe, false);
            model.activeCabinet().state.sel = u.i;
            model.activeCabinet().state.space = null;
            if (at) inspector.selectSpaceAt(u.i, at);
            inspector.update();
            return;
        }
        const m = fitting;
        if (fittingAtOpening(h, m) && m.object.userData.wardrobe === model.scene.activeWardrobe) {
            // A selection replaces the open editing surface instead of leaving stale content.
            const app = dom.$('#app');
            const replacePanel = app.matches('.props-open,.inspecting,.auto-design-open') || !!app.querySelector('.mobile-bottom-sheet.show,.dd:not([hidden])');
            const item = m.object.userData;
            if (item.divider !== undefined) {
                model.activeCabinet().state.divider = item.divider;
                model.activeCabinet().state.sel = item.i;
                model.activeCabinet().state.item = -1;
                selectionState.deep = true;
                selectionState.pillOn = false;
                inspector.update();
                if (replacePanel) inspector.showPop(e, '#pop4');
                return;
            }
            model.activeCabinet().state.divider = -1;
            selectionState.deep = true;
            selectionState.pillOn = false;
            model.activeCabinet().state.sel = item.i;
            // On the board an opening brings with it, the board is what is chosen (board-focus.ts), not the room.
            // A Shelves fitting is taken only on a shelf: the one it was met on (scene-picking.js drawnUnder).
            const at = picking.frontPoint(e), board = m.board ?? (at ? boardUnder(model.activeCabinet().state, item.i, at) : null);
            model.activeCabinet().state.item = board ? board.item : item.j;
            selectionState.board = board ? { ...board, wardrobe: model.scene.activeWardrobe } : null;
            inspector.update();
            if (replacePanel) inspector.showPop(e, '#pop3');
            return;
        }
        inspector.hidePop();
        model.activeCabinet().state.sel = u.i;
        model.activeCabinet().state.item = -1;
        model.activeCabinet().state.divider = -1;
        model.activeCabinet().state.space = null;
        if (h.point) {
            const at = inWardrobe(h.object, h.point);
            if (at) inspector.selectSpaceAt(u.i, at);
        }
        selectionState.deep = true;
        selectionState.pillOn = true;
        inspector.update();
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
