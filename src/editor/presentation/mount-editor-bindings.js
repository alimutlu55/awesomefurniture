import { bindFinishFocus } from './finish-focus';
import { enterDoors, offerDoors } from '../../doors/presentation/decor-picker';
import { optionalControl } from '../../kit/presentation/editor-dom.js';
import { takeMobilePanel } from '../../kit/presentation/mobile-panel-owner.js';
import { bindTactileCanvas } from './tactile-canvas';
import { animateMobileSheetClose } from '../../kit/presentation/mobile-sheet-motion.js';
import { createContextualToolbar, refreshContextualToolbar } from './contextual-toolbar.js';
import { doorToolAction, flipShelfHold, leafContext, createFrontActions, openAction, openPiece } from './front-actions';
import { createViewModes } from './view-modes';
import { createDoorMode } from '../../doors/presentation/door-mode';
import { createDoorPanel } from '../../doors/presentation/door-panel';
import { createStudio2DPlanner } from './studio-2d-planner';
import { bindSceneReset } from './scene-reset';
import { createResizePresenter } from '../../furniture/presentation/resize-presenter.js';
import { mountSizeControls } from '../../kit/presentation/size-control';
import { bindFitToRoomFields } from '../../layout/presentation/fit-to-room-fields';
import { bindKneeSpaceCard } from './knee-space-card';
import { bindDividerClose, bindDividerGap, bindDividerHeight, bindDividerRemove } from './bindings/divider.js';
import { bindSecMinus, bindSecPlus } from './bindings/sections.js';
import { bindCabinetDimensions, bindFinishSwatches, bindDoorChoice, renderDoorChoices, bindWardrobeSelect, bindWardrobeAdd, bindResetAll } from './bindings/cabinet.js';
import { bindPillAddMenu, bindPillMenuDismiss, bindAddPanel } from './bindings/add-menu.js';
import { bindUndoButton, bindRedoButton, bindEditShortcuts } from './bindings/history.js';
import { bindItemResizeEscape, bindItemResizeBlur, bindItemDimensions, bindItemPanelClose, bindItemPanel, populateStoragePurposes, bindItemPurpose } from './bindings/item.js';
import { bindSwapMode, bindMoveCancel, bindMovePreviewKeydown, bindMovePreviewKeyup } from './bindings/move.js';
import { bindEmptySceneDismiss, bindLaunchWizard, bindEmptySceneLaunch, bindCloseWizard, bindWizardInputs, bindIdeaApply, bindWizardBackdropClose, bindWizardFocusTrap } from './bindings/wizard.js';
import { bindColorSchemeChange, addToolbarSeparator, bindPanelMinimize, bindPanelHeaderDrag, bindPropertiesPanelClose } from './bindings/panels.js';
import { createTouchCamera } from '../../view-3d/presentation/touch-camera';
import { observeViewportSize, bindCanvasPointerdown, bindCanvasPointermove, bindCanvasPointerup, bindCanvasPointercancel, bindCanvasLostpointercapture, bindCanvasGestureBlur, bindCanvasWheel, bindCanvasPointerleave, bindCanvasGestureEscape } from './bindings/canvas.js';
import { bindItemMenus } from './bindings/item-menus.js';
import { bindEscapeKey } from './bindings/keyboard.js';
import * as wizardBindings from './wizard-bindings.js';
import * as shellBindings from './shell-bindings.js';
import { MODS } from '../../furniture/domain/wardrobe/catalog.js';
import { renderKeyboardHelp } from './keyboard-help.js';
import { edgeStopMessage } from '../../furniture/application/commands/item-edge-resize';
import { furnitureKind, furnitureTraits } from '../../design/domain/furniture/furniture-traits';
import { turnCabinet } from '../../layout/application/commands/cabinet-turn';
import { roomPartContext } from '../../room/domain/room-part-tools';
import { createItemTypeChoices } from '../../furniture/presentation/item-type-choices';
import { createPieceContext } from './piece-context';
import { createSelectionTitle } from './selection-title';
import { createEditorTools } from './editor-tools';
import { createDoorsScope } from '../../doors/presentation/doors-scope';
import { createEqualDoorsOffer } from '../../furniture/presentation/equal-doors-offer';
import { createPieceCloseUp } from '../../kit/presentation/piece-close-up';
import { editsAndPreviews } from '../../editing/application/redraws';
import { createSettingsPanel } from '../../kit/presentation/settings-panel';
import { createNextSteps } from './next-steps';
import { roomToolAction } from './room-tool-actions.js';
import { createEditorLeftBar } from './left-bar-wiring';
import { createDrawingsPage } from './drawings-page';
import { createMakeToolsPage } from './make-tools-page';
import { WORKSHOP } from '../../layout/domain/pieces/left-bar-sections';
import { needsModel } from '../../layout/domain/pieces/contextual-actions.js';
import { createPieceMarks } from '../../kit/presentation/piece-marks';
import { furnitureOpen } from '../../editing/application/layer';
import { panelsOverRoom } from '../../kit/presentation/panel-over-room';
/** @param {import('./mount-editor-bindings.ports').MountEditorBindingsPorts} ports */
export function mountEditorBindings(ports) {
    const { dom, picking, camera, rendering, interactions, inspector, planner, shell, cameraState, interactionState, renderState, selectionState, plannerState, shellState, geometry, resources, model, commands, commandsOf, sceneCommands, history, changes, redraws, itemMenus, lifetime, elements, room, kitchenArray, make, sketch, workshop, checked, features, studioCtx, offer, studio , track } = ports;
    const { offersItemType } = createItemTypeChoices({ studioCtx });
    const { leafToolState, partCapabilitiesFor, leafControls } = createFrontActions({ studioCtx });
    const { partContext } = createPieceContext({ selectionState });
    const { $, document } = dom;
    bindTactileCanvas({ dom, picking, camera, rendering, interactions, inspector, planner, shell, cameraState, interactionState,
        renderState, selectionState, plannerState, shellState, geometry, resources, model, commands, sceneCommands, history, changes, itemMenus, lifetime, elements, room, kitchenArray, make, sketch, offer, studioCtx });
    bindSceneReset({ dom, selectionState, changes, interactionState, plannerState, shellState, inspector,
        interactions, planner, shell, camera, sceneCommands, lifetime });
    mountSizeControls({ dom, lifetime, history, changes,
        fields: [{ input: $('#iw'), axis: 'width' }, { input: $('#ih'), axis: 'height' },
            { input: $('#dgap0'), axis: 'before' }, { input: $('#dgap1'), axis: 'after' }],
        preview: (input, value) => {
            const id = dom.controlId(input);
            if (id === 'ih' || id === 'iw') interactions.setManualItemSize(id === 'ih' ? 'top' : 'right', value, false);
            else commands.setDividerClearance(model.activeCabinet().chosen.divider, id === 'dgap0' ? 'before' : 'after', value);
        }
    });
    bindColorSchemeChange({ dom, rendering, lifetime });
    bindDividerClose({ dom, inspector });
    bindDividerGap({ dom, inspector, shell, geometry, model, commands, history });
    bindDividerHeight({ dom, inspector, model, commands, shell });
    bindDividerRemove({ dom, commands });
    observeViewportSize({ dom, camera, lifetime });
    const touch = createTouchCamera({ dom, camera, cameraState, lifetime, picking });
    // The tools of More and what is done to several pieces (editor-tools.ts): while one is on, a tap on the furniture is its own.
    const tools = createEditorTools({ dom, model, history, studioCtx, lifetime, picking, followers: resources.followers, selectionState, changes, inspector, shell, commandsOf, changePieces: (ids, change) => sceneCommands.changePieces(ids, change),
        finishPicker: { start: load => finishPicker.start(load), active: () => finishPicker.active(), tap: e => finishPicker.tap(e) },
        openPanel: (section, title) => { openControls(section); leftTitle.textContent = title; }, openAdd: () => shellBindings.openSceneAdd({ dom, inspector, shell }, 'furniture'), share: () => $('#share-menu').click(),
        feel: () => { if (!dom.matchMedia('(prefers-reduced-motion: reduce)').matches) try { dom.navigator.vibrate?.(5); } catch { /* Optional hardware capability. */ } } });
    bindFitToRoomFields({ dom, model, sceneCommands, lifetime, shell, track });
    const panelCommands = tools.scoped(commands), picker = tools.picker, measure = tools.measuring;
    const finishPicker = bindFinishSwatches({ dom, commands: panelCommands, sceneCommands, model, scope: tools.scope, picking, followers: resources.followers, lifetime, studioCtx });
    bindFinishFocus({ dom, renderState, resources, model, lifetime });
    const piece = () => model.scene.wardrobes.length ? model.activeCabinet().state : undefined, widths = () => geometry.widths();
    // The Fronts panel. The inspector draws it for one piece; then each of these hears, in this order: the doors' row, what
    // several pieces share (it corrects both before it), equal doors, and the columns on the piece itself.
    const settings = createSettingsPanel({ app: elements.app, panel: $('#left'), lifetime }), fronts = { settings, edits: editsAndPreviews(changes, redraws), lifetime };
    createDoorPanel(studioCtx, { ...fronts, piece, widths, several: () => !!tools.scope(), panel: () => $('#hnds')?.querySelector('.hp-doors'), offerDoors: takes => offerDoors($('#fins'), takes), commands,
        column: () => selectionState.doorColumn, chooseColumn: key => { selectionState.change({ doorColumn: key }); } });
    const inFronts = { ...fronts, studioCtx, panel: () => /** @type {HTMLElement | null} */ ($('#hnds')?.querySelector('.hp') ?? null) };
    const designOf = id => model.scene.wardrobes.find(one => one.id === id)?.state;
    createDoorsScope({ ...inFronts, scope: tools.scope, design: designOf });
    createEqualDoorsOffer({ ...inFronts, designs: () => (tools.scope() ?? [model.scene.activeWardrobe]).flatMap(id => designOf(id) ?? []) });
    const doors = createDoorMode(studioCtx, { ...fronts, view: $('#view'), toolbar: $('#toolbar'), selectionState, piece, pieceId: () => model.scene.activeWardrobe, widths, boardMoved: () => refreshContextualToolbar($('#toolbar')),
        closeFronts: () => renderState.frontMotion.closeCabinet(model.scene.activeWardrobe), frontPoint: picking.frontPoint, frontScreen: picking.frontScreen, followers: resources.followers, leafAt: picking.leafAt,
        panelOpen: () => settings.shows('handles') && !tools.several(), panelBox: () => $('#left')?.getBoundingClientRect(),
        openPanel: () => openControls('handles'), closePanel: () => { if (elements.app.classList.contains('props-open')) $('#left-close').click(); },
        commands, report: message => shell.toast(message) });
    bindCanvasPointerdown({ studioCtx, dom, camera, touch, interactions, inspector, picking, geometry, interactionState, renderState, selectionState, resources, model, lifetime, room: room?.surface,
        kitchenArray, make, picker, doors, measure });
    bindCanvasPointermove({ dom, camera, touch, rendering, interactions, inspector, cameraState, interactionState, resources, lifetime, room: room?.surface, kitchenArray, make, doors, measure });
    bindCanvasPointerup({ dom, touch, interactions, shell, interactionState, resources, lifetime, room: room?.surface, kitchenArray, make, picker, doors, measure });
    bindCanvasPointercancel({ dom, touch, interactions, interactionState, resources, lifetime, room: room?.surface, kitchenArray, measure });
    // Escape during a pull puts the copies back.
    if (kitchenArray) lifetime.listen(dom.window, 'keydown', e => {
        if (e.key !== 'Escape' || !kitchenArray.active()) return;
        e.preventDefault(); e.stopImmediatePropagation(); kitchenArray.end(true);
    }, true);
    bindCanvasLostpointercapture({ dom, touch, interactions, interactionState, resources, lifetime, room: room?.surface, kitchenArray });
    bindCanvasGestureBlur({ dom, touch, interactions, interactionState, resources, lifetime, room: room?.surface, kitchenArray });
    bindCanvasWheel({ dom, camera, interactions, interactionState, resources, lifetime });
    bindCanvasPointerleave({ dom, renderState, resources, lifetime });
    bindItemMenus({ dom, inspector, itemMenus, picking, renderState, selectionState, resources, model, lifetime });
    const allowAutoDesign = features.on('auto-design');
    if (allowAutoDesign) wizardBindings.bindPlanCapacity({ dom, planner, lifetime });
    bindSecMinus({ dom, commands }); bindSecPlus({ dom, commands });
    bindCabinetDimensions({ dom, changes, selectionState, model, sceneCommands, history, lifetime, studioCtx });
    bindPillAddMenu({ dom, commands, elements });
    bindPillMenuDismiss({ dom, lifetime, elements });
    bindDoorChoice({ dom, commands: panelCommands, openFronts: () => openPiece({ studioCtx, model, frontMotion: renderState.frontMotion }) });
    bindUndoButton({ dom, inspector }); bindRedoButton({ dom, inspector });
    bindEditShortcuts({ dom, inspector, selectionState, model, commands, lifetime });
    bindWardrobeSelect({ dom, inspector }); bindWardrobeAdd({ dom, inspector });
    bindCanvasGestureEscape({ dom, touch, interactions, interactionState, resources, lifetime, room: room?.surface, kitchenArray });
    bindResetAll({ dom, inspector, selectionState, plannerState, sceneCommands });
    bindEscapeKey({ studioCtx, dom, interactions, inspector, planner, shell, interactionState, selectionState, model, commands, sceneCommands, history, make, doors, changes, lifetime });
    bindPanelMinimize({ dom, inspector, lifetime });
    bindPanelHeaderDrag({ dom, inspector, lifetime });
    bindPropertiesPanelClose({ dom, inspector });
    bindAddPanel({ dom, inspector, model, selectionState, commands, lifetime });
    bindKneeSpaceCard({ dom, model, commands, lifetime });
    bindItemResizeEscape({ dom, interactions, interactionState, lifetime });
    bindItemResizeBlur({ dom, interactions, lifetime });
    bindSwapMode({ dom, interactions }); bindMoveCancel({ dom, interactions });
    bindMovePreviewKeydown({ dom, interactions, interactionState, lifetime });
    bindMovePreviewKeyup({ dom, interactions, interactionState, lifetime });
    bindItemDimensions({ dom, camera, interactions, inspector, lifetime });
    bindItemPanelClose({ dom, inspector });
    bindItemPanel({ dom, interactions, selectionState, geometry, model, commands, lifetime });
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
    shellBindings.bindFurnitureButtons({ dom, inspector, shell, lifetime });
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
        cameraZoom: (f, p) => (selectionState.studioView === '2d' && planner2D)
            ? (f < 1 ? planner2D.zoomIn() : planner2D.zoomOut())
            : camera.cameraZoom(f, p),
    };
    shellBindings.bindZoomIn({ dom, camera: zoomCamera });
    shellBindings.bindZoomOut({ dom, camera: zoomCamera });
    shellBindings.bindPropertiesToggle({ dom, inspector, shell, lifetime, elements });
    shellBindings.observeInspectorPanels({ dom, shell, lifetime });
    shellBindings.bindResponsiveInspectors({ dom, inspector, model, lifetime, elements });
    shellBindings.bindRemoveWardrobe({ dom, interactions, inspector, changes, interactionState, selectionState, model, sceneCommands });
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
            const g = geometry.itemGeom(model.activeCabinet().chosen.bay, model.activeCabinet().chosen.item);
            if (!g) {
                return;
            }
            const it = model.activeCabinet().state.secs[model.activeCabinet().chosen.bay][model.activeCabinet().chosen.item], target = geometry.itemEdgeSize(g, edge, (e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? .5 : 1), geometry.resizeObstacles(model.activeCabinet().chosen.bay), model.activeCabinet().chosen.item, geometry.itemMinW(it), geometry.effectiveMin(it.k), geometry.effectiveMax(it.k));
            commands.run(() => {
                if (commands.applyItemEdgeSize({ edge, g, index: model.activeCabinet().chosen.item, section: model.activeCabinet().chosen.bay, layout: geometry.resizeObstacles(model.activeCabinet().chosen.bay), original: model.activeCabinet().state.secs[model.activeCabinet().chosen.bay] }, target)) {
                    shellState.G.tune = 1;
                }
                if (target.stop) shell.toast(edgeStopMessage(target.stop, model.activeCabinet().state.secs[model.activeCabinet().chosen.bay], model.activeCabinet().chosen.item));
            });
        };
        return handle;
    });
    $('#toolbar').append($('#undo2'), $('#redo2'));
    // Group the existing wardrobe controls without replacing their bindings.
    const body = $('#left-body');
    let group;
    const sectionByHeading = {
        Size: 'resize', Sections: 'sections', Finish: 'material', Doors: 'doors', Fronts: 'handles',
        Wymiary: 'resize', Sekcje: 'sections', Wykończenie: 'material', Drzwi: 'doors',
        Maße: 'resize', Abschnitte: 'sections', Oberfläche: 'material', Türen: 'doors',
        Dimensions: 'resize', Finition: 'material', Portes: 'doors',
        Medidas: 'resize', Secciones: 'sections', Acabado: 'material', Puertas: 'doors',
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
    leftTitle.dataset.i18nSense = 'door or drawer';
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
    const closeUp = createPieceCloseUp({ settings, canvas: $('#view').querySelector('canvas') ?? $('#view'), camera, cameraState, changes, lifetime, piece: () => model.activeCabinet(),
        frontScreen: picking.frontScreen, near: () => furnitureOpen(selectionState) && model.scene.wardrobes.length > 1 && !!selectionState.focusOn && !tools.several() });
    const sectionTitles = { resize: 'Size', sections: 'Sections', material: 'Finish', doors: 'Doors', fronts: 'Finish',
        handles: 'Fronts', 'legs-top': 'Legs & top', 'leaf-front': 'Front', 'drawer-front': 'Front', 'leaf-material': 'Finish', 'drawer-material': 'Finish' };
    const openControls = key => {
        if (elements.app.classList.contains('props-open') && $('#left').dataset.contextSection === key) {
            animateMobileSheetClose($('#left'));
            elements.app.classList.add('props-hidden');
            elements.app.classList.remove('props-open');
            return;
        }
        inspector.hidePop();
        // Size measures and reshapes the whole piece, outside any selected interior space. A chosen door stays chosen.
        const whole = key === 'resize' && !leafContext(selectionState) && (selectionState.deep || model.activeCabinet().chosen.space);
        const traits = furnitureTraits(model.activeCabinet().state);
        if (whole || selectionState.shapeEditing) selectionState.change({ shapeEditing: false, ...(whole ? { deep: false, inside: { space: null } } : {}) });
        takeMobilePanel(dom, $('#left'));
        delete $('#left').dataset.roomResize;
        $('#left').dataset.contextSection = key;
        $('#left').toggleAttribute('data-shaped', traits.shaped);
        leftTitle.textContent = sectionTitles[key] || ($('#left').dataset.studioResize ? 'Wall Size' : 'Settings');
        elements.app.classList.add('props-open');
        elements.app.classList.remove('props-hidden', 'inspecting', 'adding');
        $('#left').scrollTop = 0;
        // A panel never moves the view: it stays as the user left it. Fronts moves in on one piece among several (piece-close-up.ts).
        camera.camRelease();
        if (key === 'handles') { enterDoors($('#fins')); closeUp.enter(); }
        if (key === 'resize' || key === 'legs-top') changes.tell();
    };
    const resize = createResizePresenter({
        getSelection: () => model.activeCabinet().chosen,
        prepare: target => {
            const panel = $({wardrobe:'#left',item:'#pop3',divider:'#pop4'}[target]);
            panel.dataset.sheetPosition = 'compact';
            panel.scrollTop = 0;
            inspector.unfoldPanels();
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
    // The pieces that must be put right are marked while the furniture is worked on, in both views; a phone counts them in its menu.
    const faulty = () => furnitureOpen(selectionState) && !make?.active && !panelsOverRoom(elements.app) ? checked.faulty() : [];
    const faults = createPieceMarks($('#view'), picking.pieceScreen, resources.followers, 'problem'), markFaults = () => { faults.show(faulty()); };
    lifetime.cleanup(faults.dispose);
    lifetime.cleanup(checked.listen(markFaults));
    planner2D = allowStudio && room ? createStudio2DPlanner({ studioCtx,
        dom, model, sceneCommands, history, selectionState, changes,
        callbacks: {
            clearFurnitureFocus: () => inspector.clearFocus(),
            faulty,
        },
        listen: lifetime.listen,
        observe: lifetime.observe,
    }) : null;
    /** Ends a tool whose bar stands in the toolbar's place, where a tap in the room is its own. */
    const endTools = () => { measure.stop(); finishPicker.stop(); doors.stop(); };
    const frontMotion = renderState.frontMotion;
    const title = createSelectionTitle({ studioCtx, model, selectionState, inspector, geometry, tools, doors });
    const allowed = key => features.action(key, model.scene.wardrobes.length ? model.activeCabinet().state : undefined);
    const capabilities = selection => partCapabilitiesFor(selection, { selectionState, model });
    /** What is chosen, by its name among the tools (contextual-actions.js). */
    const selectionNow = () => {
        if (make?.active) return 'make';
        if (allowStudio && selectionState.viewMode === 'studio') return roomPartContext(model.scene.studio, selectionState.room);
        if (!selectionState.focusOn || !model.scene.wardrobes.length) return title.unselected();
        return leafContext(selectionState) ?? (doors.placing() ? 'placing' : partContext(model.activeCabinet()));
    };
    const viewModes = createViewModes({
        dom, selectionState, changes, inspector, shell, planner, lifetime, allowStudio, endTools,
        // A phone has the names in the toolbar.
        path: () => panelsOverRoom(elements.app) ? [] : title.path(selectionNow()), backTo: title.backTo,
        onStudioFormatChange: format => {
            // Pieces are picked on the model: the plan has one piece chosen.
            if (format === '2d') { tools.leave(); planner2D?.show(); } else { planner2D?.hide(); closeUp.follow(); }
        },
    });
    const drawingsPage = createDrawingsPage({ document, frame: $('#left-panel'), workshop, furnished: () => model.scene.wardrobes.length > 0 });
    lifetime.cleanup(changes.listen(drawingsPage.sync));
    const makeTools = createMakeToolsPage({ document, frame: $('#left-panel'), allowed });
    /** Runs a tool of what is chosen, from the toolbar or the left bar. @param {string} key @param {HTMLElement} [trigger] */
    const runTool = (key, trigger) => {
        if (needsModel(key)) viewModes.setStudioFormat('3d');
        // The room as a whole, whatever is chosen in it: Measure, Add, Share and every front in it.
        if (tools.act(key)) return;
        if (key === WORKSHOP) { drawingsPage.open(); return; }
        // Make beside the room has its tools in a panel; on a phone they are in the toolbar.
        if (key === 'make') { if (!make?.active) workshop.make?.open(trigger); if (!panelsOverRoom(elements.app)) makeTools.open(); return; }
        if (workshop[key]) { workshop[key].open(trigger); return; }
        if (key === 'open-all') { openAction(key, { model, frontMotion, studioCtx }); return; }
        if (roomToolAction(key, { dom, $, elements, room, selectionState, inspector, shell, leftTitle })) return;
        if (!selectionState.focusOn && model.scene.wardrobes.length && !make?.active) selectionState.toFurniture();
        if (key === 'sketch') { sketch?.openRedraw(); return; }
        if (make?.active) { make.act(key); return; }
        const { state, chosen } = model.activeCabinet();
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
            if (chosen.divider >= 0) commands.duplicateDivider();
            else if (chosen.item >= 0) inspector.itemAction('dup');
            else inspector.addCabinet(true);
        } else if (key === 'remove') {
            if (chosen.divider >= 0) $('#divider-remove').click();
            else if (chosen.item >= 0) inspector.itemAction('del');
            else $('#remove-wardrobe').click();
        } else if (key === 'turn-piece') turnCabinet(model.activeCabinet(), sceneCommands, history);
        else if (key === 'shelf-held') flipShelfHold({ selectionState, model, commands });
        else if (key === 'reset') $('#reset-all').click();
        else if (doors.act(key)) { /* done */ }
        else if (!doorToolAction(key, { selectionState, changes, model, commands, openControls, $, frontMotion, studioCtx })) openControls(key);
    };
    const suggest = createNextSteps({ model, studioCtx });
    const leftBar = createEditorLeftBar({ studioCtx, dom, model, selectionState, history, changes, lifetime, inspector, make, runTool, endTools,
        several: tools.several, size: () => title.size(selectionNow()), paint: () => room?.paints.shown(leftBar.refresh), toFix: checked.toFix, parts: checked.parts,
        suggest, suggested: step => track?.('next_step_suggested', { step, outcome: 'taken' }),
        selection: selectionNow, wholePiece: () => furnitureKind(model.activeCabinet().state), capabilities, allowed });
    lifetime.cleanup(checked.listen(() => { leftBar.refresh(); if (selectionState.studioView === '2d') planner2D?.render(); }));
    const toolbar = createContextualToolbar({describe: title.describe, up: title.up, tools: () => doors.placing() ? [] : tools.tools(), suggest, suggested: (step, outcome) => track?.('next_step_suggested', { step, outcome }),
        used: (key, from) => track?.('tool_used', { tool: key, part: $('#toolbar').dataset.context ?? '', from }), document, root:$('#toolbar'), app:elements.app, undo:$('#undo2'), redo:$('#redo2'), lifetime, compactLayout:dom.matchMedia('(max-width:900px)'), autoDesign:allowAutoDesign ? $('#launch-wizard') : undefined, state:leafToolState({ selectionState, model, frontMotion }),
        allowed,
        getSelection: () => {
            viewModes.sync();
            markFaults();
            if (!make?.active && selectionState.studioView === '2d') planner2D?.render();
            return selectionNow();
        },
        getCapabilities: capabilities,
        replacements: () => Object.entries(MODS).filter(([key]) => key !== 'void' && offersItemType(model.activeCabinet(), key, offer.offersFitting)).map(([key,value]) => ['t-' + key,value.n]),
        controls: key => {
            const divider = model.activeCabinet().chosen.divider >= 0;
            if (key === 'stores') {
                if (divider) return [];
                inspector.itemUI(true);
                return [$('#ipurpose')];
            }
            return leafControls(key, { selectionState, model, document });
        },
        execute: runTool
    });
    lifetime.cleanup(frontMotion.subscribe(toolbar.sync));
    renderKeyboardHelp({ $, document });
}
