import { createReadyMade } from './ready-made-placement';
import { Vector3 } from 'three';
import { bindKitchenConstruction } from './kitchen-construction-fields';
import { createClothingWarmup } from '../viewport/clothing-warmup';
import { createStudioPanel } from './studio-panel';
import { createRoomWiring } from './room-wiring';
import { mountKitchenEditing } from './kitchen-editing';
import { createFurnitureFraming } from './furniture-framing';
import { viewedPlacement } from './viewed-placement';
import { bindLengthUnits } from './length-units-menu';
import { bindPersonMenu } from './person-menu';
import { createHeightOffer } from './height-offer';
import { bindDrawingsViewer } from '../drawings/drawings-viewer';
import { studioObstacles } from '../../domain/studio/studio-obstacles';
import type { EditorScene } from '../../application/projects/editor-scene';
import type { ProjectDocument } from '../../domain/project/project';
import type { createEditorDom } from './editor-dom';
import { createModulePort } from './module-port';
import { createScenePicking } from './scene-picking.js';
import { createThreeViewport } from '../viewport/three-viewport';
import { applyViewportSession } from '../viewport/project-view';
import { createEditorMapper } from '../../application/projects/editor-mapper';
import { createViewportResources } from '../viewport/viewport-resources.js';
import { capturePreview } from '../viewport/capture-preview';
import { createCaptureDesignReferences } from '../viewport/capture-design-references';
import { createImageSpecifications } from '../../application/projects/image-design-specification';
import { bindDesignImageViewer } from '../ai/design-image-viewer';
import { bindCreditWallet } from '../credits/credit-wallet';
import type { CreditsPlatform } from '../credits/credits.ports';
import { bindLegalMenu } from './legal-menu';
import { bindAccount } from '../account/account-sheet';
import type { AccountPlatform } from '../account/account.ports';
import { DesignImageUserError } from '../ai/design-image-errors';
import { createEditorLifetime } from '../viewport/editor-lifetime.js';
import { createEditorModel, createSessionStart } from '../../application/projects/editor-model.js';
import { createReportingHistory } from './reporting-history';
import { editRefused, createFitNotices } from './fit-notices';
import { mountBoardSizeFields } from './board-size-fields';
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
import { mountOnboarding } from './onboarding';
import { createExperience } from '../experience/experience';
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
import { mountVisitCards, type VisitCards } from '../retention/visit-cards';
import { emptyPieceIndex, type NextStep } from '../../domain/project/next-step';
import { furnitureOffer } from '../../domain/furniture/furniture-offer';
import type { StudioSettings } from '../../domain/catalog/business-profile';
import type { SpecOffer } from '../../application/spec/build-from-spec';
import { suitedStorageSize, suitedWorktop } from '../../domain/catalog/suited-height';
import type { FeaturesPort } from '../../domain/features/feature-on';
/** Composition root: construct services, connect explicit ports, then mount the UI. */
export function startEditor(initialScene: EditorScene | undefined, dom: ReturnType<typeof createEditorDom>, shareLink: ((scene: EditorScene) => Promise<string>) | undefined,
    creditsPlatform: CreditsPlatform | undefined, accountPlatform: AccountPlatform | undefined, cameraPerspective: 'front' | 'scene' | undefined, track: TrackEvent = () => {},
    onDesignEdit: ((pieceCount: number) => void) | undefined, cards: VisitCards, features: FeaturesPort,
    studio: StudioSettings, specOffered: SpecOffer, designId?: string, legalPages = false) {
    // The editor's catalog is its spec offer's port (B79): the lists and the welcome read one catalog.
    const catalog = specOffered.studioCtx;
    const studioOn = features.on('studio'), makeOn = features.on('make'), drawingsOn = features.on('drawings'),
        designCheckOn = features.on('design-check'), autoDesignOn = features.on('auto-design'), sketchOn = features.on('sketch'), { $ } = dom;
    const lifetime = createEditorLifetime(); lifetime.cleanup(() => dom.dispose());
    // The business's starting room (B81), which a fresh session, Reset and an empty design start in; `untouched`: that start.
    const startingRoom = studio.startingRoom, untouched = createSessionStart({ studioCtx: catalog }).untouched(startingRoom);
    const offer = furnitureOffer(catalog), model = createEditorModel(catalog, initialScene, undefined, offer.firstKind, startingRoom), settings = { budget: 900 }, elements = getEditorElements(dom);
    const cameraState = createCameraState({ reducedMotion: dom.matchMedia('(prefers-reduced-motion: reduce)') }), interactionState = createInteractionState(), renderState = createRenderState(), selectionState = createSelectionState();
    elements.app.classList.add('props-hidden');
    const plannerState = createPlannerState(), shellState = createShellState();
    try {
        const resources = createViewportResources($('#c'));
        lifetime.cleanup(() => resources.dispose());
        const { sceneHistory, history, reportedEdit, opened } = createReportingHistory(specOffered.studioCtx, model, onDesignEdit, misfit => {
            selectionState.pendingStudioAction = null;
            inspector.update(true); inspector.histUI();
            shell.toast(editRefused(misfit), undefined, 8000, true);
        }, said => { inspector.update(true); if (said.length) shell.toast([...said], undefined, 8000, true); });
        // Auto design keeps to the fittings the business offers (B23); the platform's configuration is unchanged.
        const fittings = { fittings: offer.fittingLimit };
        // The size a new storage piece starts at under this business (B53) and for the person, for the Add sheet's cards and Sketch.
        const startOf = (preset: string) => suitedStorageSize(catalog, preset, model.scene.personHeight);
        const geometry = createWardrobeGeometry(specOffered.studioCtx, () => model.activeCabinet().state, () => settings.budget, fittings);
        const cabinetGeometry = createCabinetGeometry(specOffered.studioCtx, () => model.scene.wardrobes, () => studioObstacles(model.scene.studio));
        const plannerService = createPlannerService(specOffered.studioCtx);
        // Each explicit controller port is connected exactly once before events can run.
        const picking = createScenePicking({ studioCtx: specOffered.studioCtx, dom, interactionState, renderState, resources, model });
        const cameraPort = createModulePort<ReturnType<typeof createCameraController>>();
        const camera = cameraPort.api;
        const renderingPort = createModulePort<ReturnType<typeof createCabinetRenderer>>();
        const rendering = renderingPort.api;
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
                history.checkpoint(model.snapshot());
                inspector.histUI();
            } };
        const sceneCommands = withDesignAnalytics(createSceneCommands(() => model.scene, { checkpoint: historyActions.checkpoint, discardCheckpoint: history.discardCheckpoint,
            report: message => shell.toast(message), announce: message => shell.toast(message, undefined, 8000, true), track, studioCtx: catalog, startingRoom }), track);
        const commands = createDesignCommands(specOffered.studioCtx, () => model.activeCabinet().state, {
            getBudget: () => settings.budget, report: (message, action) => shell.toast(message, action), refused: reason => shell.toast(reason, undefined, 8000, true), changed: keep => inspector.update(keep),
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
                const next = createEditorMapper({ studioCtx: specOffered.studioCtx }).projectToScene(project, startingRoom) ?? createEditorModel(catalog, undefined, undefined, offer.firstKind, startingRoom).scene;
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
                if (flags.focusOn) camera.frameWardrobe({ instant: true }); else camera.frameScene({ instant: true });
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
                resources.draw();
            },
            disposeResources: () => lifetime.dispose()
        });
        // The room: selecting and editing walls and openings, and choosing a built-in studio (framed whole).
        const room = studioOn ? createRoomWiring({ studioCtx: specOffered.studioCtx, dom, model, sceneCommands, history, picking, selectionState, listen: lifetime.listen, late: {
            rendering: () => rendering, inspector: () => inspector, report: message => shell.toast(message), camera: () => camera,
            viewed: () => viewedPlacement(model.scene.studio, resources.cam, undefined, cameraState.tgt) } }) : undefined;
        const studioPanel = room ? createStudioPanel({ dom, model, sceneCommands, getSelection: room.editor.selection, callbacks: {
            chooseCeiling: shape => { inspector.hidePop(); room.actOnWall('ceiling:' + shape); },
            chooseFixture: kind => { inspector.hidePop(); room.addFixture(kind); },
            chooseFurnishing: kind => { inspector.hidePop(); room.addFurnishing(kind); },
            placed: () => { selectionState.viewMode = 'studio'; selectionState.room = null; inspector.clearFocus(); },
            // A part just added is selected.
            added: selection => { inspector.hidePop(); inspector.clearFocus(); room.editor.select(selection); }, refresh: () => inspector.update(true) } }) : undefined;
        const framing = createFurnitureFraming({ studioCtx: specOffered.studioCtx, model, camera });
        // Kitchen cabinets: the Cabinets panel and the pull-out gesture (kitchen-editing.ts).
        const { kitchenPanel, kitchenArray } = mountKitchenEditing({ dom, model, sceneCommands, history, lifetime, picking, renderState, resources, cameraState, selectionState,
            offer, studioCtx: catalog, rendering, inspector, shell, track });
        const shapeInspector = createShapeInspector({ studioCtx: specOffered.studioCtx, dom, model, sceneCommands, picking, selectionState, offer, callbacks: {
            refresh: () => inspector.update(true), rebuild: () => rendering.build(), histUI: () => inspector.histUI(),
            report: message => shell.toast(message) } });
        const sizeDrawing = createWardrobeSizeEditor({ studioCtx: specOffered.studioCtx, dom, model, sceneCommands, history, offer: specOffered, allowed: piece => features.on('auto-design',piece),
            listen: (target, type, handler, options) => lifetime.listen(target, type, handler, options), callbacks: {
                redraw: () => rendering.build(), rebuild: () => rendering.build(), refresh: () => inspector.update(true),
                report: message => shell.toast(message), history: step => dom.$(step === 'undo' ? '#undo2' : '#redo2').click(),
                viewChanged: () => { const c = model.activeCabinet(); camera.frameBox({ x: c.x, z: c.z, w: c.state.w, d: c.state.d, h: c.state.h },
                    c.angle * Math.PI / 180 + (sizeDrawing.view() === 'side' ? Math.PI / 2 : 0), .16, 1.12); },
            } });
        cameraPort.connect(createCameraController({ studioCtx: specOffered.studioCtx, dom, inspector, picking, cameraState, interactionState, renderState, geometry, cabinetGeometry, resources, model, viewport }));
        const known = specOffered.studioCtx;
        renderingPort.connect(createCabinetRenderer({ studioCtx: known, dom, camera, interactions, inspector, shell, picking, cameraState, interactionState, renderState, selectionState, shellState,
            resources, model, commands, settings, lifetime, shapeInspector, ...(room ? { studioEditor: room.editor } : {}), kitchenArray }));
        interactionsPort.connect(createEditorGestures({ studioCtx: known, dom, camera, rendering, inspector, shell, picking, cameraState, interactionState, renderState, selectionState, shellState,
            geometry, cabinetGeometry, resources, model, commands, sceneCommands, history, ...(room ? { room: room.room } : {}) }));
        const makeCommands = createMakeCommands(specOffered.studioCtx, () => model.scene, { checkpoint: historyActions.checkpoint, limits: catalog.limits, report: message => shell.toast(message),
            materials: catalog.offered('materials').map(entry => entry.item), methods: catalog });
        // A chosen board's own size (a divider's height, a shelf's width) slides as every size does.
        const boardSize = mountBoardSizeFields({ dom, lifetime, model, history, geometry, commands, refresh: () => inspector.update(true) });
        inspectorPort.connect(createInspectorPresenter({ studioCtx: specOffered.studioCtx, dom, elements, camera, rendering, interactions, planner, shell, cameraState, interactionState,
            renderState, selectionState, shellState, geometry, resources, model, commands, sceneCommands, history,
            shapeInspector: { render() { shapeInspector.render(); sizeDrawing.render(); boardSize.render(); } },
            // A room part's fields and, for a wall or ceiling, its Size drawing: both follow undo and redo.
            ...(studioPanel ? { studioPanel } : {}), kitchenPanel,
            ...(room ? { roomFields: { render() { room.fields.render(); if (room.shape.active() && !room.shape.dragging()) room.shape.render(); } } } : {}),
            offer, startOf, allowAutoDesign: piece => features.on('auto-design', piece), allowSketch: sketchOn, allowStudio: studioOn,
            readyMade: createReadyMade({ offer: specOffered, features, track, snapshot: model.snapshot, person: () => model.scene,
                replace: replaceDesign, active: () => !lifetime.disposed, toast: message => shell.toast(message) }) }));
        plannerPort.connect(createPlannerPresenter({ catalogSource: catalog.source, studioCtx: known, dom, inspector, shell, plannerState, geometry, model, commands, plannerService, lifetime, track,
            allowAutoDesign: piece => features.on('auto-design', piece) }));
        shellPort.connect(createEditorShell({ dom, shellState, geometry, model, lifetime, elements }));
        // Make: the selected piece taken down to its parts, in the editor's own view, toolbar and panel. Its full drawing set
        // is the paid one (bound below).
        const closePanels = () => { shell.closeDD(); inspector.hidePop(); elements.app.classList.remove('props-open'); elements.app.classList.add('props-hidden'); };
        const pieceQuotes = createPieceQuotes(specOffered.studioCtx), priceEstimatesOn = features.on('price-estimates');
        const make = makeOn ? createMakeView(specOffered.studioCtx, { dom, lifetime, resources, camera, scene: () => model.scene,
            ...(drawingsOn ? { openDrawings: () => drawings?.open() } : {}), toast: message => shell.toast(message),
            offeredMethods: family => catalog.offeredMethods(family), setMethod: (id, family, method) => { const changed = makeCommands.setMethod(id, family, method); if (changed) rendering.build(); return changed; },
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
            studioCtx: catalog, offer, startOf,
            addPiece: size => inspector.addCabinet(false, 'regular', undefined, size) ? model.activeCabinet() : null,
            refresh: () => { rendering.build(); inspector.update(true); inspector.histUI(); }, closePanels }) : undefined;
        // What stands at another height, offered the person's once they have set it.
        const heightOffer = createHeightOffer({ model, studioCtx: specOffered.studioCtx, history, inspector, shell });
        mountEditorBindings({
            dom, picking, camera, rendering, interactions, inspector, planner, shell, cameraState, interactionState, renderState, selectionState,
            plannerState, shellState, geometry, resources, model, commands, sceneCommands, history, lifetime, elements,
            ...(room ? { room } : {}), kitchenArray, ...(make ? { make } : {}), ...(sketch ? { sketch } : {}),
            ...(drawingsOn ? { openDrawings: trigger => drawings?.open(trigger) } : {}), features, studioCtx: catalog, offer, studio, track, heights: heightOffer.offers });
        bindKitchenConstruction({ studioCtx: specOffered.studioCtx, dom, rendering, inspector, selectionState, model, sceneCommands, history, lifetime, limits: catalog.limits });
        bindShareMenu({ dom, shell, model, lifetime, shareLink: features.on('sharing') ? shareLink : undefined, track });
        bindLengthUnits({ dom, lifetime, redraw: () => { rendering.build(); inspector.update(true); rendering.redrawStudio(); } });
        const personSet = () => { rendering.build(); inspector.update(true); };
        bindPersonMenu({ dom, lifetime, current: () => model.scene, worktopFor: person => suitedWorktop(specOffered.studioCtx, person),
            setReach: value => { if (sceneCommands.setMaxReach(value)) personSet(); },
            setHeight: value => { if (sceneCommands.setPersonHeight(value)) { heightOffer.heightSet(); personSet(); } } });
        if (legalPages) bindLegalMenu({ dom, lifetime, closeMenu: () => shell.closeDD() });
        // Signing in, first in the menu; the coin balance and wallet, whose credits need an account.
        const account = features.on('account') && accountPlatform ? bindAccount({ dom, lifetime, platform: accountPlatform, closeMenu: () => shell.closeDD(), toast: message => shell.toast(message), track,
            legalPages }) : null;
        const credits = features.on('credits') && creditsPlatform ? bindCreditWallet({ dom, lifetime, platform: creditsPlatform,
            toast: message => shell.toast(message), closeMenu: () => shell.closeDD(),
            signIn: () => account?.open({ reason: 'credits' }), track, legalPages }) : null;
        const drawings = drawingsOn ? bindDrawingsViewer({ studioCtx: specOffered.studioCtx, dom, lifetime, scene: () => model.scene, closeMenu: () => shell.closeDD(), credits, track, producer: studio.name }) : null;
        // Insight: the engine's design check, prices, passport and change history; fixes go through the editor's commands.
        let currency = currencyForLanguage(dom.host.ownerDocument.documentElement.lang || navigator.language);
        const engine = createEngineService({ studioCtx: specOffered.studioCtx, currency: () => currency });
        /** A fix that moved or added pieces is drawn at once. */
        const shown = (done: boolean) => { if (done) inspector.update(true); return done; };
        const insight = designCheckOn ? bindInsightPanel({ dom, lifetime, scene: () => model.scene, engine, closeMenu: () => shell.closeDD(), toast: message => shell.toast(message),
            currency, setCurrency: next => { currency = next; }, priceEstimates: priceEstimatesOn,
            fix: action => applyFix(action, { scene: () => model.scene, select: id => { model.scene.activeWardrobe = id; inspector.update(false); },
                splitSelectedBay: () => commands.splitBay(), thickerShelves: (id, bay) => { const changed = makeCommands.thickerShelves(id, bay); if (changed) { rendering.build(); inspector.update(true); } return changed; },
                setConstruction: (id, change) => makeCommands.setConstruction(id, change),
                setBayWidths: widths => commands.setBayWidths(widths), setSliding: change => commands.setSlidingDoors(change), raiseItem: (bay, item, by) => commands.raiseItem(bay, item, by),
                resize: (axis, value) => shown(!!sceneCommands.setCabinetSize(axis, value, true)),
                moveOntoWorktop: id => shown(sceneCommands.moveOntoWorktop(id)), putCabinetUnder: id => shown(sceneCommands.putCabinetUnder(id)) }) }) : null;
        const { imageDesignSpecification } = createImageSpecifications({ studioCtx: specOffered.studioCtx });
        if (features.on('ai-images')) bindDesignImageViewer({ studioCtx: specOffered.studioCtx, dom, lifetime, credits,
            analytics: { track, summary: () => sceneSummary(model.scene) }, addFurniture: () => dom.$('#add-furniture-btn').click(), capture: () => experience.neutral(() => {
            const design = structuredClone(model.scene);
            if (!design.wardrobes.length) throw new DesignImageUserError('EMPTY_DESIGN');
            const specification = imageDesignSpecification(design);
            const references = createCaptureDesignReferences({ studioCtx: specOffered.studioCtx }).captureDesignReferences({
                renderer: resources.R, scene: resources.scene, document: dom.host.ownerDocument,
                groups: renderState.wardrobeGroups, ground: resources.ground, settling: renderState.settling,
                design,
            });
            return { specification, references };
        }) });
        function editWardrobe(size = false) {
            if (!model.scene.wardrobes.length) return;
            inspector.selectCabinet(model.scene.activeWardrobe);
            framing.frame();
            if (size) dom.$('#toolbar').querySelector<HTMLButtonElement>('[data-action="resize"]')?.click();
        }
        const onboarding = mountOnboarding({ dom, lifetime, offer, features, room, account, designId,
            spec: specOffered, studio, snapshot: model.snapshot, sketch: sketch?.openNew,
            replace: project => showDesign(project, history.checkpoint), toast: message => shell.toast(message) });
        const experience = createExperience({ studioCtx: specOffered.studioCtx }).mountExperience({ firstVisit: onboarding?.open, dom, lifetime, resources, renderState, cameraState, camera, scene: () => model.scene,
            editWardrobe, design: { preview: project => showDesign(project), replace: project => showDesign(project, history.checkpoint), snapshot: model.snapshot, restore: snapshot => showScene(snapshot, true) },
            ...(drawingsOn ? { drawings: () => drawings?.open() } : {}),
            ...(autoDesignOn ? { autoDesign: (cabinetId?: number) => { if (cabinetId !== undefined && model.select(cabinetId)) inspector.update(false); planner.openWizard(); } } : {}),
            welcome: features.on('welcome') && offer.offersKind('wardrobe'), moods: features.on('moods'), autoDesignOn, drawingsOn, closeMenu: () => shell.closeDD(), track, offer: specOffered, startingRoom, start: untouched });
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
        mountVisitCards({ dom, lifetime, track, cards, account, scene: () => model.scene, start: startStep, allowedSteps, reportedEdit,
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
            onboarding?.close();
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
            const next = createEditorMapper({ studioCtx: specOffered.studioCtx }).projectToScene(project, startingRoom) ?? createEditorModel(catalog, undefined, undefined, offer.firstKind, startingRoom).scene;
            checkpoint?.();
            showScene(JSON.stringify(next), !checkpoint);
            opened();
            checkInstallation();
        }
        function checkInstallation() {
            const notice = createFitNotices({ studioCtx: specOffered.studioCtx }).openedNotice(model.scene);
            if (notice) shell.toast(notice, undefined, 12000, true);
        }
        function showScene(snapshot: string, keepPanel = false) {
            model.restore(snapshot);
            renderState.frontMotion.reset();
            selectionState.room = null;
            selectionState.pendingStudioAction = null;
            if (!keepPanel) { inspector.hidePop(); inspector.clearFocus(); }
            inspector.update(true);
            inspector.histUI();
            // A design opened is shown in place at once: nothing flies to it.
            if (cameraPerspective === 'front') camera.frameFront({ instant: true });
            else camera.frameScene({ instant: true });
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
