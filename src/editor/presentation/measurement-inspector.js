import { sceneMeasurementBadge } from '../../view-3d/presentation/scene-measurement-badge';
import { tags } from '../../kit/presentation/storage-tags.js';
import { syncResizeFields } from '../../kit/presentation/size-control';
import { wardrobePanelThickness } from '../../furniture/domain/wardrobe/carcass';
import { fittingDepthOf } from '../../furniture/domain/wardrobe/door-fit';
import { measureNumber, capWord, esc, unitSuffix } from '../../kit/presentation/editor-format.js';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
/** @param {Pick<import('./inspector-presenter.ports').CreateInspectorPresenterPorts, 'studioCtx' | 'dom' | 'geometry' | 'shell' | 'commands' | 'rendering' | 'model' | 'history'> & { callbacks: Pick<ReturnType<typeof import('./inspector-presenter.js').createInspectorPresenter>, 'histUI' | 'hidePop' | 'divWord'> }} ports */
export function createMeasurementInspector({ studioCtx, dom, geometry, model, callbacks }) {
    requireStudioCtx(studioCtx, 'createMeasurementInspector');
    const { $ } = dom;
    function editableItemClearance(el, i, j, side) {
        const m = geometry.itemMeasurements(i, j);
        if (!m) return;
        sceneMeasurementBadge(el, { kind: 'item-gap', section: i, index: j, side },
            side === 'top' ? 'Distance above item' : 'Distance below item', side === 'top' ? m.gapAbove : m.gapBelow, 'vertical');
    }
    function editableDividerClearance(el, index, side) {
        const m = geometry.dividerMeasurements(index);
        if (!m) return;
        const label = m.hor ? (side === 'before' ? 'Distance below shelf' : 'Distance above shelf')
            : (side === 'before' ? 'Distance left of divider' : 'Distance right of divider');
        sceneMeasurementBadge(el, { kind: 'board-gap', index, side }, label, m[side], m.hor ? 'vertical' : 'horizontal');
    }
    function dividerUI(force = false) {
        const d = model.activeCabinet().state.dividers?.[model.activeCabinet().state.divider], panel = $('#pop4');
        if (!force && !panel.classList.contains('show') && !$('#app').classList.contains('v-div') && !dom.document.querySelector('.contextual-control-popover:not([hidden])')) {
            return;
        }
        if (!d) {
            callbacks.hidePop();
            return;
        }
        {
            // Vertical dividers have a height; shelves are set by their gaps alone.
            const vertical = d.orientation !== 'horizontal', heightRow = $('#divider-height-row');
            heightRow.hidden = !vertical;
            heightRow.style.display = vertical ? '' : 'none';
            if (vertical) /** @type {HTMLInputElement} */ ($('#dheight')).value = String(d.y1 - d.y0);
            const w = callbacks.divWord(model.activeCabinet().state.divider);
            $('#divider-title').textContent = panel.dataset.contextSection === 'resize' ? 'Size' : capWord(w);
            $('#divider-remove').title = 'Remove this ' + w;
            $('#divider-close').setAttribute('aria-label', 'Close ' + w + ' settings');
            panel.querySelector('.pmin')?.setAttribute('aria-label', 'Collapse ' + w + ' panel');
            panel.querySelector('.item-actions')?.setAttribute('aria-label', capWord(w) + ' actions');
        }
        {
            const dup = $('#divider-dup'), spot = geometry.boardCopy(model.activeCabinet().state.divider);
            dup.disabled = spot == null;
            dup.title = spot == null ? 'No room for another ' + callbacks.divWord(model.activeCabinet().state.divider) + ' in this piece' : 'Duplicate this ' + callbacks.divWord(model.activeCabinet().state.divider);
        }
        {
            const m = geometry.dividerMeasurements(model.activeCabinet().state.divider);
            if (m) {
                const stock = wardrobePanelThickness(studioCtx, model.activeCabinet().state);
                const w = callbacks.divWord(model.activeCabinet().state.divider), hor = m.hor, f = measureNumber, names = hor ? ['Gap below', 'Gap above'] : ['Gap left', 'Gap right'], ws = geometry.widths(), bayL = stock + ws.slice(0, d.i).reduce((a, b) => a + b + stock, 0);
                [0, 1].forEach(k => {
                    const input = $('#dgap' + k);
                    $('#dgap' + k + '-l').textContent = names[k];
                    input.setAttribute('aria-label', names[k]);
                    ( /** @type {HTMLInputElement} */(input)).max = String(m.before + m.after);
                    if (document.activeElement !== input) {
                        ( /** @type {HTMLInputElement} */(input)).value = String(k ? m.after : m.before);
                    }
                });
                const rows = [['Size · width × height × depth', f(m.width) + ' × ' + f(m.height) + ' × ' + f(m.depth) + unitSuffix()], [hor ? 'Free below / above' : 'Free left / right', f(m.before) + ' / ' + f(m.after) + unitSuffix()], ['X · left → right edge', f(bayL + m.x0) + ' → ' + f(bayL + m.x1) + unitSuffix()], ['Y · bottom → top from floor', f(geometry.interiorFloor() + m.y0) + ' → ' + f(geometry.interiorFloor() + m.y1) + unitSuffix()], ['Z · back → front', f(fittingDepthOf(studioCtx, model.activeCabinet().state).z0) + ' → ' + f(fittingDepthOf(studioCtx, model.activeCabinet().state).z1) + unitSuffix()]];
                const cut = geometry.boardFit(d.i, geometry.dividerRect(d), d.orientation);
                if (cut?.cut) {
                    rows.splice(1, 0, ['Cut to the top', hor ? 'angled · ' + f(cut.length) + unitSuffix() + ' whole board' : 'angled top']);
                }
                $('#dmeas').innerHTML = rows.map(r => '<b>' + r[0] + '</b><span>' + esc(r[1]) + '</span>').join('');
            }
        }
        $('#divider-hint').innerHTML = tags([d.orientation === 'horizontal' ? 'Drag ↕' : 'Drag ↔', 'Boundary snap']);
        syncResizeFields(panel);
    }
    return { editableItemClearance, editableDividerClearance, dividerUI };
}
