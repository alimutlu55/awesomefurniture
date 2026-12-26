import { MIN_CABINET_DEPTH, MIN_WARDROBE_WIDTH } from '../../../design/domain/wardrobe/cabinet-limits';
import { createDecorPicker } from '../../../doors/presentation/decor-picker';
import { createPiecePicker } from '../piece-picker';
import { typeCard } from '../../../furniture/presentation/front-style-cards';
import { sizeControlMarkup, bindSizeNumber, bindSizeSlider } from '../../../kit/presentation/size-control';
import { measureNumber, unitSuffix } from '../../../kit/presentation/editor-format.js';
import { createTactileEdits } from '../../../layout/application/commands/tactile-edits';
import { createSceneSmartGuides } from '../../../layout/presentation/scene-smart-guides';
import { autoGuideTranslation } from '../../../kit/presentation/smart-guides';
import { snapToleranceCm } from '../../../basics/domain/geometry/alignment';
/** Whole-wardrobe controls: size, finish, doors, wardrobe list, reset.
 * Event bindings only: each binder reads controls and calls commands or presenters it is given. */
/** @param {import('./cabinet.ports').BindCabinetDimensionsPorts} ports */
export function bindCabinetDimensions(ports) {
    const { dom, changes, selectionState, model, sceneCommands, history, lifetime, studioCtx: catalog } = ports;
    const { cabinetSmartGuides } = createSceneSmartGuides({ studioCtx: catalog });
    const { $ } = dom;
    // Sliders and the canvas labels share one reversible, boundary-clamped resize.
    const edits = createTactileEdits({ model, history, studioCtx: catalog });
    /** A few pixels of the slider's track in centimetres: a size that close to lining up catches, as its guide shows. */
    const sliderCatch = (range, min, max) => {
        const width = range.getBoundingClientRect?.().width || 0, coarse = !!range.ownerDocument?.defaultView?.matchMedia?.('(pointer: coarse)').matches;
        return snapToleranceCm(width / (max - min), coarse);
    };
    const previewLift = (value, tolerance) => {
        const c = model.activeCabinet();
        sceneCommands.previewTranslation(c.id, { x: c.x, y: value, z: c.z });
        const d = autoGuideTranslation(cabinetSmartGuides(model.scene, c, 'y'), ['y'], tolerance);
        if (Math.abs(d.y) > 1e-6) sceneCommands.previewTranslation(c.id, { x: c.x, y: (c.y || 0) + d.y, z: c.z });
    };
    /** @type {Array<[string,string,number,number]>} */ const dimensions = [
        ['w', 'Width', MIN_WARDROBE_WIDTH, 600], ['h', 'Height', 180, 300],
        ['d', 'Depth', MIN_CABINET_DEPTH, 90], ['y', 'From floor', 0, 200]];
    dimensions.forEach(([id, t, mi, ma]) => {
        $('#sliders').insertAdjacentHTML('beforeend', sizeControlMarkup({ label: t, min: mi, max: ma, valueLabelId: id + 'v',
            inputAttributes: { id, inputmode: 'decimal', 'aria-label': id === 'y' ? 'Height above the floor' : 'Wardrobe ' + t.toLowerCase() },
            rangeAttributes: { id: id + '-range', 'data-dimension': id, 'aria-label': id === 'y' ? 'Adjust height above the floor' : 'Adjust wardrobe ' + t.toLowerCase() } }));
        // A cabinet for waste bins: the widths there is a set for (resize-fields.js). A kitchen unit with a gap beside it,
        // between the wall or its neighbours: one tap widens it to fill the room.
        if (id === 'w') {
            $('#sliders').insertAdjacentHTML('beforeend', '<small id="made-widths" class="room-field-hint small-note" hidden></small><button type="button" id="fill-gap" class="fill-gap" hidden></button>');
            lifetime.listen($('#fill-gap'), 'click', () => sceneCommands.fillSpace());
        }
        const el = $('#' + id);
        const range = /** @type {HTMLInputElement} */ ($('#' + id + '-range'));
        // A wall unit also has a height above the floor: part of its place in the room, not of its size.
        const lift = id === 'y', read = () => lift ? model.activeCabinet().y || 0 : model.activeCabinet().state[id];
        const commit = value => {
            if (Number.isFinite(value) && value !== read()) {
                const edit = history.begin();
                changes.together(() => {
                    if (lift) previewLift(value);
                    else { edits.beginDimension(/** @type {'w' | 'h' | 'd'} */ (id), edit); edits.previewDimension(value - read()); }
                    if (lift ? edit.keep() : edits.finish()) selectionState.toFurniture();
                });
            }
            ( /** @type {HTMLInputElement} */(el)).value = read();
            range.value = read();
            range.setAttribute('aria-valuetext', measureNumber(Number(range.value)) + unitSuffix());
        };
        const started = () => { selectionState.change({ editingSize: /** @type {'w' | 'h' | 'd'} */ (id) }); }, finished = () => { selectionState.change({ editingSize: false }); };
        let startValue = 0;
        bindSizeSlider({ range, lifetime, history, changes,
            started: edit => { started(); startValue = read(); if (!lift) edits.beginDimension(/** @type {'w' | 'h' | 'd'} */ (id), edit); },
            finished: () => { if (!lift) edits.finish(); finished(); },
            preview: value => lift ? previewLift(value, sliderCatch(range, mi, ma)) : edits.previewDimension(value - startValue, sliderCatch(range, mi, ma)) });
        bindSizeNumber({ input: /** @type {HTMLInputElement} */ (el), lifetime, commit, started, finished });
    });
}
/** @param {import('./cabinet.ports').BindFinishSwatchesPorts} ports */
export function bindFinishSwatches(ports) {
    // Select in the panels: the pieces a person taps take the finish together.
    const { dom, commands, sceneCommands, model, scope, picking, followers, lifetime, studioCtx, openFinish } = ports;
    const { bindDecorPicker } = createDecorPicker({ studioCtx });
    const picker = createPiecePicker({ view: dom.$('#view'), keys: dom.window, lifetime, pieceAt: e => picking.pieceAt(e), pieceScreen: id => picking.pieceScreen(id), followers,
        activeId: () => model.scene.wardrobes.length ? model.scene.activeWardrobe : undefined, paint: (ids, change) => sceneCommands.paintSomePieces(ids, change),
        closePanel: () => dom.$('#left-close')?.click() });
    lifetime.cleanup(() => picker.dispose());
    const all = { openFinish, pick: load => picker.start(load), pieces: () => model.scene.wardrobes.length,
        several: () => { const ids = scope(); return ids && model.scene.wardrobes.filter(({ id }) => ids.includes(id)).map(({ state }) => state); } };
    // Fronts: its own section of the settings panel, after the doors (opened by the toolbar's `handles` tool).
    const body = dom.$('#left-body'), heading = dom.document.createElement('h2'), handles = dom.document.createElement('div');
    heading.dataset.wardrobeSection = 'handles'; heading.textContent = 'Fronts'; handles.id = 'hnds'; handles.className = 'handles-picker';
    if (body) { const reset = body.querySelector('.reset-row'); body.insertBefore(heading, reset); body.insertBefore(handles, reset); }
    bindDecorPicker(dom.$('#fins'), commands, all, body ? handles : null);
    return picker;
}
/** @param {import('./cabinet.ports').BindDoorChoicePorts} ports */
export function bindDoorChoice({ dom, commands, openFronts }) {
    const { $, document } = dom;
    // The doors' type moves into Fronts as photo cards under the layouts (door-panel.ts), as the styles are; Open / close
    // becomes a small button beside their heading.
    const doorGrid = document.querySelector('[data-d]')?.parentElement, doorSlot = $('#hnds')?.querySelector('.hp-doors');
    // Open / close: every front of the piece, as More › Open / close (a preview, never saved).
    const open = $('#open');
    if (doorGrid && doorSlot) {
        const row = document.createElement('div');
        row.className = 'door-type bar-group'; row.dataset.doorType = ''; row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Door type');
        row.innerHTML = '<div class="hp-handle-heading bar-head"><h4>Door type</h4></div>';
        for (const b of /** @type {NodeListOf<HTMLElement>} */ (doorGrid.querySelectorAll('[data-d]'))) { b.className = 'bar-card'; b.innerHTML = typeCard(b.dataset.d ?? ''); }
        doorGrid.className = 'door-grid door-styles bar-cards'; row.append(doorGrid);
        doorSlot.insertBefore(row, doorSlot.querySelector('[data-sliding-doors]'));
        if (open) { open.className = 'mp-pick hp-open bar-link'; row.firstElementChild?.append(open); }
    }
    if (open) open.onclick = () => { openFronts(); };
    /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('[data-d]')).forEach(b => b.onclick = () => commands.setDoors(/** @type {import('../../../design/domain/wardrobe/editor-design').EditorDesign['doors']} */ (b.dataset.d)));
    // Which side the doors hang: in Fronts (handles-panel.ts), else after the finishes.
    const slot = $('#hnds')?.querySelector('.hp-hang'), fins = $('#fins');
    if ((slot ?? fins)?.insertAdjacentHTML && !document.querySelector('#door-hang')) {
        (slot ?? fins).insertAdjacentHTML(slot ? 'beforeend' : 'afterend', '<div id="door-hang" class="door-hang" role="group" aria-label="Door handle and hinge side"><span>Handle side</span><div class="door-hang-seg">'
            + '<button type="button" data-hang="" title="Automatic handle placement">Auto</button>'
            + '<button type="button" data-hang="right" title="Handle on the left · hinges on the right">Left</button>'
            + '<button type="button" data-hang="left" title="Handle on the right · hinges on the left">Right</button></div></div>');
        // A corner's left/right half changes the door layout, independent of handle placement.
        (doorSlot ?? fins)?.insertAdjacentHTML(doorSlot ? 'beforeend' : 'afterend', '<div id="corner-side" class="door-hang hp-corner" role="group" aria-label="Corner door side" hidden><span>Corner door</span><div class="door-hang-seg">'
            + '<button type="button" data-hang="corner-l" title="Door on the left half · blind panel on the right">Left half</button>'
            + '<button type="button" data-hang="corner-r" title="Door on the right half · blind panel on the left">Right half</button></div></div>');
        /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('#door-hang [data-hang],#corner-side [data-hang]')).forEach(b => b.onclick = () => commands.setDoorHang(/** @type {'left' | 'right' | 'corner-l' | 'corner-r' | null} */ (b.dataset.hang || null)));
    }
}
/** @param {import('./cabinet.ports').RenderDoorChoicesPorts} ports */
export function renderDoorChoices({ dom, }) {
    const { document } = dom;
    for (const b of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('[data-d]'))) {
        const k = b.dataset.d;
        b.setAttribute('type', 'button');
        b.setAttribute('aria-label', k === 'none' ? 'No doors' : k + ' doors');
    }
}
/** @param {import('./cabinet.ports').BindWardrobeSelectPorts} ports */
export function bindWardrobeSelect({ dom, inspector }) {
    const { $ } = dom;
    $('#wardrobe-select').onchange = e => inspector.selectCabinet(Number(( /** @type {HTMLInputElement} */(e.target)).value));
}
/** @param {import('./cabinet.ports').BindWardrobeAddPorts} ports */
export function bindWardrobeAdd({ dom, inspector }) {
    const { $ } = dom;
    $('#wardrobe-add').onclick = () => inspector.addCabinet();
}
/** @param {import('./cabinet.ports').BindResetAllPorts} ports */
export function bindResetAll({ dom, inspector, selectionState, plannerState, sceneCommands }) {
    const { $ } = dom;
    $('#reset-all').onclick = () => {
        if (!sceneCommands.resetCabinet()) {
            return;
        }
        inspector.hidePop();
        plannerState.emptyDismissed = false;
        selectionState.toFurniture();
    };
}
