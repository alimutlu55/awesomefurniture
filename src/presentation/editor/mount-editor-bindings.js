import { optionalControl } from './editor-dom.js';
import { takeMobilePanel } from './mobile-panel-owner.js';
import { bindTactileCanvas } from './tactile-canvas';
import { animateMobileSheetClose } from './mobile-sheet-motion.js';
import { createContextualToolbar } from './contextual-toolbar.js';
import { doorToolAction, leafContext, leafControls, leafToolState } from './front-actions';
import { createViewModes } from './view-modes';
import { createDoorMode } from './door-mode';
import { createStudio2DPlanner } from './studio-2d-planner';
import { bindSceneReset } from './scene-reset';
import { createResizePresenter } from './resize-presenter.js';
import { mountResizeFields } from './resize-fields.js';
import { bindDividerClose, bindDividerGap, bindDividerHeight, bindDividerRemove } from './bindings/divider.js';
import { bindSecMinus, bindSecPlus, bindSectionDiagram } from './bindings/sections.js';
import { bindCabinetDimensions, bindFinishSwatches, bindDoorChoice, renderDoorChoices, bindWardrobeSelect, bindWardrobeAdd, bindResetAll } from './bindings/cabinet.js';
import { bindPillAddMenu, bindPillMenuDismiss, bindAddPanel } from './bindings/add-menu.js';
import { bindUndoButton, bindRedoButton, bindEditShortcuts } from './bindings/history.js';
import { bindItemResizeEscape, bindItemResizeBlur, bindItemDimensions, bindItemPanelClose, bindItemPanel, populateStoragePurposes, bindItemPurpose } from './bindings/item.js';
import { bindSwapMode, bindMoveCancel, bindMovePreviewKeydown, bindMovePreviewKeyup } from './bindings/move.js';
import { bindEmptySceneDismiss, bindLaunchWizard, bindEmptySceneLaunch, bindCloseWizard, bindWizardInputs, bindIdeaApply, bindWizardBackdropClose, bindWizardFocusTrap } from './bindings/wizard.js';
import { bindColorSchemeChange, addToolbarSeparator, bindPanelMinimize, bindPanelHeaderDrag, bindPropertiesPanelClose } from './bindings/panels.js';
import { createTouchCamera } from './touch-camera';
import { observeViewportSize, bindCanvasPointerdown, bindCanvasPointermove, bindCanvasPointerup, bindCanvasPointercancel, bindCanvasLostpointercapture, bindCanvasGestureBlur, bindCanvasWheel, bindCanvasPointerleave, bindCanvasGestureEscape } from './bindings/canvas.js';
import { bindItemMenus } from './bindings/item-menus.js';
import { bindEscapeKey } from './bindings/keyboard.js';
import * as wizardBindings from './wizard-bindings.js';
import * as shellBindings from './shell-bindings.js';
import { MODS } from '../../domain/wardrobe/catalog.js';
import { fittingProduct } from '../../domain/wardrobe/fittings';
import { furnitureKind, furnitureModule } from '../../domain/furniture/furniture';
import { isFixture, installationKind } from '../../domain/kitchen/kitchen-units';
import { OPENING_KINDS } from '../../domain/studio/wall-utilities';
import { selectedPiece } from '../../domain/pieces/pieces';
import { defaultCatalogPort } from '../../domain/catalog/catalog-port';
import { PLATFORM_STUDIO } from '../../domain/catalog/platform-catalog';
import { defaultFeaturesPort } from '../../domain/features/feature-on';
import { offersItemType } from './item-type-choices';
/** @param {import('./mount-editor-bindings.ports').MountEditorBindingsPorts} ports */
export function mountEditorBindings({ dom, picking, camera, rendering, interactions, inspector, planner, shell, cameraState, interactionState, renderState, selectionState, plannerState, shellState, geometry, resources, model, commands, sceneCommands, history, lifetime, elements, room, kitchenArray, make, sketch, openDrawings, features = defaultFeaturesPort(), catalog = defaultCatalogPort(), offer, studio = PLATFORM_STUDIO }) {
    const { $, document } = dom;
    bindTactileCanvas({ dom, picking, camera, rendering, interactions, inspector, planner, shell, cameraState, interactionState,
        renderState, selectionState, plannerState, shellState, geometry, resources, model, commands, sceneCommands, history, lifetime, elements, room, kitchenArray, make, sketch, openDrawings, offer });
    bindSceneReset({ dom, selectionState, interactionState, plannerState, shellState, inspector,
        interactions, planner, shell, camera, sceneCommands, lifetime });
    mountResizeFields({ dom, lifetime, model, history, refresh: () => inspector.update(true),
        fields: [{ input: $('#iw'), axis: 'width' }, { input: $('#ih'), axis: 'height' },
            { input: $('#dgap0'), axis: 'before' }, { input: $('#dgap1'), axis: 'after' }],
        preview: (input, value) => {
            const id = dom.controlId(input);
            if (id === 'ih' || id === 'iw') interactions.setManualItemSize(id === 'ih' ? 'top' : 'right', value, false);
            else commands.setDividerClearance(model.activeCabinet().state.divider, id === 'dgap0' ? 'before' : 'after', value);
        }
    });
    bindColorSchemeChange({ dom, rendering, lifetime });
    bindDividerClose({ dom, inspector });
    bindDividerGap({ dom, rendering, inspector, shell, geometry, model, commands, history });
    bindDividerHeight({ dom, inspector, model, commands, shell });
    bindDividerRemove({ dom, commands });
    observeViewportSize({ dom, camera, lifetime });
    const touch = createTouchCamera({ dom, camera, cameraState, lifetime, picking });
    // The Finish and Doors & handles panels: a finish goes on the selected piece, Select on the pieces picked, All on every piece.
    const picker = bindFinishSwatches({ dom, commands, sceneCommands, model, inspector, picking, lifetime, catalog });
    // Doors in Doors & handles: layouts for the whole piece, and doors drawn over its spaces (door-mode.ts).
    const doors = createDoorMode({ view: $('#view'), keys: dom.window, lifetime, selectionState, piece: () => model.scene.wardrobes.length ? model.activeCabinet().state : undefined,
        panel: () => $('#hnds')?.querySelector('.hp-doors'), closePanel: () => $('#left-close')?.click(),
        widths: () => geometry.widths(), closeFronts: () => renderState.frontMotion.closeCabinet(model.scene.activeWardrobe),
        frontPoint: e => picking.frontPoint(e), commands, undo: () => inspector.undo(), redraw: () => rendering.build(), frame: below => camera.frameFront({ below }) });
    bindCanvasPointerdown({ dom, camera, touch, interactions, inspector, picking, geometry, interactionState, renderState, selectionState, resources, model, lifetime, room: room?.surface,
        kitchenArray, make, picker, doors });
    bindCanvasPointermove({ dom, camera, touch, rendering, interactions, inspector, cameraState, interactionState, resources, lifetime, room: room?.surface, kitchenArray, make, doors });
    bindCanvasPointerup({ dom, touch, interactions, shell, interactionState, resources, lifetime, room: room?.surface, kitchenArray, make, picker, doors });
    bindCanvasPointercancel({ dom, touch, interactions, interactionState, resources, lifetime, room: room?.surface, kitchenArray, doors });
    // Escape during a pull puts the copies back.
    if (kitchenArray) lifetime.listen(dom.window, 'keydown', e => {
        if (e.key !== 'Escape' || !kitchenArray.active()) return;
        e.preventDefault(); e.stopImmediatePropagation(); kitchenArray.end(true);
    }, true);
    bindCanvasLostpointercapture({ dom, touch, interactions, interactionState, resources, lifetime, room: room?.surface, kitchenArray, doors });
    bindCanvasGestureBlur({ dom, touch, interactions, interactionState, resources, lifetime, room: room?.surface, kitchenArray, doors });
    bindCanvasWheel({ dom, camera, interactions, interactionState, resources, lifetime });
    bindCanvasPointerleave({ dom, renderState, resources, lifetime });
    bindItemMenus({ dom, inspector, picking, renderState, selectionState, resources, model, lifetime });
    const allowAutoDesign = features.on('auto-design');
    if (allowAutoDesign) wizardBindings.bindPlanCapacity({ dom, planner, lifetime });
    bindSecMinus({ dom, commands }); bindSecPlus({ dom, commands });
    bindSectionDiagram({ dom, inspector, model, lifetime });
    bindCabinetDimensions({ dom, rendering, inspector, selectionState, model, sceneCommands, history, lifetime });
    bindPillAddMenu({ dom, commands, elements });
    bindPillMenuDismiss({ dom, lifetime, elements });
    bindDoorChoice({ dom, commands });
    bindUndoButton({ dom, inspector }); bindRedoButton({ dom, inspector });
    bindEditShortcuts({ dom, inspector, selectionState, model, commands, lifetime });
    bindWardrobeSelect({ dom, inspector }); bindWardrobeAdd({ dom, inspector });
    bindCanvasGestureEscape({ dom, touch, interactions, interactionState, resources, lifetime, room: room?.surface, kitchenArray });
    bindResetAll({ dom, inspector, shell, plannerState, sceneCommands, model });
    bindEscapeKey({ dom, interactions, inspector, planner, shell, interactionState, selectionState, model, commands, sceneCommands, history, make, lifetime });
    bindPanelMinimize({ dom, inspector, selectionState, lifetime });
    bindPanelHeaderDrag({ dom, camera, inspector, cameraState, selectionState, lifetime });
    bindPropertiesPanelClose({ dom, inspector });
    bindAddPanel({ dom, inspector, model, commands, lifetime });
    bindItemResizeEscape({ dom, interactions, interactionState, lifetime });
    bindItemResizeBlur({ dom, interactions, lifetime });
    bindSwapMode({ dom, interactions }); bindMoveCancel({ dom, interactions });
    bindMovePreviewKeydown({ dom, interactions, interactionState, lifetime });
    bindMovePreviewKeyup({ dom, interactions, interactionState, lifetime });
    bindItemDimensions({ dom, camera, interactions, inspector, lifetime });
    bindItemPanelClose({ dom, inspector });
    bindItemPanel({ dom, interactions, inspector, selectionState, geometry, model, commands, lifetime });
    populateStoragePurposes({ dom, });
    bindItemPurpose({ dom, model, commands });
    bindEmptySceneDismiss({ dom, plannerState });
    if (allowAutoDesign) {
        bindLaunchWizard({ dom, planner }); bindEmptySceneLaunch({ dom, planner }); bindCloseWizard({ dom, planner });
        bindWizardInputs({ dom, planner, lifetime }); bindIdeaApply({ dom, planner, shell, plannerState, geometry, commands });
        bindWizardBackdropClose({ dom, planner, lifetime }); bindWizardFocusTrap({ dom, lifetime });
    } else { $('#launch-wizard')?.remove(); $('#empty-launch')?.remove(); $('#wizard')?.remove(); }
    addToolbarSeparator({ dom, });
    renderDoorChoices({ dom, });
    shellBindings.bindFurnitureButtons({ dom, inspector, shell, camera, lifetime });
    shellBindings.bindDropdownOpen({ dom, shell, lifetime });
    shellBindings.bindHelpMenu({ dom, shell, lifetime });
    shellBindings.bindSupportMenu({ dom, shell, lifetime, supportEmail: studio.supportEmail ?? null, studioName: studio.name });
    shellBindings.bindResetClosesDropdown({ dom, shell, lifetime });
    shellBindings.bindDropdownOutsideClose({ dom, shell, lifetime });
    shellBindings.bindDropdownEscape({ dom, shell, lifetime });
    shellBindings.bindPlanPanel({ dom, shell, lifetime });
    shellBindings.bindDocumentFocusin({ dom, camera, lifetime });
    let planner2D = null;
    const zoomCamera = {
        ...camera,
        cameraZoom: (f, p) => (selectionState.viewMode === 'studio' && selectionState.studioView === '2d' && planner2D)
            ? (f < 1 ? planner2D.zoomIn() : planner2D.zoomOut())
            : camera.cameraZoom(f, p),
    };
    shellBindings.bindZoomIn({ dom, camera: zoomCamera });
    shellBindings.bindZoomOut({ dom, camera: zoomCamera });
    shellBindings.bindPropertiesToggle({ dom, inspector, shell, lifetime, elements });
    shellBindings.observeInspectorPanels({ dom, shell, lifetime });
    shellBindings.bindResponsiveInspectors({ dom, inspector, model, lifetime, elements });
    shellBindings.bindRemoveWardrobe({ dom, camera, interactions, inspector, shell, interactionState, selectionState, model, sceneCommands });
    shellBindings.bindDividerDup({ dom, commands });
    shellBindings.bindCanvasHintDismiss({ dom, lifetime });
    renderState.itemEdgeHandles = ['left', 'right', 'top', 'bottom'].map(edge => {
        const vertical = edge === 'top' || edge === 'bottom';
        const handle = document.createElement('button');
        handle.type = 'button';
        handle.className = 'item-resize-handle';
        handle.dataset.edge = edge;
        handle.hidden = true;
        handle.setAttribute('aria-label', vertical ? 'Resize item height from the ' + edge : 'Resize item width from ' + edge);
        handle.title = vertical ? 'Drag to resize height' : 'Drag to resize width';
        handle.innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="' + (vertical ? 'M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4' : 'M4 12h16M8 8l-4 4 4 4m8-8 4 4-4 4') + '"/></svg>';
        $('#item-resize-handles').appendChild(handle);
        handle.onpointerdown = e => interactions.beginItemEdgeResize(e, edge, handle);
        handle.onpointermove = interactions.moveItemEdgeResize;
        handle.onpointerup = e => {
            if (interactionState.itemEdgeGesture?.pointer === e.pointerId) {
                interactions.finishItemEdgeResize();
            }
        };
        handle.onpointercancel = () => interactions.finishItemEdgeResize(true);
        handle.onlostpointercapture = () => {
            if (interactionState.itemEdgeGesture?.handle === handle) {
                interactions.finishItemEdgeResize(true);
            }
        };
        handle.onkeydown = e => {
            if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
                return;
            }
            e.preventDefault();
            const g = geometry.itemGeom(model.activeCabinet().state.sel, model.activeCabinet().state.item);
            if (!g) {
                return;
            }
            const it = model.activeCabinet().state.secs[model.activeCabinet().state.sel][model.activeCabinet().state.item], target = geometry.itemEdgeSize(g, edge, (e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? .5 : 1), geometry.resizeObstacles(model.activeCabinet().state.sel), model.activeCabinet().state.item, geometry.itemMinW(it), geometry.effectiveMin(it.k), geometry.effectiveMax(it.k));
            commands.run(() => {
                if (commands.applyItemEdgeSize({ edge, g, index: model.activeCabinet().state.item, section: model.activeCabinet().state.sel, layout: geometry.resizeObstacles(model.activeCabinet().state.sel), original: model.activeCabinet().state.secs[model.activeCabinet().state.sel] }, target)) {
                    shellState.G.tune = 1;
                }
            });
        };
        return handle;
    });
    $('#toolbar').append($('#undo2'), $('#redo2'));
    // Group the existing wardrobe controls without replacing their bindings.
    const body = $('#left-body');
    let group;
    const sectionByHeading = {
        Size: 'resize', Sections: 'sections', Finish: 'material', Doors: 'doors', 'Doors & handles': 'handles',
        Wymiary: 'resize', Sekcje: 'sections', Wykończenie: 'material', Drzwi: 'doors',
        Größe: 'resize', Abschnitte: 'sections', Oberfläche: 'material', Türen: 'doors',
        Dimensions: 'resize', Finition: 'material', Portes: 'doors',
        Dimensiones: 'resize', Secciones: 'sections', Acabado: 'material', Puertas: 'doors',
        Dimensões: 'resize', Seções: 'sections', Acabamento: 'material', Portas: 'doors',
        Boyut: 'resize', Bölümler: 'sections', Yüzey: 'material', Kapaklar: 'doors',
    };
    for (const child of [...body.children]) {
        if (child.tagName === 'H2' || !group || child.classList.contains('reset-row')) {
            group = document.createElement('section');
            const label = child.textContent.trim();
            const nextId = child.nextElementSibling?.id;
            const nextClass = child.nextElementSibling?.className;
            const inferred = child.getAttribute('data-wardrobe-section')
                || sectionByHeading[label]
                || (nextId === 'sliders' ? 'resize'
                    : nextId === 'fins' ? 'material'
                    : nextClass && String(nextClass).includes('door-grid') ? 'doors'
                    : nextId === 'section-row' ? 'sections' : null);
            group.dataset.wardrobeControls = child.classList.contains('reset-row') ? 'reset' : (inferred || 'resize');
            body.insertBefore(group, child);
        }
        group.append(child);
    }
    const leftHeader = document.createElement('div');
    leftHeader.className = 'ph left-ph';
    const leftTitle = document.createElement('b');
    leftTitle.id = 'left-title';
    leftTitle.textContent = 'Size';
    const leftBtns = document.createElement('span');
    leftBtns.className = 'pbtns';
    const leftClose = document.createElement('button');
    leftClose.id = 'left-close';
    leftClose.type = 'button';
    leftClose.setAttribute('aria-label', 'Close settings');
    leftClose.title = 'Close';
    leftClose.textContent = '×';
    leftClose.onclick = () => {
        animateMobileSheetClose($('#left'));
        elements.app.classList.add('props-hidden');
        elements.app.classList.remove('props-open');
        elements.propsButton.setAttribute('aria-expanded', 'false');
        elements.propsButton.setAttribute('aria-pressed', 'false');
    };
    leftBtns.append(leftClose);
    leftHeader.append(leftTitle, leftBtns);
    $('#left').prepend(leftHeader);
    const sectionTitles = { resize: 'Size', sections: 'Sections', material: 'Finish', doors: 'Doors', fronts: 'Finish',
        handles: 'Doors & handles', 'leaf-style': 'Style', 'leaf-handle': 'Handle', 'leaf-material': 'Material', 'drawer-material': 'Material' };
    const openControls = key => {
        if (elements.app.classList.contains('props-open') && $('#left').dataset.contextSection === key) {
            animateMobileSheetClose($('#left'));
            elements.app.classList.add('props-hidden');
            elements.app.classList.remove('props-open');
            return;
        }
        inspector.hidePop();
        // Size measures and reshapes the whole piece, outside any selected interior space.
        const whole = key === 'resize' && (selectionState.deep || model.activeCabinet().state.space);
        if (whole) { selectionState.deep = false; model.activeCabinet().state.space = null; }
        const module = furnitureModule(model.activeCabinet().state);
        const editShape = false;
        const shapeChanged = !!selectionState.shapeEditing !== editShape;
        selectionState.shapeEditing = editShape;
        if (whole || shapeChanged) rendering.build();
        takeMobilePanel(dom, $('#left'));
        delete $('#left').dataset.roomResize;
        $('#left').dataset.contextSection = key;
        $('#left').toggleAttribute('data-shaped', module.shaped);
        $('#left').toggleAttribute('data-whole-doors', module.wholeDoors);
        leftTitle.textContent = sectionTitles[key] || ($('#left').dataset.studioResize ? 'Wall Size' : 'Settings');
        elements.app.classList.add('props-open');
        elements.app.classList.remove('props-hidden', 'inspecting', 'adding');
        $('#left').scrollTop = 0;
        // Wardrobes retain the outline editor's framing; other furniture keeps the user's view, and so do the finishes.
        if (key === 'resize') {
            if (module.shaped) camera.frameMobileInspector(true); else camera.camRelease(true);
            inspector.update(true);
        } else if (key === 'fronts' || key === 'handles') camera.holdView(); else camera.frameMobileInspector(false);
    };
    const resize = createResizePresenter({
        getSelection: () => model.activeCabinet().state,
        prepare: target => {
            const panel = $({wardrobe:'#left',item:'#pop3',divider:'#pop4'}[target]);
            panel.dataset.sheetPosition = 'compact';
            panel.scrollTop = 0;
            selectionState.popMin = false;
        },
        openWardrobe: () => openControls('resize'),
        openItem: () => inspector.showPop(null, '#pop3', 'resize'),
        openDivider: () => inspector.showPop(null, '#pop4', 'resize'),
    });
    const allowStudio = features.panel('studio');
    if (!allowStudio) {
        optionalControl(dom, '#walls-btn')?.remove();
        $('#pop2').querySelector('.room-add')?.remove();
    }
    planner2D = allowStudio && room ? createStudio2DPlanner({
        dom, model, sceneCommands, history, selectionState,
        callbacks: {
            clearFurnitureFocus: () => inspector.clearFocus(),
            selectionChanged: () => { inspector.update(true); rendering.redrawStudio(); },
        },
        listen: lifetime.listen,
        observe: lifetime.observe,
    }) : null;
    const viewModes = createViewModes({
        dom, selectionState, camera, inspector, shell, planner, lifetime, allowStudio,
        onStudioFormatChange: format => {
            if (format === '2d') {
                planner2D?.show();
            } else {
                planner2D?.hide();
                rendering.redrawStudio();
                camera.frameScene();
            }
        },
    });
    const frontMotion = renderState.frontMotion;
    const toolbar = createContextualToolbar({document, root:$('#toolbar'), app:elements.app, undo:$('#undo2'), redo:$('#redo2'), lifetime, compactLayout:dom.matchMedia('(max-width:900px)'), autoDesign:allowAutoDesign ? $('#launch-wizard') : undefined, state:leafToolState({ selectionState, model, widths: () => geometry.widths(), frontMotion }),
        allowed: key => features.action(key, model.scene.wardrobes.length ? model.activeCabinet().state : undefined),
        getSelection: () => {
            viewModes.sync();
            if (make?.active) return 'make';
            if (allowStudio && selectionState.viewMode === 'studio' && selectionState.studioView === '2d') {
                planner2D?.render();
            }
            if (allowStudio && selectionState.viewMode === 'studio') return { fixture: 'room-fixture', furnishing: 'room-furnishing' }[selectionState.room?.kind] ?? selectionState.room?.kind ?? 'studio';
            if (!selectionState.focusOn || !model.scene.wardrobes.length) return 'none';
            const state = model.activeCabinet().state;
            return leafContext(selectionState, model) ?? (state.divider >= 0 ? 'divider' : state.item >= 0 ? 'item' : installationKind(state) ? 'installation' : isFixture(state) ? 'fixture' : furnitureKind(state));
        },
        getRoomPiece: () => allowStudio && selectionState.viewMode === 'studio' && !make?.active ? selectedPiece(model.scene.studio, selectionState.room) : undefined,
        replacements: () => Object.entries(MODS).filter(([key]) => key !== 'void' && offersItemType(model.activeCabinet().state, key, offer.offersFitting)).map(([key,value]) => ['t-' + key,value.n]),
        controls: key => {
            const divider = model.activeCabinet().state.divider >= 0;
            if (key === 'stores') {
                if (divider) return [];
                inspector.itemUI(true);
                return [$('#ipurpose')];
            }
            return leafControls(key, { selectionState, model, document });
        },
        execute: (key, trigger) => {
            if (room && key === 'wall-paint') {
                if (elements.app.classList.contains('props-open') && $('#left').dataset.contextSection === 'material') {
                    animateMobileSheetClose($('#left'));
                    elements.app.classList.add('props-hidden');
                    elements.app.classList.remove('props-open');
                    return;
                }
                room.resizePanel.openPaint();
                leftTitle.textContent = 'Paint & Finish';
                return;
            }
            if (room && ['fixture-type', 'fixture-finish', 'furnishing-type'].includes(key)) {
                leftTitle.textContent = key === 'fixture-finish' ? 'Finish' : 'Type';
                room.resizePanel.openFixture(key === 'fixture-finish' ? key : 'fixture-type'); return;
            }
            // Nothing selected in Studio: Add opens the room's parts, a tab each (walls, ceiling, fixtures).
            if (room && key === 'new' && selectionState.viewMode === 'studio' && !selectionState.room) {
                if ($('#pop2').classList.contains('show') && $('#pop2').dataset.addContext === 'studio') { inspector.hidePop(); return; }
                shellBindings.openSceneAdd({ dom, inspector, shell }, 'studio'); camera.frameScene(); return;
            }
            if (room && selectionState.viewMode === 'studio' && OPENING_KINDS.includes(key)) { room.actOnWall(key); return; }
            if (room && (key === 'wall-size' || key === 'ceiling-size')) {
                if (room.resizePanel.showing('surface-shape')) { animateMobileSheetClose($('#left')); elements.app.classList.add('props-hidden'); elements.app.classList.remove('props-open'); return; }
                leftTitle.textContent = 'Size'; room.openShape(); return;
            }
            if (room && ['opening-size', 'fixture-size'].includes(key)) { leftTitle.textContent = 'Size'; room.resizePanel.open(); return; }
            if (room && selectionState.room?.kind === 'wall' && key === 'wardrobe-here') { inspector.addCabinet(false, undefined, selectionState.room.id); return; }
            if (room && key === 'new' && selectionState.room?.kind === 'wall') {
                if ($('#pop2').classList.contains('show') && $('#pop2').dataset.addContext === 'wall') { inspector.hidePop(); return; }
                shellBindings.openSceneAdd({ dom, inspector, shell }, 'wall'); return;
            }
            if (room && selectionState.room) { room.editor.act(key); return; }
            if (key === 'make' || key === 'sketch' || key === 'drawings') { if (key === 'make') make?.open(); else if (key === 'sketch') sketch?.openRedraw(); else openDrawings?.(trigger); return; }
            if (make?.active) { make.act(key); return; }
            const state = model.activeCabinet().state;
            if (key === 'resize') {
                if (elements.app.classList.contains('props-open') && $('#left').dataset.contextSection === 'resize') {
                    animateMobileSheetClose($('#left')); elements.app.classList.add('props-hidden'); elements.app.classList.remove('props-open'); return;
                }
                leftTitle.textContent = 'Size'; resize.open(); return;
            }
            if (key.startsWith('t-')) { inspector.itemAction(key); return; }
            if (key === 'new') { const kind = furnitureKind(state); shellBindings.openSceneAdd({ dom, inspector, shell }, offer.offersKind(kind) ? kind : 'furniture'); return; }
            if (key === 'add-item') { inspector.showPop(null, '#pop2'); return; }
            if (key === 'duplicate') {
                if (state.divider >= 0) commands.duplicateDivider();
                else if (state.item >= 0) inspector.itemAction('dup');
                else inspector.addCabinet(true);
            } else if (key === 'remove') {
                if (state.divider >= 0) $('#divider-remove').click();
                else if (state.item >= 0) inspector.itemAction('del');
                else $('#remove-wardrobe').click();
            } else if (key === 'reset') $('#reset-all').click();
            else if (key === 'place-doors') doors.toggle();
            else if (!doorToolAction(key, { selectionState, model, commands, openControls, $, frontMotion, redraw: () => rendering.build() })) openControls(key);
        }
    });
    lifetime.cleanup(frontMotion.subscribe(toolbar.sync));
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
