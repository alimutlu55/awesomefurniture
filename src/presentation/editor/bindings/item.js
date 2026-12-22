import { PURPOSE } from '../../../domain/wardrobe/catalog.js';
import { DRAWER_SIZING_ROW, drawerSizingChoices } from '../drawer-sizing-row';
import { NO_INSERT_CHOICE, createInsertRow, insertRowMarkup, showEveryInsert } from '../insert-row';
/** The selected item: its panel, size fields, purpose, and edge resizing.
 * Event bindings only: each binder reads controls and calls commands or presenters it is given. */
/** @param {import('./item.ports').BindItemResizeEscapePorts} ports */
export function bindItemResizeEscape({ dom, interactions, interactionState, lifetime }) {
    const { window } = dom;
    lifetime.listen(window, 'keydown', e => {
        if (interactionState.itemEdgeGesture && e.key === 'Escape') {
            e.preventDefault();
            e.stopImmediatePropagation();
            interactions.finishItemEdgeResize(true);
        }
    }, true);
}
/** @param {import('./item.ports').BindItemResizeBlurPorts} ports */
export function bindItemResizeBlur({ dom, interactions, lifetime }) {
    const { window } = dom;
    lifetime.listen(window, 'blur', () => interactions.finishItemEdgeResize(true));
}
/** @param {import('./item.ports').BindItemDimensionsPorts} ports */
export function bindItemDimensions({ dom, camera, interactions, inspector, lifetime }) {
    const { $ } = dom;
    for (const [id, edge] of [['ih', 'top'], ['iw', 'right']]) {
        const input = $('#' + id);
        lifetime.listen(input, 'focus', () => {
            camera.camRelease();
        });
        for (const event of ['change', 'blur']) {
            lifetime.listen(input, event, () => interactions.setManualItemSize(edge, ( /** @type {HTMLInputElement} */(input)).valueAsNumber));
        }
        lifetime.listen(input, 'keydown', e => {
            if (e.key === 'Enter') {
                e.preventDefault();
                interactions.setManualItemSize(edge, ( /** @type {HTMLInputElement} */(input)).valueAsNumber);
                input.blur();
            }
            else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                inspector.itemUI();
                input.blur();
            }
        });
    }
}
/** @param {import('./item.ports').BindItemPanelClosePorts} ports */
export function bindItemPanelClose({ dom, inspector }) {
    const { $ } = dom;
    $('#ix').onclick = inspector.hidePop;
}
/** @param {import('./item.ports').BindItemPanelPorts} ports */
export function bindItemPanel({ studioCtx, dom, interactions, inspector, selectionState, renderState, geometry, model, commands, lifetime }) {
    const { $ } = dom, { lookIntoDrawer } = createInsertRow({ studioCtx });
    const align = $('#ialign');
    if (align?.insertAdjacentHTML && !$('#pop3')?.querySelector?.('#ihinge')) {
        align.insertAdjacentHTML('afterend', '<div class="pr door-hang" id="ihinge" role="group" aria-label="Door handle and hinge side" hidden><span>Handle side</span><div class="door-hang-seg">'
            + '<button type="button" data-hinge="right" title="Handle on the left · hinges on the right">Left</button>'
            + '<button type="button" data-hinge="left" title="Handle on the right · hinges on the left">Right</button></div></div>'
            + '<div class="pr cargo-custom" id="icargo" role="group" aria-label="Cargo customization" hidden>'
            + '<div class="cargo-row" id="icargo-tiers" style="display:flex;align-items:center;justify-content:space-between;margin:8px 0"><span>Tiers</span><div class="door-hang-seg" id="icargo-tiers-btns"></div></div>'
            + '<div class="cargo-row" id="icargo-style" style="display:flex;align-items:center;justify-content:space-between;margin:8px 0"><span>Baskets</span><div class="door-hang-seg">'
            + '<button type="button" data-basket-style="wire" title="Classic chrome wire baskets with Separatory dividers">Wire</button>'
            + '<button type="button" data-basket-style="solid" title="Solid base with metal gallery railing">Solid</button></div></div>'
            + '<div class="cargo-row" id="icargo-mount" style="display:flex;align-items:center;justify-content:space-between;margin:8px 0"><span>Mount</span><div class="door-hang-seg">'
            + '<button type="button" data-cargo-mount="left" title="Side-mount slides on left panel (374 mm spacing)">Left</button>'
            + '<button type="button" data-cargo-mount="right" title="Side-mount slides on right panel (374 mm spacing)">Right</button>'
            + '<button type="button" data-cargo-mount="bottom" title="Bottom-mounted slides">Bottom</button></div></div></div>'
            + '<div class="pr door-hang fitting-option" id="itray" role="group" aria-label="How the shoe tray lies" hidden><span>Tray</span><div class="door-hang-seg">'
            + '<button type="button" data-tray="flat" title="A level tray">Flat</button>'
            + '<button type="button" data-tray="angled" title="Angled down towards the front: the shoes show their toes">Angled</button></div></div>'
            + '<div class="pr door-hang fitting-option" id="iset" role="group" aria-label="Which set of bins" hidden><span>Bins</span><div class="door-hang-seg">'
            + '<button type="button" data-set="tall">Tall</button><button type="button" data-set="low" title="Leaves room over it for a sink’s bowl">Low</button></div></div>'
            + `<div class="pr door-hang fitting-option" id="isizing" role="group" aria-label="${DRAWER_SIZING_ROW}" hidden><span>${DRAWER_SIZING_ROW}</span><div class="door-hang-seg">`
            + drawerSizingChoices.map(c => `<button type="button" data-drawer-sizing="${c.value}" title="${c.title}">${c.text}</button>`).join('') + '</div></div>'
            + insertRowMarkup);
    }
    lifetime.listen($('#pop3'), 'click', e => {
        const b = e.target.closest(dom.selector('button'));
        if (!b || dom.controlId(b) === 'ix') {
            return;
        }
        const i = model.activeCabinet().state.sel, a = model.activeCabinet().state.secs[i], j = model.activeCabinet().state.item, it = a[j], d = b.dataset;
        if (!it) {
            return;
        }
        if (d.iwfull) {
            commands.editItem(i, j, { fullWidth: true });
        }
        else if (d.al !== undefined) {
            commands.editItem(i, j, { align: d.al });
        }
        else if (d.hinge === 'left' || d.hinge === 'right') {
            commands.editItem(i, j, { hinge: d.hinge });
        }
        else if (d.tiers !== undefined) {
            commands.editItem(i, j, { tiers: Number(d.tiers) });
        }
        else if (d.basketStyle === 'wire' || d.basketStyle === 'solid') {
            commands.editItem(i, j, { basketStyle: d.basketStyle });
        }
        else if (d.cargoMount === 'left' || d.cargoMount === 'right' || d.cargoMount === 'bottom') {
            commands.editItem(i, j, { cargoMount: d.cargoMount });
        }
        else if (d.tray === 'flat' || d.tray === 'angled') {
            commands.editItem(i, j, { tray: d.tray });
        }
        else if (d.set === 'tall' || d.set === 'low') {
            commands.editItem(i, j, { set: d.set });
        }
        else if (d.drawerSizing) {
            commands.setDrawerSizing( /** @type {import('../../../domain/wardrobe/drawer-stacks').DrawerSizing} */(d.drawerSizing), { bay: i, item: j });
        }
        else if (d.insert) {
            commands.editItem(i, j, { insert: d.insert === NO_INSERT_CHOICE ? null : /** @type {import('../../../domain/wardrobe/drawer-inserts').DrawerInsertKey} */ (d.insert) });
            lookIntoDrawer(model.scene, renderState.frontMotion);
        }
        else if (d.insertMore !== undefined) {
            showEveryInsert(b);
            inspector.itemUI();
        }
        else if (d.t) {
            commands.editItem(i, j, { kind: d.t });
        }
        else if (d.f !== undefined) {
            commands.editItem(i, j, { finish: d.f });
        }
        else if (d.ia === 'up') {
            interactions.performMove(geometry.planItemMove({ i, j }, i, geometry.verticalNeighbor(i, j, 1), true));
        }
        else if (d.ia === 'down') {
            interactions.performMove(geometry.planItemMove({ i, j }, i, geometry.verticalNeighbor(i, j, -1), true));
        }
        else if (d.ia === 'dup') {
            commands.duplicateItem(i, j);
        }
        else if (d.ia === 'str') {
            commands.editItem(i, j, { stretch: true });
        }
        else if (d.ia === 'back') {
            model.activeCabinet().state.item = -1;
            selectionState.pillOn = true;
            inspector.update();
        }
        else if (d.ia === 'del') {
            commands.deleteItem(i, j);
        }
    });
}
/** @param {import('./item.ports').PopulateStoragePurposesPorts} ports */
export function populateStoragePurposes({ dom, }) {
    const { $, document } = dom;
    Object.entries(PURPOSE).forEach(([value, name]) => {
        const o = document.createElement('option');
        o.value = value;
        o.textContent = name;
        $('#ipurpose').appendChild(o);
    });
}
/** @param {import('./item.ports').BindItemPurposePorts} ports */
export function bindItemPurpose({ dom, model, commands }) {
    const { $ } = dom;
    $('#ipurpose').onchange = e => commands.editItem(model.activeCabinet().state.sel, model.activeCabinet().state.item, { purpose: /** @type {import('../../../domain/wardrobe/wardrobe').StoragePurpose} */ (( /** @type {HTMLInputElement} */(e.target)).value) });
}
