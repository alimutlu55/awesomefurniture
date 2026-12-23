/** Floating panels and the toolbar: minimise, drag, close, colour scheme.
 * Event bindings only: each binder reads controls and calls commands or presenters it is given. */
/** DOM event bindings call application commands through the mounted view ports. */
/** @param {import('./panels.ports').BindColorSchemeChangePorts} ports */
export function bindColorSchemeChange({ dom, rendering, lifetime }) {
    const { matchMedia } = dom;
    lifetime.listen(matchMedia('(prefers-color-scheme: dark)'), 'change', rendering.theme);
}
/** @param {import('./panels.ports').AddToolbarSeparatorPorts} ports */
export function addToolbarSeparator({ dom, }) {
    const { $ } = dom;
    $('#toolbar').insertAdjacentHTML('beforeend', '<span class="sep"></span>');
}
/** @param {import('./panels.ports').BindPanelMinimizePorts} ports */
export function bindPanelMinimize({ dom, inspector, lifetime }) {
    const { document } = dom;
    /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('.pop .pmin')).forEach(b => lifetime.listen(b, 'click', e => {
        e.stopPropagation();
        inspector.foldPanel(b.closest(dom.selector('.pop')));
    }));
}
/** @param {import('./panels.ports').BindPanelHeaderDragPorts} ports */
export function bindPanelHeaderDrag({ dom, inspector, lifetime }) {
    const { document } = dom;
    /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('.pop .ph')).forEach(h => {
        h.title = '';
        lifetime.listen(h, 'dblclick', e => {
            if (e.target.closest(dom.selector('button'))) {
                return;
            }
            inspector.dockPop(h.closest(dom.selector('.pop')));
        });
    });
}
/** @param {import('./panels.ports').BindPropertiesPanelClosePorts} ports */
export function bindPropertiesPanelClose({ dom, inspector }) {
    const { $ } = dom;
    $('#px').onclick = inspector.hidePop;
}
