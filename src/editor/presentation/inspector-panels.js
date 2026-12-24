import { takeMobilePanel } from '../../kit/presentation/mobile-panel-owner.js';
import { animateMobileSheetClose } from '../../kit/presentation/mobile-sheet-motion.js';
import * as THREE from "three";
import { itemName } from '../../furniture/domain/wardrobe/catalog.js';
import { wardrobePanelThickness } from '../../furniture/domain/wardrobe/carcass';
import { measureNumber, esc, unitSuffix } from '../../kit/presentation/editor-format.js';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
/** Add sheets that add to the scene (the room's parts, fixtures, new furniture) rather than into the selected space. */
const SCENE_ADD = ['ceilings', 'fixtures', 'furnishings', 'room', 'studio', 'wall', 'wardrobe', 'kitchen', 'furniture'];
/** @param {Pick<import('./inspector-presenter.ports').CreateInspectorPresenterPorts, 'studioCtx' | 'dom' | 'geometry' | 'model' | 'resources' | 'cameraState' | 'camera'> & { callbacks: Pick<ReturnType<typeof import('./inspector-presenter.js').createInspectorPresenter>, 'hidePop' | 'renderAddChoices' | 'itemUI' | 'dividerUI'> & { syncAddChoices: () => void, openDoors: (still: () => boolean) => void } }} ports */
export function createInspectorPanels({ studioCtx, dom, geometry, model, resources, cameraState, camera, callbacks }) {
    requireStudioCtx(studioCtx, 'createInspectorPanels');
    const { $ } = dom;
    function sideFor() {
        const ws = geometry.widths(), i = model.activeCabinet().chosen.bay;
        let x, y;
        const g = model.activeCabinet().chosen.item >= 0 ? geometry.itemGeom(i, model.activeCabinet().chosen.item) : null;
        if (g) {
            x = (g.x0 + g.x1) / 2;
            y = (g.y0 + g.y1) / 2;
        }
        else {
            const stock = wardrobePanelThickness(studioCtx, model.activeCabinet().state);
            x = stock + ws.slice(0, i).reduce((a, b) => a + b + stock, 0) + ws[i] / 2;
            y = model.activeCabinet().state.h / 2;
        }
        const q = new THREE.Vector3(-model.activeCabinet().state.w / 2 + x, y, model.activeCabinet().state.d / 2), r = $('#view').getBoundingClientRect();
        resources.cam.updateMatrixWorld();
        q.project(resources.cam);
        return (q.x - 2 * cameraState.vs / r.width) / cameraState.vz > 0 ? 'l' : 'r';
    }
    function dockPop(p) {
        p.classList.add("docked");
        p.dataset.side = "r";
        p.style.top = p.style.left = p.style.right = "";
    }
    /** The panels are folded to their heading: all of them, or none. */
    let folded = false;
    function syncFold(p) {
        p.classList.toggle('min', folded);
        const b = p.querySelector('.pmin');
        b.textContent = folded ? '▴' : '▾';
        b.title = folded ? 'Expand panel' : 'Collapse panel';
        b.setAttribute('aria-label', b.title);
        b.setAttribute('aria-expanded', String(!folded));
    }
    /** Folds the panels, or opens them again, by the button on `p`. */
    function foldPanel(p) { folded = !folded; syncFold(p); }
    /** The next panel shown is open. */
    function unfoldPanels() { folded = false; }
    function placePop(p, e, v) {
        syncFold(p);
        dockPop(p);
    }
    /** @param {MouseEvent | { clientX: number, clientY: number } | null} e @param {string} id @param {string | null} [mode] */
    function showPop(e, id, mode = null) {
        if ((id === '#pop3' || id === '#pop4') && mode !== 'resize') {
            callbacks.hidePop();
            takeMobilePanel(dom, $(id));
            camera.camRelease();
            return;
        }
        const p = $(id), v = $('#view').getBoundingClientRect();
        if (mode === 'resize') p.dataset.contextSection = 'resize';
        else delete p.dataset.contextSection;
        animateMobileSheetClose($('#left'));
        $('#app').classList.remove('props-open');
        callbacks.hidePop();
        takeMobilePanel(dom, p);
        if (id === '#pop2') {
            // This catalogue has no expand control: never inherit a collapsed inspector.
            unfoldPanels();
            // Add item adds to the selected furniture; Walls, Wall items, Wardrobe and Cabinets add to the scene. `beside`:
            // the fittings of what was just chosen, there without being asked for (left-bar.ts).
            if (SCENE_ADD.includes(mode)) p.dataset.addContext = mode;
            else {
                delete p.dataset.addContext;
                if (mode !== 'beside') showInside();
            }
            callbacks.renderAddChoices();
        }
        p.classList.add('show');
        p.scrollTop = 0;
        popUI();
        callbacks.itemUI();
        callbacks.dividerUI();
        placePop(p, e, v);
        if (id === '#pop2') {
            $('#app').classList.add('adding', 'inspecting');
            camera.camRelease();
        }
        else {
            $('#app').classList.remove('adding');
            $('#app').classList.add('inspecting');
            camera.camRelease();
        }
    }
    /** What is added goes behind the chosen piece's doors: they open, and stay open while the fittings are shown. */
    function showInside() {
        const p = $('#pop2');
        callbacks.openDoors(() => p.classList.contains('show') && !p.dataset.addContext);
    }
    function popUI() {
        const p = $('#pop2');
        if (!p.classList.contains('show')) {
            return;
        }
        const ws = geometry.widths(), { bay: i, space: at } = model.activeCabinet().chosen, iw = ws.reduce((a, b) => a + b), w = ws[i], one = model.activeCabinet().state.n < 2;
        const titles = { ceilings: 'Ceiling', fixtures: 'Fixtures', furnishings: 'Furnishings', room: 'Walls', studio: 'Add', wall: 'Add', wardrobe: 'Add wardrobe', kitchen: 'Add cabinet', furniture: 'Add furniture' };
        $('#ptitle').textContent = titles[p.dataset.addContext] ?? 'Add fitting';
        const space = geometry.sectionSpaceMeasurements(i, at);
        $('#section-meta').textContent = 'Space · W ' + measureNumber(space.w) + ' × H ' + measureNumber(space.h + space.foot) + ' × D ' + measureNumber(space.dep) + unitSuffix() + ' free';
        $('#pfree').textContent = measureNumber(geometry.free(i)) + unitSuffix() + ' free';
        const content = dom.document.querySelector('#pcont');
        if (content) {
            content.innerHTML = model.activeCabinet().state.secs[i].length ? model.activeCabinet().state.secs[i].map((it, j) => '<button type="button" data-r="' + j + '"><span>' + esc(itemName(it)) + '</span><small>' + measureNumber(it.h) + unitSuffix() + '</small></button>').reverse().join('') : '<p class="sub">Empty · Add fitting</p>';
        }
        callbacks.syncAddChoices();
    }
    function swapPop(to) {
        if (to === '#pop3' || to === '#pop4') {
            showPop(null, to);
            return;
        }
        if (to === '#pop2') {
            // Returning from item editing must reset the catalogue's scene context and collapsed state too.
            showPop(null, to);
            return;
        }
        const o = to === '#pop2' ? '#pop3' : '#pop2', f = $(o), t = $(to);
        t.style.left = f.style.left;
        t.style.right = f.style.right;
        t.style.top = f.style.top;
        t.dataset.side = f.dataset.side || '';
        t.classList.toggle('docked', f.classList.contains('docked'));
        animateMobileSheetClose(f);
        f.classList.remove('show');
        takeMobilePanel(dom, t);
        t.classList.add('show');
        syncFold(t);
        $('#app').classList.add('inspecting');
        $('#app').classList.toggle('adding', to === '#pop2');
    }
    return { showInside, sideFor, dockPop, foldPanel, unfoldPanels, placePop, showPop, popUI, swapPop };
}
