import { recoverPreview } from '../../../room/presentation/picker-preview';
import { MODS, ADD_ORDER } from '../../../furniture/domain/wardrobe/catalog.js';
import { icon } from '../../../kit/presentation/editor-format.js';
/** Add item: the panel and the pill menu.
 * Event bindings only: each binder reads controls and calls commands or presenters it is given. */
/** @param {import('./add-menu.ports').BindPillAddMenuPorts} ports */
export function bindPillAddMenu({ dom, commands, elements }) {
    const { document } = dom;
    for (const k of ADD_ORDER) {
        const m = MODS[k], b = document.createElement('button');
        b.className = 'mi';
        b.dataset.m = k;
        b.setAttribute('role', 'menuitem');
        b.setAttribute('aria-keyshortcuts', m.k);
        b.innerHTML = icon(k) + '<span>' + m.n + '</span><kbd>' + m.k + '</kbd>';
        b.onclick = () => {
            elements.pillMenu.hidden = true;
            commands.addMod(/** @type {import('../../../design/domain/wardrobe/wardrobe').ItemKind} */ (k));
        };
        elements.pillMenu.appendChild(b);
    }
}
/** @param {import('./add-menu.ports').BindPillMenuDismissPorts} ports */
export function bindPillMenuDismiss({ dom, lifetime, elements }) {
    const { window } = dom;
    lifetime.listen(window, 'pointerdown', e => {
        if (!e.target.closest(dom.selector('#pill-menu,.lbl.add'))) {
            elements.pillMenu.hidden = true;
        }
    }, true);
}
/** @param {import('./add-menu.ports').BindAddPanelPorts} ports */
export function bindAddPanel({ dom, inspector, model, selectionState, commands, lifetime }) {
    const { $ } = dom;
    // Image errors do not bubble. Capture also covers cards rebuilt after a filter change.
    lifetime.listen($('#pop2'), 'error', recoverPreview, true);
    lifetime.listen($('#pop2'), 'click', e => {
        const b = e.target.closest(dom.selector('button'));
        if (!b || dom.controlId(b) === 'px') {
            return;
        }
        // Beside the room the fittings stay open: the doors in front of them open once something is put behind them.
        const i = model.activeCabinet().chosen.bay, d = b.dataset, puts = d.m ?? d.possession ?? d.a;
        if (puts !== undefined && $('#pop2').dataset.addContext === undefined) inspector.showInside();
        if (d.r !== undefined) {
            selectionState.toFurniture({ inside: { item: +d.r } });
            inspector.swapPop('#pop3');
            inspector.itemUI();
        }
        else if (d.m) {
            commands.addMod(d.m);
        }
        else if (d.possession) {
            commands.addPossessionShelf(d.possession);
        }
        else if (d.a === 'fit') {
            commands.run(() => commands.autofill(i));
        }
        else if (d.a === 'clear') {
            commands.clearSection(i);
        }
        else if (d.a === 'divider') {
            commands.addSpaceDivider();
            if (model.activeCabinet().chosen.divider >= 0) {
                inspector.showPop(null, '#pop4');
            }
        }
    });
}
