import { dropdowns, optionalControl } from './editor-dom.js';
import { animateMobileSheetClose, dismissMobileSheetExits } from './mobile-sheet-motion.js';
import { panelsOverRoom } from './panel-over-room';
/** Every editor panel takes ownership of the same bottom editing surface. In the left bar the panels have a place of their
 * own: there one of them takes only that of another, and what opens over the room leaves them where they stand. */
/** @param {ReturnType<typeof import('./editor-dom.js').createEditorDom>} dom
 * @param {HTMLElement} panel */
export function takeMobilePanel(dom, panel) {
    const { $ } = dom, app = $('#app'), settings = $('#left'), pops = ['#pop2','#pop3','#pop4'].map(id => $(id));
    const shared = panelsOverRoom(app), inBar = !shared && (panel === settings || pops.includes(panel));
    if (shared || inBar) {
        for (const other of pops) if (other !== panel) other.classList.remove('show');
        if (panel !== settings) app.classList.remove('props-open');
        app.classList.remove('inspecting','adding');
    }
    if (inBar) return;
    for (const [trigger, id] of dropdowns) {
        const other = $('#' + id);
        if (other === panel) continue;
        other.hidden = true;
        $('#' + trigger).setAttribute('aria-expanded','false');
    }
    const wizard = optionalControl(dom, '#wizard');
    if (wizard && panel !== wizard && !wizard.hidden) $('#close-wizard').click();
    dismissMobileSheetExits(app.getRootNode());
}
/** Puts the editor's panels away: the settings, and each of `panels` (every other one that is open).
 * @param {HTMLElement} app the editor's root
 * @param {Iterable<Element>} [panels] */
export function closeEditorPanels(app, panels = app.querySelectorAll('.pop.show')) {
    for (const panel of [...panels]) { animateMobileSheetClose(panel); panel.classList.remove('show'); }
    app.classList.remove('props-open','inspecting','adding');
    app.classList.add('props-hidden');
}
