/** Item menus in the view: the item type menu, the context menu and the mobile Cancel move button.
 * Event bindings only: each binder reads controls and calls commands or presenters it is given. */
/** @param {import('./item-menus.ports').BindItemMenusPorts} ports */
export function bindItemMenus({ dom, inspector, itemMenus, picking, renderState, selectionState, resources, model, lifetime }) {
    const { $, document, window } = dom;
    const cancelMove = document.createElement('button');
    cancelMove.type = 'button';
    cancelMove.className = 'mobile-cancel-move';
    cancelMove.textContent = 'Cancel move';
    cancelMove.hidden = true;
    $('#view').append(cancelMove);
    lifetime.listen(cancelMove, 'click', () => $('#move-cancel').click());
    (function buildItemBar() {
        const { bar, types, context } = itemMenus;
        $('#view').append(bar, types, context);
        for (const el of [bar, types, context]) {
            lifetime.listen(el, 'pointerdown', e => e.stopPropagation());
            lifetime.listen(el, 'mousedown', e => e.preventDefault());
            lifetime.listen(el, 'contextmenu', e => e.preventDefault());
        }
        bar.onclick = e => {
            const b = /** @type {HTMLButtonElement | null} */ (/** @type {Element} */ (e.target).closest(dom.selector('[data-ib]')));
            if (!b || b.disabled) {
                return;
            }
            const k = b.dataset.ib;
            if (model.activeCabinet().chosen.divider >= 0 && (k === 'dup' || k === 'del')) {
                $(k === 'dup' ? '#divider-dup' : '#divider-remove').click();
                return;
            }
            if (k === 'typ') {
                const was = !types.hidden;
                inspector.closeItemMenus();
                types.hidden = was;
                if (!was) {
                    inspector.placeItemTypeMenu();
                }
                return;
            }
            inspector.itemAction(k);
        };
        types.onclick = e => {
            const b = /** @type {HTMLButtonElement | null} */ (/** @type {Element} */ (e.target).closest(dom.selector('[data-itm]')));
            if (b) {
                inspector.itemAction('t-' + b.dataset.itm);
            }
        };
        context.onclick = e => {
            const b = /** @type {HTMLButtonElement | null} */ (/** @type {Element} */ (e.target).closest(dom.selector('[data-cm]')));
            if (b) {
                inspector.itemAction(b.dataset.cm);
            }
        };
        lifetime.listen(window, 'pointerdown', e => {
            if (!e.target.closest(dom.selector('#item-bar,#item-type-menu,#ctx-menu'))) {
                inspector.closeItemMenus();
            }
        }, true);
        lifetime.listen(window, 'keydown', e => {
            if (e.key === 'Escape' && ((!types.hidden) || (!context.hidden))) {
                e.stopImmediatePropagation();
                inspector.closeItemMenus();
            }
        }, true);
        lifetime.listen(resources.cv, 'wheel', inspector.closeItemMenus, { passive: true });
        lifetime.listen(resources.cv, 'contextmenu', e => {
            if (!selectionState.focusOn || !inspector.inside()) {
                return;
            }
            const m = picking.cast(e, renderState.allItemHits);
            if (!m || m.object.userData.wardrobe !== model.scene.activeWardrobe || m.object.userData.divider !== undefined) {
                inspector.closeItemMenus();
                return;
            }
            e.preventDefault();
            const u = m.object.userData;
            selectionState.toFurniture({ inside: { bay: u.i, item: u.j, divider: -1 }, deep: true });
            inspector.showPop(e, '#pop3');
            inspector.closeItemMenus();
            const vr = $('#view').getBoundingClientRect();
            context.hidden = false;
            inspector.placeFloating(context, e.clientX - vr.left, e.clientY - vr.top);
        });
    })();
}
