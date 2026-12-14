import { Vector3 } from 'three';
import { reconcileInstallation } from '../../application/projects/installation-reconciliation';
import { bindKitchenConstruction } from './kitchen-construction-fields';
import { createClothingWarmup } from '../viewport/clothing-warmup';
import { createStudioPanel } from './studio-panel';
import { createRoomWiring } from './room-wiring';
import { createKitchenPanel } from './kitchen-panel';
import { createFurnitureFraming } from './furniture-framing';
import { viewedPlacement } from './viewed-placement';
import { createKitchenArrayGesture } from './kitchen-array-gesture';
import { bindLengthUnits } from './length-units-menu';
import { bindMaxReachMenu } from './max-reach-menu';
import { bindDrawingsViewer } from '../drawings/drawings-viewer';
import { createTactileFeedback } from './tactile-feedback';
import { studioObstacles } from '../../domain/studio/studio-obstacles';
import type { EditorScene } from '../../application/projects/editor-scene';
import type { ProjectDocument } from '../../domain/project/project';
import type { createEditorDom } from './editor-dom';
import { createModulePort } from './module-port';
import { createScenePicking } from './scene-picking.js';
import { createThreeViewport } from '../viewport/three-viewport';
import { applyViewportSession } from '../viewport/project-view';
import { projectToScene } from '../../application/projects/editor-mapper';
import { createViewportResources } from '../viewport/viewport-resources.js';
import { capturePreview } from '../viewport/capture-preview';
import { captureDesignReferences } from '../viewport/capture-design-references';
import { imageDesignSpecification } from '../../application/projects/image-design-specification';
import { bindDesignImageViewer } from '../ai/design-image-viewer';
import { bindCreditWallet } from '../credits/credit-wallet';
import type { CreditsPlatform } from '../credits/credits.ports';
import { bindAccount } from '../account/account-sheet';
import type { AccountPlatform } from '../account/account.ports';
import { DesignImageUserError } from '../ai/design-image-errors';
import { createEditorLifetime } from '../viewport/editor-lifetime.js';
import { createEditorModel, untouchedStart } from '../../application/projects/editor-model.js';
import { createReportingHistory } from './reporting-history';
import { createDesignCommands } from '../../application/commands/design-commands.js';
import { createEngineService } from '../../application/engine/engine-service';
import { assemblyGate } from '../../domain/engine/assembly-gate';
import { applyFix } from '../../application/engine/engine-fixes';
import { bindInsightPanel, currencyForLanguage } from '../insight/insight-panel';
import { createSceneCommands } from '../../application/commands/scene-commands.js';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import { createCabinetGeometry } from '../../domain/geometry/cabinet-geometry.js';
import { createPlannerService } from '../../application/projects/planner-service.js';
import { getEditorElements } from './editor-dom.js';
import { mountEditorBindings } from './mount-editor-bindings.js';
import { bindShareMenu } from './bindings/share.js';
import { createCameraController } from '../viewport/camera-controller.js';
import { createCabinetRenderer } from '../viewport/cabinet-renderer.js';
import { createEditorGestures } from './editor-gestures.js';
import { createInspectorPresenter } from './inspector-presenter.js';
import { createPlannerPresenter } from './planner-presenter.js';
import { createEditorShell } from './editor-shell.js';
import { createCameraState } from '../viewport/camera-state.js';
import { createInteractionState } from './interaction-state.js';
import { createRenderState } from '../viewport/render-state.js';
import { createSelectionState } from './selection-state.js';
import { createPlannerState } from './planner-state.js';
import { createShellState } from './shell-state.js';
import { createShapeInspector } from './shape-inspector';
import { createWardrobeSizeEditor } from './wardrobe-size-editor';
import { bindWardrobePanelThickness } from './wardrobe-shelf-thickness';
import { mountExperience } from '../experience/experience';
import { createMakeView } from '../make/make-view';
import { createSketchWiring } from '../sketch/sketch-wiring';
import { createMakeCommands } from '../../application/commands/make-commands';
import { refreshContextualToolbar } from './contextual-toolbar.js';
import type { TrackEvent } from '../../application/analytics/analytics-port';
import { sceneSummary } from '../../application/analytics/scene-summary';
import { createMakeUsage } from '../../application/analytics/make-usage';
import { createPieceQuotes } from '../../application/engine/piece-quotes';
import { withDesignAnalytics } from './piece-analytics';
import { furnitureKind } from '../../domain/furniture/furniture';
import { mountReturnCard } from '../retention/return-card';
import { watchKeepWorkOffer } from '../retention/keep-work-offer';
import type { KeepWorkOffer, ReturnVisit } from '../retention/return-card.ports';
import { emptyPieceIndex, type NextStep } from '../../domain/project/next-step';
import { furnitureOffer } from '../../domain/furniture/furniture-offer';
import type { StudioSettings } from '../../domain/catalog/business-profile';
import type { SpecOffer } from '../../application/spec/build-from-spec';
import { storagePieceSize } from '../../domain/catalog/stamp';
import type { FeaturesPort } from '../../domain/features/feature-on';
/** Composition root: construct services, connect explicit ports, then mount the UI. */
export function startEditor(initialScene: EditorScene | undefined, dom: ReturnType<typeof createEditorDom>, shareLink: ((scene: EditorScene) => Promise<string>) | undefined,
    creditsPlatform: CreditsPlatform | undefined, accountPlatform: AccountPlatform | undefined, cameraPerspective: 'front' | 'scene' | undefined, track: TrackEvent = () => {},
    onDesignEdit: ((pieceCount: number) => void) | undefined, returnVisit: ReturnVisit | undefined, keepWork: KeepWorkOffer | undefined, features: FeaturesPort,
    studio: StudioSettings, specOffered: SpecOffer) {
    // The editor's catalog is its spec offer's port (B79): the lists and the welcome read one catalog.
    const catalog = specOffered.port;
    const studioOn = features.on('studio'), makeOn = features.on('make'), drawingsOn = features.on('drawings'),
        designCheckOn = features.on('design-check'), autoDesignOn = features.on('auto-design'), sketchOn = features.on('sketch'), { $ } = dom;
    const lifetime = createEditorLifetime(); lifetime.cleanup(() => dom.dispose());
    // The business's starting room (B81), which a fresh session, Reset and an empty design start in; `untouched`: that start.
    const startingRoom = studio.startingRoom, untouched = untouchedStart(catalog, startingRoom);
    const offer = furnitureOffer(catalog), model = createEditorModel(catalog, initialScene, undefined, offer.firstKind, startingRoom), settings = { budget: 900 }, elements = getEditorElements(dom);
    const cameraState = createCameraState({ reducedMotion: dom.matchMedia('(prefers-reduced-motion: reduce)') }), interactionState = createInteractionState(), renderState = createRenderState(), selectionState = createSelectionState();
    elements.app.classList.add('props-hidden');
    const plannerState = createPlannerState(), shellState = createShellState();
    try {
        const resources = createViewportResources($('#c'));
        lifetime.cleanup(() => resources.dispose());
        const { sceneHistory, history, reportedEdit } = createReportingHistory(model, onDesignEdit);
        // Auto design keeps to the fittings the business offers (B23); the platform's configuration is unchanged.
        const fittings = { fittings: offer.fittingLimit };
        // The size a new storage piece starts at under this business (B53), for the Add sheet's cards and Sketch.
        const startOf = (preset: string) => storagePieceSize(preset, catalog.stamp);
        const geometry = createWardrobeGeometry(() => model.activeCabinet().state, () => settings.budget, fittings);
        const cabinetGeometry = createCabinetGeometry(() => model.scene.wardrobes, () => studioObstacles(model.scene.studio));
        const plannerService = createPlannerService();
        // Each explicit controller port is connected exactly once before events can run.
        const picking = createScenePicking({ dom, interactionState, renderState, resources, model });
        /** @type {import('./module-port').ModulePort<ReturnType<typeof createCameraController>>} */
        const cameraPort = createModulePort<ReturnType<typeof createCameraController>>();
        const camera = cameraPort.api;
        /** @type {import('./module-port').ModulePort<ReturnType<typeof createCabinetRenderer>>} */
        const renderingPort = createModulePort<ReturnType<typeof createCabinetRenderer>>();
        const rendering = renderingPort.api;
        /** @type {import('./module-port').ModulePort<ReturnType<typeof createEditorGestures>>} */
        const interactionsPort = createModulePort<ReturnType<typeof createEditorGestures>>();
        const interactions = interactionsPort.api;
        /** @type {import('./module-port').ModulePort<ReturnType<typeof createInspectorPresenter>>} */
        const inspectorPort = createModulePort<ReturnType<typeof createInspectorPresenter>>();
        const inspector = inspectorPort.api;
        /** @type {import('./module-port').ModulePort<ReturnType<typeof createPlannerPresenter>>} */
        const plannerPort = createModulePort<ReturnType<typeof createPlannerPresenter>>();
        const planner = plannerPort.api;
        /** @type {import('./module-port').ModulePort<ReturnType<typeof createEditorShell>>} */
        const shellPort = createModulePort<ReturnType<typeof createEditorShell>>();
        const shell = shellPort.api;
        const historyActions = { checkpoint() {
                if (interactionState.wardrobeGesture) interactions.finishWardrobeDrag();
                if (interactionState.rotationGesture) interactions.finishRotation();
                history.checkpoint(model.snapshot());
                inspector.histUI();
            } };
        const sceneCommands = withDesignAnalytics(createSceneCommands(() => model.scene, { checkpoint: historyActions.checkpoint, discardCheckpoint: history.discardCheckpoint,
            report: message => shell.toast(message), track, catalog, startingRoom }), track);
        const commands = createDesignCommands(() => model.activeCabinet().state, {
            getBudget: () => settings.budget, report: (message, action) => shell.toast(message, action), changed: keep => inspector.update(keep),
            checkpoint: historyActions.checkpoint, discardCheckpoint: history.discardCheckpoint,
            closeInspector: () => inspector.hidePop(), milestone: key => shellState.G[key] = 1,
            selectionChanged: value => {
                if (value.deep !== undefined) selectionState.deep = value.deep;
                if (value.pillOn !== undefined) selectionState.pillOn = value.pillOn;
            }, requestUndo: () => inspector.undo(),
            resizeCabinet: (axis, value) => { const done = sceneCommands.setCabinetSize(axis, value, true); if (done) { rendering.build(); inspector.update(true); } return !!done; }
        }, { ...fittings, items: catalog, limits: catalog.limits });
        const viewport = createThreeViewport({
            renderModel: (project, session) => {
                const next = projectToScene(project, startingRoom) ?? createEditorModel(catalog, undefined, undefined, offer.firstKind, startingRoom).scene;
                const flags = applyViewportSession(project, next, session);
                model.restore(JSON.stringify(next));
                renderState.frontMotion.reset();
                history.clear();
                checkInstallation();
                Object.assign(selectionState, flags);
                selectionState.viewMode = 'furniture';
                selectionState.room = null;
                selectionState.pendingStudioAction = null;
                inspector.hidePop();
                inspector.update(true);
                if (flags.focusOn) camera.frameWardrobe(); else camera.frameScene();
                if (session.openPanel === 'planner') {
                    planner.openWizard();
                }
                else if (session.openPanel === 'properties') {
                    inspector.showPop(null, model.activeCabinet().state.divider >= 0 ? '#pop4' : model.activeCabinet().state.item >= 0 ? '#pop3' : '#pop2');
                }
            },
            resizeSurface: (width, height) => {
                resources.R.setSize(width, height);
                camera.applyView({ width, height });
                // Resizing clears the WebGL drawing buffer. Repaint before the browser
                // composites the animated sheet resize, rather than leaving a blank frame.
                resources.R.render(resources.scene, resources.cam);
            },
            disposeResources: () => lifetime.dispose()
        });
        // The room: selecting and editing walls and openings, and choosing a built-in studio (framed whole).
        const room = studioOn ? createRoomWiring({ dom, model, sceneCommands, history, picking, selectionState, listen: lifetime.listen, late: {
            rendering: () => rendering, inspector: () => inspector, report: message => shell.toast(message), camera: () => camera,
            viewed: () => viewedPlacement(model.scene.studio, resources.cam) } }) : undefined;
        const studioPanel = room ? createStudioPanel({ dom, model, sceneCommands, getSelection: room.editor.selection, callbacks: {
            chooseCeiling: shape => { inspector.hidePop(); room.actOnWall('ceiling:' + shape); },
            chooseFixture: kind => { inspector.hidePop(); room.addFixture(kind); },
            chooseFurnishing: kind => { inspector.hidePop(); room.addFurnishing(kind); },
            placed: () => { selectionState.viewMode = 'studio'; selectionState.room = null; inspector.clearFocus(); room.frameRoom(); },
            // A part just added is selected; a ceiling also turns the view to eye level to shape it.
            added: selection => { inspector.hidePop(); inspector.clearFocus(); room.editor.select(selection); }, refresh: () => inspector.update(true) } }) : undefined;
        const framing = createFurnitureFraming({ model, camera });
        // Kitchen cabinets: a new unit is selected and framed with its run, ready for Add item and the pull-out gesture.
        const kitchenPanel = createKitchenPanel({ dom, add: (preset, empty) => {
            // From a selected cabinet's Add it joins that cabinet; from Add furniture it goes on the wall in view.
            const beside = dom.$('#pop2').dataset.addContext === 'kitchen';
            const unit = sceneCommands.addKitchenUnit(preset, { ...viewedPlacement(model.scene.studio, resources.cam), beside, ...(empty ? { empty } : {}) });
            if (!unit) return false;
            Object.assign(selectionState, { room: null, pillOn: true, deep: true, shapeEditing: false });
            inspector.hidePop();
            inspector.update();
            framing.frame();
            shell.toast(unit.name + ' added');
            return true;
        }, offer });
        // Pull-to-array: copies of a kitchen unit pulled out from its side or after a long press.
        const arrayFeedback = createTactileFeedback(dom);
        const kitchenArray = createKitchenArrayGesture({ dom, model, sceneCommands, history: { checkpoint: snapshot => history.checkpoint(snapshot) }, lifetime, picking, renderState,
            callbacks: { rebuild: () => rendering.build(), finished: () => { inspector.update(true); inspector.histUI(); },
                added: count => { framing.frame(); track('kitchen_array_committed', { copies_added: count }); }, toast: message => shell.toast(message), tick: count => arrayFeedback.tick(count) } });
        lifetime.cleanup(() => kitchenArray.dispose());
        const shapeInspector = createShapeInspector({ dom, model, sceneCommands, picking, selectionState, offer, callbacks: {
            refresh: () => inspector.update(true), rebuild: () => rendering.build(), histUI: () => inspector.histUI(),
            frame: () => camera.frameMobileInspector(true), report: message => shell.toast(message) } });
        const sizeDrawing = createWardrobeSizeEditor({ dom, model, sceneCommands, history, offer: specOffered, allowed: piece => features.on('auto-design',piece),
            listen: (target, type, handler, options) => lifetime.listen(target, type, handler, options), callbacks: {
                redraw: () => rendering.build(), rebuild: () => rendering.build(), refresh: () => inspector.update(true),
                report: message => shell.toast(message), history: step => dom.$(step === 'undo' ? '#undo2' : '#redo2').click(),
                viewChanged: () => { const c = model.activeCabinet(); camera.frameBox({ x: c.x, z: c.z, w: c.state.w, d: c.state.d, h: c.state.h },
                    c.angle * Math.PI / 180 + (sizeDrawing.view() === 'side' ? Math.PI / 2 : 0), .16, 1.12); },
            } });
        cameraPort.connect(createCameraController({ dom, inspector, picking, cameraState, interactionState, renderState, geometry, cabinetGeometry, resources, model, viewport }));
        renderingPort.connect(createCabinetRenderer({ dom, camera, interactions, inspector, shell, picking, cameraState, interactionState, renderState, selectionState, shellState, resources, model, commands, settings, lifetime, shapeInspector, ...(room ? { studioEditor: room.editor } : {}), kitchenArray }));
        interactionsPort.connect(createEditorGestures({ dom, camera, rendering, inspector, shell, picking, cameraState, interactionState, renderState, selectionState, shellState, geometry, cabinetGeometry, resources, model, commands, sceneCommands, history, ...(room ? { room: room.room } : {}) }));
        const makeCommands = createMakeCommands(() => model.scene, { checkpoint: historyActions.checkpoint, limits: catalog.limits, report: message => shell.toast(message),
            materials: catalog.offered('materials').map(entry => entry.item) });
        // The field asks the business's limit before the command (B76), so a refused thickness is said once, by the field.
        const shelfStock = bindWardrobePanelThickness({ dom, model, lifetime, limits: catalog.limits,
            apply: (id, target, mm) => makeCommands.setPanelThickness(id, target, mm),
            changed: () => inspector.update(true), report: message => shell.toast(message) });
        inspectorPort.connect(createInspectorPresenter({ dom, elements, camera, rendering, interactions, planner, shell, cameraState, interactionState,
            renderState, selectionState, shellState, geometry, resources, model, commands, sceneCommands, history,
            shapeInspector: { render() { shapeInspector.render(); sizeDrawing.render(); shelfStock.render(); } },
            // A room part's fields and, for a wall or ceiling, its Size drawing: both follow undo and redo.
            ...(studioPanel ? { studioPanel } : {}), kitchenPanel,
            ...(room ? { roomFields: { render() { room.fields.render(); if (room.shape.active() && !room.shape.dragging()) room.shape.render(); } } } : {}),
            offer, startOf, catalog, allowAutoDesign: piece => features.on('auto-design', piece), allowSketch: sketchOn, allowStudio: studioOn }));
        plannerPort.connect(createPlannerPresenter({ dom, inspector, shell, plannerState, geometry, model, commands, plannerService, lifetime, track, allowAutoDesign: piece => features.on('auto-design', piece) }));
        shellPort.connect(createEditorShell({ dom, shellState, geometry, model, lifetime, elements }));
        // Make: the selected piece taken down to its parts, in the editor's own view, toolbar and panel. Its full drawing set
        // is the paid one (bound below).
        const closePanels = () => { shell.closeDD(); inspector.hidePop(); elements.app.classList.remove('props-open'); elements.app.classList.add('props-hidden'); };
        const pieceQuotes = createPieceQuotes(), priceEstimatesOn = features.on('price-estimates');
        const make = makeOn ? createMakeView({ dom, lifetime, resources, camera, scene: () => model.scene,
            ...(drawingsOn ? { openDrawings: () => drawings?.open() } : {}), toast: message => shell.toast(message),
            setConstruction: (id, change) => { const changed = makeCommands.setConstruction(id, change); if (changed) rendering.build(); return changed; },
            note: createMakeUsage({ track, product: () => furnitureKind(model.activeCabinet().state) }).note,
            ...(priceEstimatesOn ? { estimate: (id: number) => pieceQuotes(model.scene, id, currency), openPrice: () => { make?.act('make-done'); insight?.open('price'); } } : {}),
            pay: async () => !credits || await credits.charge('technical-drawings'),
            // The gate into assembly: the engine's own check of the design as it is now, for the piece Make has open.
            gate: id => { engine.refresh(model.scene); const checked = engine.current(); return checked ? assemblyGate(checked.evaluation, id) : { open: true, blockers: [], notes: [] }; },
            openCheck: () => { make?.act('make-done'); insight?.open(); }, refreshToolbar: () => refreshContextualToolbar(dom.$('#toolbar')), closePanels,
            assembly: features.on('assembly'), drawings: drawingsOn, designCheck: designCheckOn, producer: studio.name }) : undefined;
        // Sketch: a piece drawn from the front (Draw your own in Add furniture), or the selected one redrawn (its Sketch tool).
        const sketch = sketchOn ? createSketchWiring({ dom, lifetime, active: () => model.activeCabinet(), checkpoint: historyActions.checkpoint, toast: message => shell.toast(message), track,
            catalog, offer, startOf,
            addPiece: size => inspector.addCabinet(false, 'regular', undefined, size) ? model.activeCabinet() : null,
            // Left as a piece added from Add furniture is: rebuilt, then framed by the same call.
            refresh: () => { rendering.build(); inspector.update(true); inspector.histUI(); camera.frameMobileInspector(true); }, closePanels }) : undefined;
        mountEditorBindings({
            dom, picking, camera, rendering, interactions, inspector, planner, shell, cameraState, interactionState, renderState, selectionState,
            plannerState, shellState, geometry, resources, model, commands, sceneCommands, history, lifetime, elements,
            ...(room ? { room } : {}), kitchenArray, ...(make ? { make } : {}), ...(sketch ? { sketch } : {}),
            ...(drawingsOn ? { openDrawings: trigger => drawings?.open(trigger) } : {}), features, catalog, offer, studio });
        bindKitchenConstruction({ dom, rendering, inspector, selectionState, model, sceneCommands, history, lifetime, catalog, limits: catalog.limits });
        bindShareMenu({ dom, shell, model, lifetime, shareLink: features.on('sharing') ? shareLink : undefined, track });
        bindLengthUnits({ dom, lifetime, redraw: () => { rendering.build(); inspector.update(true); rendering.redrawStudio(); } });
        bindMaxReachMenu({ dom, lifetime, current: () => model.scene.maxReach, set: value => { if (sceneCommands.setMaxReach(value)) { rendering.build(); inspector.update(true); } } });
        // Signing in, first in the menu; the coin balance and wallet, whose credits need an account.
        const account = features.on('account') && accountPlatform ? bindAccount({ dom, lifetime, platform: accountPlatform, closeMenu: () => shell.closeDD(), toast: message => shell.toast(message), track }) : null;
        const credits = features.on('credits') && creditsPlatform ? bindCreditWallet({ dom, lifetime, platform: creditsPlatform,
            toast: message => shell.toast(message), closeMenu: () => shell.closeDD(),
            signIn: () => account?.open({ reason: 'credits' }), track }) : null;
        const drawings = drawingsOn ? bindDrawingsViewer({ dom, lifetime, scene: () => model.scene, closeMenu: () => shell.closeDD(), credits, track, producer: studio.name }) : null;
        // Insight: the engine's design check, prices, passport and change history; fixes go through the editor's commands.
        let currency = currencyForLanguage(dom.host.ownerDocument.documentElement.lang || navigator.language);
        const engine = createEngineService({ currency: () => currency });
        const insight = designCheckOn ? bindInsightPanel({ dom, lifetime, scene: () => model.scene, engine, closeMenu: () => shell.closeDD(), toast: message => shell.toast(message),
            currency, setCurrency: next => { currency = next; }, priceEstimates: priceEstimatesOn,
            fix: action => applyFix(action, { scene: () => model.scene, select: id => { model.scene.activeWardrobe = id; inspector.update(false); },
                splitSelectedBay: () => commands.splitBay(), setConstruction: (id, change) => makeCommands.setConstruction(id, change),
                setBayWidths: widths => commands.setBayWidths(widths), setSliding: change => commands.setSlidingDoors(change), raiseItem: (bay, item, by) => commands.raiseItem(bay, item, by),
                resize: (axis, value) => sceneCommands.setCabinetSize(axis, value, true) }) }) : null;
        if (features.on('ai-images')) bindDesignImageViewer({ dom, lifetime, credits, analytics: { track, summary: () => sceneSummary(model.scene) }, addFurniture: () => dom.$('#add-furniture-btn').click(), capture: () => experience.neutral(() => {
            const design = structuredClone(model.scene);
            if (!design.wardrobes.length) throw new DesignImageUserError('EMPTY_DESIGN');
            const specification = imageDesignSpecification(design);
            const references = captureDesignReferences({
                renderer: resources.R, scene: resources.scene, document: dom.host.ownerDocument,
                groups: renderState.wardrobeGroups, ground: resources.ground, settling: renderState.settling,
                design,
            });
            return { specification, references };
        }) });
        // The welcome, the wardrobe assembling itself, and the moods of the scene: drawn over the editor.
        // The welcome builds wardrobes, so it runs only where the business offers them (B24).
        function editWardrobe(size = false) {
            if (!model.scene.wardrobes.length) return;
            inspector.selectCabinet(model.scene.activeWardrobe);
            framing.frame();
            if (size) dom.$('#toolbar').querySelector<HTMLButtonElement>('[data-action="resize"]')?.click();
        }
        const experience = mountExperience({ dom, lifetime, resources, renderState, cameraState, camera, scene: () => model.scene,
            editWardrobe, design: { preview: project => showDesign(project), replace: project => showDesign(project, history.checkpoint), snapshot: model.snapshot, restore: snapshot => showScene(snapshot, true) },
            ...(drawingsOn ? { drawings: () => drawings?.open() } : {}),
            ...(autoDesignOn ? { autoDesign: (cabinetId?: number) => { if (cabinetId !== undefined && model.select(cabinetId)) inspector.update(false); planner.openWizard(); } } : {}),
            welcome: features.on('welcome') && offer.offersKind('wardrobe'), moods: features.on('moods'), autoDesignOn, drawingsOn, closeMenu: () => shell.closeDD(), track, offer: specOffered, startingRoom, start: untouched });
        // Coming back: the design they left, the one step that moves it on, and for a guest an account to keep it in.
        const startStep = (step: NextStep) => {
            if (step === 'add-furniture') dom.$('#add-furniture-btn').click();
            else if (step === 'fix-findings') insight?.open();
            else if (step === 'drawings') drawings?.open();
            else if (autoDesignOn) {
                const empty = model.scene.wardrobes[emptyPieceIndex(model.scene)];
                if (empty && model.select(empty.id)) inspector.update(false);
                planner.openWizard();
            }
        };
        const allowedSteps = (step: NextStep) => step === 'add-furniture' || (step === 'fix-findings' ? designCheckOn : step === 'drawings' ? drawingsOn : autoDesignOn);
        if (returnVisit) lifetime.frame(() => lifetime.frame(() => mountReturnCard({ dom, lifetime, scene: () => model.scene, track, start: startStep, allowedSteps,
            visit: account ? returnVisit : { ...returnVisit, keepSafe: false }, keepSafe: () => account?.open({ reason: 'keep-work', view: 'sign-up' }),
            blocking: () => { engine.refresh(model.scene); return engine.current()?.evaluation.counts.blocking ?? 0; } })));
        // A guest's first visit with real work: offered an account once, at a pause, before a cleared browser can lose it.
        const busyClasses = ['props-open', 'adding', 'make-on', 'assembly-studio-on'];
        if (keepWork && account) watchKeepWorkOffer({ dom, lifetime, offer: keepWork, track, keepSafe: () => account.open({ reason: 'keep-work', view: 'sign-up' }),
            working: () => reportedEdit() && model.scene.wardrobes.length > 0, pieces: () => model.scene.wardrobes.length,
            busy: () => busyClasses.some(name => elements.app.classList.contains(name)) || !!elements.app.querySelector('.pop.show, .cr-overlay:not([hidden]), .rc-card, dialog[open]') });
        shapeInspector.bind((target, type, handler) => lifetime.listen(target, type, handler));
        studioPanel?.bind((target, type, handler) => lifetime.listen(target, type, handler));
        kitchenPanel.bind((target, type, handler) => lifetime.listen(target, type, handler));
        rendering.theme();

        // Keep the default Wardrobe dock, with the wider framing used by an empty-canvas tap.
        if (cameraPerspective === 'front') camera.frameFront({ instant: true });
        else camera.frameScene({ instant: true });
        camera.resize();
        inspector.update(true);
        checkInstallation();
        rendering.loop();
        const clothingWarmup = createClothingWarmup(resources.R, resources.scene, resources.cam, dom.host.ownerDocument);
        lifetime.cleanup(() => clothingWarmup.dispose());
        // Two frames allow the initial view to paint before preparing first-use cloth programs.
        lifetime.frame(() => lifetime.frame(() => clothingWarmup.prepare()));
        /** Puts a whole design in the editor (one an agent built, a link, an import) as one undo step, framed whole and
         * seen from the front: in a room, straight at its furniture wall near eye level; on a phone, where the whole
         * room leaves the furniture small, straight at the piece with the walls beside it. */
        function replaceDesign(project: ProjectDocument, edit = false) {
            showDesign(project, sceneHistory.checkpoint);
            if (edit && model.scene.wardrobes.length === 1) { editWardrobe(); return; }
            if (!model.scene.studio || !model.scene.wardrobes.length || cameraPerspective === 'front') return;
            if (dom.width > 600) { camera.frameSymmetric({ instant: true }); return; }
            const c = model.activeCabinet();
            camera.frameBox({ x: c.x, z: c.z, w: c.state.w, d: c.state.d, h: c.state.h }, (c.angle ?? 0) * Math.PI / 180, .03, 1.45, false, true);
        }
        /** Shows a design, framed whole: as one undo step, or as a preview that leaves the history and the open
         * panel (the welcome showing it) alone. */
        function showDesign(project: ProjectDocument, checkpoint?: () => void) {
            const next = projectToScene(project, startingRoom) ?? createEditorModel(catalog, undefined, undefined, offer.firstKind, startingRoom).scene;
            checkpoint?.();
            showScene(JSON.stringify(next), !checkpoint);
            checkInstallation();
        }
        function checkInstallation() {
            if (!reconcileInstallation(model.scene)) shell.toast('An installation strip or separator does not fit. Adjust the cabinets manually.', undefined, 12000);
        }
        function showScene(snapshot: string, keepPanel = false) {
            model.restore(snapshot);
            renderState.frontMotion.reset();
            selectionState.room = null;
            selectionState.pendingStudioAction = null;
            if (!keepPanel) { inspector.hidePop(); inspector.clearFocus(); }
            inspector.update(true);
            inspector.histUI();
            if (cameraPerspective === 'front') camera.frameFront();
            else camera.frameScene({ zoom: !model.scene.studio && model.scene.wardrobes.length === 1 });
        }
        return {
            // While the welcome previews a space, the design saved and reported is still the one it opened over.
            snapshot: model.snapshot, viewport, replaceDesign, playAssembly: experience.playAssembly, scene: () => experience.persisted() ?? model.scene,
            notify: (message: string) => shell.toast(message, undefined, 12000),
            preview: () => experience.neutral(() => capturePreview(
                resources.R, resources.scene, resources.cam, dom.host.ownerDocument,
                camera.sceneBox(), camera.cameraFitDistance, (model.activeCabinet().angle ?? 0) * Math.PI / 180,
            )),
            frameFront: camera.frameFront,
            frameSymmetric: camera.frameSymmetric,
            /** A scene point in viewport fractions, with (0, 0) at its top left. */
            projectPoint: (x: number, y: number, z: number) => {
                const point = new Vector3(x, y, z).project(resources.cam);
                return { x: (point.x + 1) / 2, y: (1 - point.y) / 2 };
            },
            dispose: () => viewport.dispose(),
        };
    }
    catch (error) {
        lifetime.dispose();
        throw error;
    }
}
