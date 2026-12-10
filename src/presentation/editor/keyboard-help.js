import { MODS } from '../../domain/wardrobe/catalog.js';
import { fittingProduct } from '../../domain/wardrobe/fittings';
/**
 * The menu button's icon and the keyboard help sheet (#keys): the keys that add each fitting, then moving, editing,
 * mouse and touch.
 * @param {{ $: (selector: string) => any, document: Pick<Document, 'getElementById'> }} params
 */
export function renderKeyboardHelp({ $, document }) {
    $('#menu-btn').innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5h.01M12 12h.01M12 19h.01" stroke-width="3"/></svg>';
    (() => {
        const k = (a, b) => '<kbd>' + a + '</kbd><span>' + b + '</span>', h = t => '<h3>' + t + '</h3>';
        const keysOf = product => '<div class="kc">' + Object.entries(MODS).filter(([key]) => fittingProduct(key) === product).map(([, m]) => '<span><kbd>' + m.k + '</kbd>' + m.n + '</span>').join('') + '</div>';
        document.getElementById('keys').innerHTML = h('Add to the selected section') + keysOf('wardrobe') + h('Add to a kitchen cabinet') + keysOf('kitchen')
            + h('Move around') + k('← →', 'Previous / next section') + k('↑ ↓', 'Next item up / down') + k('Esc', 'Deselect or cancel a move')
            + h('Edit') + k('⌫', 'Remove the selected item') + k('Shift + arrows', 'Move the selected item or divider') + k('Ctrl/⌘ Z', 'Undo') + k('Ctrl/⌘ ⇧ Z', 'Redo')
            + h('Mouse and touch') + k('Click', 'Select a section or item') + k('Drag item', 'Move freely, view turns to the front · Alt = no snap · Shift-drag swaps') + k('Drag background', 'Orbit') + k('Scroll / pinch', 'Zoom');
    })();
}
