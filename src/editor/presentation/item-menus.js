import { MODS } from '../../furniture/domain/wardrobe/catalog.js';
import { createActionBar } from '../../kit/presentation/action-bar.js';
/** What stands at the chosen part of a piece on the picture: its bar, the kinds a fitting can become, and the menu of a right
 * click. They are made hidden here, stand on the page once bound (bindings/item-menus.js), and item-actions.js shows them.
 * @param {Pick<ReturnType<typeof import('../../kit/presentation/editor-dom.js').createEditorDom>, 'document' | 'setId'>} dom */
export function createItemMenus(dom) {
    const { document } = dom;
    const bar = /** @type {HTMLElement} */ (createActionBar(document, 'Item actions', [{key:'dup',title:'Duplicate (Ctrl/Cmd+D)'},{key:'del',title:'Remove (Delete)'},{key:'typ',title:'Change type'}]));
    dom.setId(bar, 'item-bar');
    bar.hidden = true;
    const types = document.createElement('div');
    dom.setId(types, 'item-type-menu');
    types.hidden = true;
    types.innerHTML = Object.entries(MODS).filter(([k]) => k !== 'void').map(([k, m]) => '<button type="button" data-itm="' + k + '">' + (k === 'short' ? 'Hanging rail' : m.n) + '</button>').join('');
    const context = document.createElement('div');
    dom.setId(context, 'ctx-menu');
    context.hidden = true;
    context.setAttribute('role', 'menu');
    context.innerHTML = [['dup', 'Duplicate', 'Ctrl/Cmd+D'], ['del', 'Remove', 'Del'], ['swap', 'Swap with another item', ''], ['al-l', 'Align left', ''], ['al-c', 'Centre', ''], ['al-r', 'Align right', ''], ['full', 'Full width', '']].map(([k, t, h]) => '<button type="button" role="menuitem" data-cm="' + k + '"' + (k === 'del' ? ' class="dl"' : '') + '>' + t + (h ? '<kbd>' + h + '</kbd>' : '') + '</button>').join('');
    return { bar, types, context };
}
