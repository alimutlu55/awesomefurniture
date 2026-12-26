import { createMessageCard } from '../../kit/presentation/components/message-card';
import { createReadyMade } from '../../ideas/presentation/ready-made-placement';
import { Vector3 } from 'three';
import { bindKitchenConstruction } from '../../layout/presentation/kitchen-construction-fields';
import { createClothingWarmup } from '../../view-3d/presentation/clothing-warmup';
import { createStudioPanel } from '../../layout/presentation/studio-panel';
import { createRoomPage } from '../../layout/presentation/room-page';
import { createRoomWiring } from './room-wiring';
import { mountKitchenEditing } from './kitchen-editing';
import { createFurnitureFraming } from '../../view-3d/presentation/furniture-framing';
import { viewedPlacement } from '../../room/presentation/viewed-placement';
import { bindLengthUnits } from '../../kit/presentation/length-units-menu';
import { bindMaxReachMenu } from '../../furniture/presentation/max-reach-menu';
import { bindDrawingsViewer } from '../../documents/presentation/drawings-viewer';
import { studioObstacles } from '../../room/domain/studio-obstacles';
import type { EditorCabinet, EditorScene } from '../../editing/application/projects/editor-scene';
import type { ProjectDocument } from '../../design/domain/project/project';
import type { createEditorDom } from '../../kit/presentation/editor-dom';
import { createModulePort } from '../../kit/presentation/module-port';
import { closeEditorPanels } from '../../kit/presentation/mobile-panel-owner.js';
import { createScenePicking } from '../../view-3d/presentation/scene-picking.js';
import { createThreeViewport } from '../../view-3d/presentation/three-viewport';
import { createDrawPace } from '../../view-3d/presentation/draw-pace';
import { applyViewportSession } from './viewport/project-view';
import { createEditorMapper } from '../../saving/application/editor-mapper';
import { createViewportResources } from '../../view-3d/presentation/viewport-resources.js';
import { capturePreview } from '../../view-3d/presentation/capture-preview';
import { createCaptureDesignReferences } from '../../pictures/presentation/viewport/capture-design-references';
import { createCaptureDesignPicture } from '../../pictures/presentation/viewport/capture-design-picture';
import { createImageSpecifications } from '../../pictures/application/projects/image-design-specification';
import { bindDesignImages, type ImagesPage } from '../../pictures/presentation/design-images';
import { bindCreditWallet } from '../../account/presentation/credits/credit-wallet';
import type { CreditsPlatform } from '../../account/presentation/credits/credits.ports';
import { bindLegalMenu } from './legal-menu';
import { bindAccount } from '../../account/presentation/account-sheet';
import type { AccountPlatform } from '../../account/presentation/account.ports';
import { DesignImageUserError } from '../../pictures/presentation/design-image-errors';
import { createEditorLifetime } from '../../kit/presentation/viewport/editor-lifetime.js';
import { createEditorModel, createSessionStart } from '../../ideas/application/projects/session-start.js';
import { createMisfit } from '../../build/application/projects/misfit';
import { createEditorEdits } from '../application/editor-edits';
import { editRefused, createFitNotices } from './fit-notices';
import { mountBoardSizeFields } from '../../furniture/presentation/board-size-fields';
import { createDesignCommands } from '../../planner/application/commands/design-commands.js';
import { createCheckWatch } from './check-watch';
import { createEngineService } from '../../checks/application/engine-service';
import { assemblyGate } from '../../checks/domain/assembly-gate';
import { createItemMenus } from './item-menus.js';
import { createInsightFixes } from '../../checks/presentation/insight-fixes';
import { bindInsightPanel, currencyForLanguage } from '../../checks/presentation/insight-panel';
import { createSceneCommands } from '../../layout/application/commands/scene-commands.js';
import { createWardrobeGeometry } from '../../furniture/domain/geometry/wardrobe-geometry.js';
import { createCabinetGeometry } from '../../layout/domain/geometry/cabinet-geometry.js';
import { createPlannerService } from '../../planner/application/planner-service.js';
import { getEditorElements } from '../../kit/presentation/editor-dom.js';
import { mountEditorBindings } from './mount-editor-bindings.js';
import { bindShareMenu } from './bindings/share.js';
import { createCameraController } from '../../view-3d/presentation/camera-controller.js';
import { drawingInputOf } from '../../layout/application/scene-input';
import { tightInFront } from '../../checks/domain/drawings/walking-space';
import { createCabinetRenderer } from '../../view-3d/presentation/cabinet-renderer.js';
import { createEditorGestures } from './editor-gestures.js';
import { createInspectorPresenter } from './inspector-presenter.js';
import { createPlannerPresenter } from './planner-presenter.js';
import { createEditorShell } from './editor-shell.js';
import { createCameraState } from '../../view-3d/presentation/camera-state.js';
import { createInteractionState } from '../../editing/presentation/interaction-state.js';
import { createRenderState } from '../../view-3d/presentation/render-state.js';
import { createRedraws } from '../../editing/application/redraws';
import { createSelection } from '../../editing/application/selection';
import { shelfBoardBuilt } from '../../furniture/domain/interior/shelf-boards';
import { inRoom } from '../../layout/domain/pieces/pieces';
import { WORKSHOP } from '../../layout/domain/pieces/left-bar-sections';
import { createPlannerState } from '../../editing/presentation/planner-state.js';
import { createShellState } from '../../editing/presentation/shell-state.js';
import { createLegsTopPanel } from './legs-top-panel';
import { createShapeInspector } from '../../furniture/presentation/shape-inspector';
import { createShapeRail } from '../../furniture/presentation/shape-rail';
import { createWardrobeSizeEditor } from './wardrobe-size-editor';
import { mountOnboarding } from './onboarding';
import { createExperience } from '../../website/presentation/experience/experience';
import { createMakeView } from '../../documents/presentation/make/make-view';
import type { Workshop } from './drawings-page';
import { createSketchWiring } from '../../ideas/presentation/sketch/sketch-wiring';
import { createMakeCommands } from '../../build/application/commands/make-commands';
import { refreshContextualToolbar } from './contextual-toolbar.js';
import type { TrackEvent } from '../../usage/application/analytics-port';
import { sceneSummary } from '../../usage/application/scene-summary';
import { createMakeUsage } from '../../usage/application/make-usage';
import { createPieceQuotes } from '../../build/application/piece-quotes';
import { withDesignAnalytics } from './piece-analytics';
import { furnitureKind } from '../../design/domain/furniture/furniture-traits';
import { mountVisitCards, type VisitCards } from '../../account/presentation/retention/visit-cards';
import { emptyPieceIndex, type NextStep } from '../../design/domain/project/next-step';
import { mainPiece } from '../../design/domain/project/main-piece';
import { readyMadeOffer } from '../../ideas/domain/ready-made-offer';
import { furnitureOffer } from '../../furniture/domain/furniture-offer';
import type { StudioSettings } from '../../setup/domain/business-profile';
import type { SpecOffer } from '../../spec/application/spec-offer';
import type { BackgroundWork } from './background-work.ports';
import { storagePieceSize } from '../../furniture/domain/catalog/stamp';
import type { FeaturesPort } from '../../setup/domain/features/feature-on';
import { runBench } from './trial-bench';
/** Composition root: construct services, connect explicit ports, then mount the UI. */
export function startEditor(initialScene: EditorScene | undefined, dom: ReturnType<typeof createEditorDom>, shareLink: ((scene: EditorScene) => Promise<string>) | undefined,
    creditsPlatform: CreditsPlatform | undefined, images: ImagesPage | undefined, accountPlatform: AccountPlatform | undefined, cameraPerspective: 'front' | 'scene' | undefined, track: TrackEvent = () => {},
    onDesignEdit: ((pieceCount: number) => void) | undefined, cards: VisitCards, features: FeaturesPort,
    studio: StudioSettings, specOffered: SpecOffer, { planInBackground, buildInBackground }: BackgroundWork, designId?: string, legalPages = false,
    begin?: { readonly category?: string | undefined }) {
    // The editor's catalog is its spec offer's port (B79): the lists and the welcome read one catalog.
    const catalog = specOffered.studioCtx;
    const studioOn = features.on('studio'), makeOn = features.on('make'), drawingsOn = features.on('drawings'),
        designCheckOn = features.on('design-check'), autoDesignOn = features.on('auto-design'), sketchOn = features.on('sketch'), { $ } = dom;
    const lifetime = createEditorLifetime(); lifetime.cleanup(() => dom.dispose());
    // The business's starting room (B81), which a fresh session, Reset and an empty design start in; `untouched`: that start.
    const startingRoom = studio.startingRoom, untouched = createSessionStart({ studioCtx: catalog }).untouched(startingRoom);
    const offer = furnitureOffer(catalog), model = createEditorModel(catalog, initialScene, undefined, offer.firstKind, startingRoom), settings = { budget: 900 }, elements = getEditorElements(dom);
    const cameraState = createCameraState({ reducedMotion: dom.matchMedia('(prefers-reduced-motion: reduce)') }), interactionState = createInteractionState(), renderState = createRenderState();
    elements.app.classList.add('props-hidden');
    const plannerState = createPlannerState(), shellState = createShellState();
    try {
        const resources = createViewportResources($('#c'));
        lifetime.cleanup(() => resources.dispose());
        const edits = createEditorEdits(specOffered.studioCtx, model, { ...(onDesignEdit ? { first: onDesignEdit } : {}),
            refused: misfit => { selectionState.change({ pendingStudioAction: null }); shell.toast(editRefused(misfit)); },
            followed: said => { if (said.length) shell.toast(said); } }), { history, changes } = edits;
        const selectionState = createSelection(model, changes, {
            inRoom: part => inRoom(catalog, model.scene.studio, part), built: (board, design) => shelfBoardBuilt(catalog, design, board) });
        // Auto design keeps to the fittings the business offers (B23); the platform's configuration is unchanged.
        const fittings = { fittings: offer.fittingLimit };
        // The size a new storage piece starts at under this business (B53), for the Add sheet's cards and Sketch.
        const startOf = (preset: string) => storagePieceSize(catalog, preset);
        const geometry = createWardrobeGeometry(specOffered.studioCtx, () => model.activeCabinet().state, () => settings.budget, fittings);
        const cabinetGeometry = createCabinetGeometry(specOffered.studioCtx, () => model.scene.wardrobes, () => studioObstacles(model.scene.studio));
        const plannerService = createPlannerService(specOffered.studioCtx);
        // Each explicit controller port is connected exactly once before events can run.
        const picking = createScenePicking({ studioCtx: specOffered.studioCtx, dom, interactionState, renderState, resources, model });
        const cameraPort = createModulePort<ReturnType<typeof createCameraController>>();
        const camera = cameraPort.api;
        const renderingPort = createModulePort<ReturnType<typeof createCabinetRenderer>>();
        const rendering = renderingPort.api;
        /** What is drawn follows a hand on the design; once it lets go everyone is told (changes). */
        const redraws = createRedraws();
        redraws.listen(only => { if (only === 'room') rendering.redrawStudio(); else rendering.build(); });
        createDrawPace({ lifetime, window: dom.host.ownerDocument.defaultView!, canvas: resources.cv, signals: [changes, redraws, resources.renders],
            underway: resources.underway, draw: (now, dt, calm) => rendering.frame(now, dt, calm) });
        const interactionsPort = createModulePort<ReturnType<typeof createEditorGestures>>();
        const interactions = interactionsPort.api;
        const inspectorPort = createModulePort<ReturnType<typeof createInspectorPresenter>>();
        const inspector = inspectorPort.api;
        const plannerPort = createModulePort<ReturnType<typeof createPlannerPresenter>>();
        const planner = plannerPort.api;
        const shellPort = createModulePort<ReturnType<typeof createEditorShell>>();
        const shell = shellPort.api;
        const historyActions = { checkpoint() {
                if (interactionState.wardrobeGesture) interactions.finishWardrobeDrag();
                if (interactionState.rotationGesture) interactions.finishRotation();
                history.checkpoint();
            } };
        const sceneCommands = edits.telling(withDesignAnalytics(createSceneCommands(() => model.scene, { checkpoint: historyActions.checkpoint, discardCheckpoint: history.discardCheckpoint,
            report: message => shell.toast(message), track, roomUnder: createMisfit({ studioCtx: catalog }).roomUnder, studioCtx: catalog, startingRoom }), track));
        const offered = { ...fittings, items: catalog, limits: catalog.limits };
        const commands = edits.telling(createDesignCommands(specOffered.studioCtx, () => model.activeCabinet(), {
            getBudget: () => settings.budget, report: (message, action) => shell.toast(message, action), changed: keep => { if (keep) changes.tell(); else selectionState.toFurniture(); },
            checkpoint: historyActions.checkpoint, discardCheckpoint: history.discardCheckpoint,
            closeInspector: () => inspector.hidePop(),
            // Shown without a fitting, its panel turns into Add fitting, which opens the doors on the place it left; then that closes.
            takenOut: () => { const stop = changes.listen(() => { stop(); inspector.hidePop(); }); }, milestone: key => shellState.G[key] = 1,
            workInside: () => selectionState.change({ deep: true }), requestUndo: () => inspector.undo(),
            resizeCabinet: (axis, value) => !!sceneCommands.setCabinetSize(axis, value, true)
        }, offered));
        const commandsOf = (piece: EditorCabinet) => createDesignCommands(specOffered.studioCtx, () => piece, {}, offered);
        const viewport = createThreeViewport({
            renderModel: (project, session) => {
                const next = createEditorMapper({ studioCtx: specOffered.studioCtx }).projectToScene(project, startingRoom) ?? createEditorModel(catalog, undefined, undefined, offer.firstKind, startingRoom).scene;
                const flags = applyViewportSession(project, next, session);
                model.restore(JSON.stringify(next));
                renderState.frontMotion.reset();
                history.clear();
                checkInstallation();
                inspector.hidePop();
                selectionState.change({ ...flags, viewMode: 'furniture', room: null, pendingStudioAction: null });
                if (flags.focusOn) camera.frameWardrobe({ instant: true }); else camera.frameScene({ instant: true });
                if (session.openPanel === 'planner') {
                    planner.openWizard();
                }
                else if (session.openPanel === 'properties') {
                    inspector.showPop(null, model.activeCabinet().chosen.divider >= 0 ? '#pop4' : model.activeCabinet().chosen.item >= 0 ? '#pop3' : '#pop2');
                }
            },
            resizeSurface: (width, height) => {
                resources.R.setSize(width, height);
                camera.applyView({ width, height });
                // Resizing clears the WebGL drawing buffer. Repaint before the browser
                // composites the animated sheet resize, rather than leaving a blank frame.
                resources.draw();
            },
            disposeResources: () => lifetime.dispose()
        });
        /** A room was put in: it is shown whole, with nothing chosen in it. */
        const roomPlaced = () => changes.together(() => { inspector.clearFocus(); selectionState.change({ viewMode: 'studio', room: null }); });
        // The room: selecting and editing walls and openings, and choosing a built-in studio (framed whole).
        const room = studioOn ? createRoomWiring({ studioCtx: specOffered.studioCtx, dom, model, sceneCommands, history, redraws, picking, selectionState, changes, listen: lifetime.listen, late: {
            rendering: () => rendering, inspector: () => inspector, report: message => shell.toast(message), camera: () => camera,
            viewed: () => viewedPlacement(model.scene.studio, resources.cam, undefined, cameraState.tgt) } }) : undefined;
        const studioPanel = room ? createStudioPanel({ dom, model, sceneCommands, getSelection: room.editor.selection, callbacks: {
            chooseCeiling: shape => { inspector.hidePop(); room.actOnWall('ceiling:' + shape); },
            chooseOpening: kind => { inspector.hidePop(); room.actOnWall(kind); },
            chooseFixture: kind => { inspector.hidePop(); room.addFixture(kind); },
            chooseFurnishing: kind => { inspector.hidePop(); room.addFurnishing(kind); },
            placed: roomPlaced,
            // A part just added is selected.
            added: selection => { inspector.hidePop(); inspector.clearFocus(); room.editor.select(selection); } } }) : undefined;
        const roomPage = studioPanel ? createRoomPage({ document: dom.document as Document, parts: studioPanel }) : undefined;
        const framing = createFurnitureFraming({ studioCtx: specOffered.studioCtx, model, camera });
        // Kitchen cabinets: the Cabinets panel and the pull-out gesture (kitchen-editing.ts).
        const { kitchenPanel, kitchenArray } = mountKitchenEditing({ dom, model, sceneCommands, history, lifetime, picking, renderState, resources, cameraState, selectionState, changes,
            redraws, offer, studioCtx: catalog, inspector, shell, track });
        const shapeInspector = createShapeInspector({ studioCtx: specOffered.studioCtx, dom, model, sceneCommands, picking, selectionState, history, redraws, callbacks: { report: message => shell.toast(message) } });
        const shapeRail = createShapeRail({ document: dom.document as Document, host: dom.$('#size-shapes'), offer, active: () => model.activeCabinet().state.shape?.template ?? 'regular', choose: shapeInspector.chooseTemplate });
        const sizeDrawing = createWardrobeSizeEditor({ studioCtx: specOffered.studioCtx, dom, model, sceneCommands, history, redraws, changes, offer: specOffered, planInBackground, allowed: piece => features.on('auto-design',piece),
            listen: (target, type, handler, options) => lifetime.listen(target, type, handler, options), callbacks: {
                report: message => shell.toast(message), history: step => dom.$(step === 'undo' ? '#undo2' : '#redo2').click(),
                viewChanged: () => { const c = model.activeCabinet(); camera.frameBox({ x: c.x, z: c.z, w: c.state.w, d: c.state.d, h: c.state.h },
                    c.angle * Math.PI / 180 + (sizeDrawing.view() === 'side' ? Math.PI / 2 : 0), .16, 1.12); },
            } });
        cameraPort.connect(createCameraController({ dom, inspector, picking, cameraState, interactionState, renderState, geometry, cabinetGeometry, resources, model, viewport }));
        const known = specOffered.studioCtx;
        renderingPort.connect(createCabinetRenderer({ studioCtx: known, dom, camera, interactions, inspector, shell, picking, cameraState, interactionState, renderState, selectionState, shellState,
            resources, model, commands, settings, lifetime, shapeInspector, ...(room ? { studioEditor: room.editor } : {}), kitchenArray,
            tightInFront: (scene, id) => tightInFront(known, drawingInputOf(scene), id) }));
        interactionsPort.connect(createEditorGestures({ studioCtx: known, dom, camera, rendering, inspector, shell, picking, cameraState, interactionState, renderState, selectionState, shellState,
            geometry, cabinetGeometry, resources, model, commands, sceneCommands, history, changes, redraws, ...(room ? { room: room.room } : {}) }));
        const makeCommands = edits.telling(createMakeCommands(specOffered.studioCtx, () => model.scene, { checkpoint: historyActions.checkpoint, limits: catalog.limits, report: message => shell.toast(message),
            materials: catalog.offered('materials').map(entry => entry.item), methods: catalog }));
        // A chosen board's own size (a divider's height, a shelf's width) slides as every size does.
        const boardSize = mountBoardSizeFields({ dom, lifetime, model, history, changes, geometry, commands });
        const itemMenus = createItemMenus(dom);
        const legsTop = createLegsTopPanel({ studioCtx: catalog, dom, model, sceneCommands, lifetime });
        inspectorPort.connect(createInspectorPresenter({ studioCtx: specOffered.studioCtx, dom, elements, camera, rendering, interactions, planner, shell, cameraState, interactionState,
            renderState, selectionState, shellState, geometry, resources, model, commands, sceneCommands, history, changes, itemMenus,
            shapeInspector: { render() { shapeInspector.render(); shapeRail.render(); sizeDrawing.render(); boardSize.render(); legsTop.render(); } },
            ...(studioPanel ? { studioPanel } : {}), ...(roomPage ? { roomPage } : {}), kitchenPanel,
            ...(room ? { roomPanels: { render: room.show } } : {}),
            offer, allowAutoDesign: piece => features.on('auto-design', piece), allowSketch: sketchOn, allowStudio: studioOn,
            readyMade: createReadyMade({ offer: specOffered, buildInBackground, roomsOn: features.on('room-templates'), autoDesignOn: features.on('auto-design'), track, snapshot: model.snapshot,
                replace: replaceDesign, active: () => !lifetime.disposed, toast: message => shell.toast(message) }) }));
        plannerPort.connect(createPlannerPresenter({ catalogSource: catalog.source, planInBackground, studioCtx: known, dom, inspector, shell, plannerState, geometry, model, commands, plannerService, lifetime, track,
            allowAutoDesign: piece => features.on('auto-design', piece) }));
        shellPort.connect(createEditorShell({ dom, shellState, geometry, model, lifetime, elements }));
        // The engine: what is wrong with the design, what it costs and what it is made of; one for the whole editor.
        let currency = currencyForLanguage(dom.host.ownerDocument.documentElement.lang || navigator.language);
        const engine = createEngineService({ studioCtx: specOffered.studioCtx, currency: () => currency });
        const checked = createCheckWatch({ engine, scene: () => model.scene, changes, lifetime, checks: designCheckOn });
        // Make: the selected piece taken down to its parts, in the editor's own view, toolbar and panel. Its full drawing set
        // is the paid one (bound below).
        const closePanels = () => { shell.closeDD(); closeEditorPanels(elements.app); };
        const pieceQuotes = createPieceQuotes(specOffered.studioCtx), priceEstimatesOn = features.on('price-estimates');
        const make = makeOn ? createMakeView(specOffered.studioCtx, { dom, lifetime, resources, camera, scene: () => model.scene,
            ...(drawingsOn ? { openDrawings: () => drawings?.open() } : {}), toast: message => shell.toast(message),
            offeredMethods: family => catalog.offeredMethods(family), setMethod: makeCommands.setMethod,
            setConstruction: makeCommands.setConstruction,
            note: createMakeUsage({ track, product: () => furnitureKind(model.activeCabinet().state) }).note,
            ...(priceEstimatesOn ? { estimate: (id: number) => pieceQuotes(model.scene, id, currency), openPrice: () => { make?.act('make-done'); insight?.open('price'); } } : {}),
            pay: async () => !credits || await credits.charge('technical-drawings'),
            // The gate into assembly: the engine's own check of the design as it is now, for the piece Make has open.
            gate: id => { engine.refresh(model.scene); const checked = engine.current(); return checked ? assemblyGate(checked.evaluation, id) : { open: true, blockers: [], notes: [] }; },
            openCheck: () => { make?.act('make-done'); insight?.open(); }, refreshToolbar: () => refreshContextualToolbar(dom.$('#toolbar')), closePanels,
            assembly: features.on('assembly'), drawings: drawingsOn, designCheck: designCheckOn, producer: studio.name }) : undefined;
        // Sketch: a piece drawn from the front (Draw your own in Add furniture), or the selected one redrawn (its Sketch tool).
        const sketch = sketchOn ? createSketchWiring({ dom, lifetime, active: () => model.activeCabinet(), checkpoint: historyActions.checkpoint, toast: message => shell.toast(message), track,
            studioCtx: catalog, offer: readyMadeOffer(catalog), startOf,
            addPiece: size => inspector.addCabinet(false, 'regular', undefined, size) ? model.activeCabinet() : null,
            closePanels }) : undefined;
        const share = bindShareMenu({ dom, shell, model, lifetime, shareLink: features.on('sharing') ? shareLink : undefined, track });
        // What the workshop needs, by its tool; what is made further down is there once a person can press it.
        const workshop: Workshop = {
            ...(make ? { make: { open: () => { selectionState.toFurniture(); make.open(); } } } : {}),
            ...(designCheckOn ? { check: { open: () => insight?.open(), tag: line => insight?.count(line) } } : {}),
            storage: { open: () => { dom.$('#fitchip').click(); } },
            ...(drawingsOn ? { drawings: { open: trigger => drawings?.open(trigger), tag: line => { credits?.badge(line, 'technical-drawings'); } } } : {}),
            ...(features.on('moods') ? { pictures: { open: () => experience.pictures?.open() } } : {}),
            ...(share ? { share } : {}),
        };
        const { leftBar } = mountEditorBindings({
            dom, picking, camera, rendering, interactions, inspector, planner, shell, cameraState, interactionState, renderState, selectionState,
            plannerState, shellState, geometry, resources, model, commands, commandsOf, sceneCommands, history, changes, redraws, itemMenus, lifetime, elements,
            ...(room ? { room } : {}), kitchenArray, ...(make ? { make } : {}), ...(sketch ? { sketch } : {}),
            workshop, checked, features, studioCtx: catalog, offer, studio, track });
        bindKitchenConstruction({ studioCtx: specOffered.studioCtx, dom, changes, model, sceneCommands, history, lifetime, limits: catalog.limits });
        bindLengthUnits({ dom, lifetime, redraw: changes.tell });
        bindMaxReachMenu({ dom, lifetime, current: () => model.scene.maxReach, set: sceneCommands.setMaxReach });
        if (legalPages) bindLegalMenu({ dom, lifetime, closeMenu: () => shell.closeDD() });
        // Signing in, first in the menu; the coin balance and wallet, whose credits need an account.
        const account = features.on('account') && accountPlatform ? bindAccount({ dom, lifetime, platform: accountPlatform, closeMenu: () => shell.closeDD(), toast: message => shell.toast(message), track,
            legalPages }) : null;
        const credits = features.on('credits') && creditsPlatform ? bindCreditWallet({ dom, lifetime, platform: creditsPlatform,
            toast: message => shell.toast(message), closeMenu: () => shell.closeDD(),
            signIn: () => account?.open({ reason: 'credits' }), track, legalPages }) : null;
        const drawings = drawingsOn ? bindDrawingsViewer({ studioCtx: specOffered.studioCtx, dom, lifetime, scene: () => model.scene, closeMenu: () => shell.closeDD(), credits, track, producer: studio.name,
            toast: message => shell.toast(message), ...(designCheckOn ? { openCheck: () => { make?.act('make-done'); insight?.open(); } } : {}) }) : null;
        // Insight: the engine's design check, prices, passport and change history; fixes go through the editor's commands.
        const insight = designCheckOn ? bindInsightPanel({ dom, lifetime, scene: () => model.scene, engine, closeMenu: () => shell.closeDD(), toast: message => shell.toast(message),
            currency, setCurrency: next => { currency = next; }, priceEstimates: priceEstimatesOn, bringPanel: () => { leftBar.under(WORKSHOP); },
            fix: createInsightFixes({ model, studioCtx: catalog, commands, sceneCommands, makeCommands, selectionState, history, shell }) }) : null;
        const { imageDesignSpecification } = createImageSpecifications({ studioCtx: specOffered.studioCtx });
        if (images) bindDesignImages({ studioCtx: specOffered.studioCtx, dom, lifetime, images, credits, track,
            summary: () => sceneSummary(model.scene), addFurniture: () => dom.$('#add-furniture-btn').click(), capture: () => experience.daylight(() => {
                const design = structuredClone(model.scene);
                if (!design.wardrobes.length) throw new DesignImageUserError('EMPTY_DESIGN');
                const specification = imageDesignSpecification(design), photographed = {
                    renderer: resources.R, scene: resources.scene, document: dom.host.ownerDocument,
                    groups: renderState.wardrobeGroups, ground: resources.ground, settling: renderState.settling,
                    design,
                };
                const references = createCaptureDesignReferences({ studioCtx: specOffered.studioCtx }).captureDesignReferences(photographed);
                const picture = createCaptureDesignPicture({ studioCtx: specOffered.studioCtx }).captureDesignPicture(photographed, references[0]!.camera);
                return { request: { specification, references }, picture };
            }) });
        function editWardrobe(size = false) {
            if (!model.scene.wardrobes.length) return;
            inspector.selectCabinet(model.scene.activeWardrobe);
            framing.frame();
            if (size) dom.$('#toolbar').querySelector<HTMLButtonElement>('[data-action="resize"]')?.click();
        }
        const onboarding = mountOnboarding({ dom, lifetime, offer, features, room, account, designId,
            spec: specOffered, buildInBackground, studio, snapshot: model.snapshot, sketch: sketch?.openNew,
            replace: project => showDesign(project, history.checkpoint), toast: message => shell.toast(message) });
        const experience = createExperience({ studioCtx: specOffered.studioCtx }).mountExperience({ firstVisit: onboarding?.open, dom, lifetime, resources, renderState, cameraState, camera, scene: () => model.scene,
            editWardrobe, design: { preview: project => showDesign(project), replace: project => showDesign(project, history.checkpoint), snapshot: model.snapshot, restore: snapshot => showScene(snapshot, true) },
            ...(drawingsOn ? { drawings: () => drawings?.open() } : {}),
            ...(autoDesignOn ? { autoDesign: (cabinetId?: number) => { if (cabinetId !== undefined) selectionState.toFurniture({ piece: cabinetId }); planner.openWizard(); } } : {}),
            welcome: features.on('welcome') && offer.offersKind('wardrobe'), moods: features.on('moods'), autoDesignOn, drawingsOn, closeMenu: () => shell.closeDD(), track, offer: specOffered, buildInBackground, startingRoom, start: untouched });
        const startStep = (step: NextStep) => {
            if (step === 'add-furniture') dom.$('#add-furniture-btn').click();
            else if (step === 'fix-findings') insight?.open();
            else if (step === 'drawings') drawings?.open();
            else if (autoDesignOn) {
                const empty = model.scene.wardrobes[emptyPieceIndex(model.scene)];
                if (empty) selectionState.toFurniture({ piece: empty.id });
                planner.openWizard();
            }
        };
        const allowedSteps = (step: NextStep) => step === 'add-furniture' || (step === 'fix-findings' ? designCheckOn : step === 'drawings' ? drawingsOn : autoDesignOn);
        mountVisitCards({ dom, lifetime, track, cards, account, scene: () => model.scene, start: startStep, allowedSteps, reportedEdit: edits.edited,
            blocking: () => { engine.refresh(model.scene); return engine.current()?.evaluation.counts.blocking ?? 0; },
            closeMenu: () => shell.closeDD(), toast: message => shell.toast(message) });
        shapeInspector.bind((target, type, handler) => lifetime.listen(target, type, handler));
        studioPanel?.bind((target, type, handler) => lifetime.listen(target, type, handler));
        kitchenPanel.bind((target, type, handler) => lifetime.listen(target, type, handler));
        rendering.theme();

        // Keep the default Wardrobe dock, with the wider framing used by an empty-canvas tap.
        if (cameraPerspective === 'front') camera.frameFront({ instant: true });
        else camera.frameScene({ instant: true });
        camera.resize();
        changes.tell();
        checkInstallation();
        if (begin && model.scene.wardrobes.length) {
            inspector.selectCabinet(mainPiece(model.scene.wardrobes).id);
            // On a phone the panel would lie over the furniture: there is no left bar, and none opens.
            if (begin.category && leftBar.open('add')) inspector.showCategory(begin.category);
        }
        const clothingWarmup = createClothingWarmup(resources.R, resources.scene, resources.cam, dom.host.ownerDocument);
        lifetime.cleanup(() => clothingWarmup.dispose());
        // Two frames allow the initial view to paint before preparing first-use cloth programs.
        lifetime.frame(() => lifetime.frame(() => clothingWarmup.prepare()));
        /** Puts a whole design in the editor (one an agent built, a link, an import) as one undo step, framed whole and
         * seen from the front: in a room, straight at its furniture wall near eye level; on a phone, where the whole
         * room leaves the furniture small, straight at the piece with the walls beside it. */
        function replaceDesign(project: ProjectDocument, edit = false) {
            onboarding?.close();
            showDesign(project, edits.keepForUndo);
            if (edit && model.scene.wardrobes.length === 1) { editWardrobe(); return; }
            if (!model.scene.studio || !model.scene.wardrobes.length || cameraPerspective === 'front') return;
            if (dom.width > 600) { camera.frameSymmetric({ instant: true }); return; }
            const c = model.activeCabinet();
            camera.frameBox({ x: c.x, z: c.z, w: c.state.w, d: c.state.d, h: c.state.h }, (c.angle ?? 0) * Math.PI / 180, .03, 1.45, false, true);
        }
        /** Shows a design, framed whole: as one undo step, or as a preview that leaves the history and the open
         * panel (the welcome showing it) alone. */
        function showDesign(project: ProjectDocument, checkpoint?: () => void) {
            const next = createEditorMapper({ studioCtx: specOffered.studioCtx }).projectToScene(project, startingRoom) ?? createEditorModel(catalog, undefined, undefined, offer.firstKind, startingRoom).scene;
            checkpoint?.();
            showScene(JSON.stringify(next), !checkpoint);
            edits.opened();
            checkInstallation();
        }
        function checkInstallation() {
            const notice = createFitNotices({ studioCtx: specOffered.studioCtx }).openedNotice(model.scene);
            if (notice) shell.toast(notice, undefined, 12000);
        }
        function showScene(snapshot: string, keepPanel = false) {
            model.restore(snapshot);
            renderState.frontMotion.reset();
            changes.together(() => {
                if (!keepPanel) { inspector.hidePop(); inspector.clearFocus(); }
                selectionState.change({ room: null, pendingStudioAction: null });
            });
            // A design opened is shown in place at once: nothing flies to it.
            if (cameraPerspective === 'front') camera.frameFront({ instant: true });
            else camera.frameScene({ instant: true });
        }
        (globalThis as Record<string, unknown>).__fd = { resources, model, renderState, rendering, redraws, changes, selectionState, camera, cameraState, history, sceneCommands, inspector, lifetime, catalog, picking };
        if (new URLSearchParams(location.search).has('bench')) setTimeout(() => { void runBench({ resources, model, rendering, root: resources.cv.getRootNode() as ShadowRoot }); }, 1500);
        return {
            // While the welcome previews a space, the design saved and reported is still the one it opened over.
            snapshot: model.snapshot, viewport, replaceDesign, playAssembly: experience.playAssembly, scene: () => experience.persisted() ?? model.scene,
            notify: (message: string) => shell.toast(message, undefined, 12000),
            tell: createMessageCard({ app: dom.$('#app'), lifetime }),
            preview: () => experience.neutral(() => rendering.unfaded(() => capturePreview(
                resources.R, resources.scene, resources.cam, dom.host.ownerDocument,
                camera.sceneBox(), camera.cameraFitDistance, (model.activeCabinet().angle ?? 0) * Math.PI / 180,
            ))),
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
