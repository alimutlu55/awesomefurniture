import type { StudioContext } from '../../domain/catalog/studio-context';
/** Explicit dependencies consumed by this module. */
export interface CreateInspectorPresenterPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
readonly dom: ReturnType<typeof import('./editor-dom.js').createEditorDom>;
readonly elements: Pick<ReturnType<typeof import('./editor-dom.js').getEditorElements>, 'app'>;
readonly camera: Readonly<Pick<ReturnType<typeof import('../viewport/camera-controller.js').createCameraController>, 'baseShift' | 'camRelease'>>;
readonly rendering: Readonly<Pick<ReturnType<typeof import('../viewport/cabinet-renderer.js').createCabinetRenderer>, 'build' | 'positionLabels' | 'refreshDividerVisual'>>;
readonly interactions: Readonly<Pick<ReturnType<typeof import('./editor-gestures.js').createEditorGestures>, 'armMovement' | 'cancelMovement' | 'finishItemEdgeResize' | 'finishRotation' | 'finishWardrobeDrag'>>;
readonly planner: Readonly<Pick<ReturnType<typeof import('./planner-presenter.js').createPlannerPresenter>, 'planUI' | 'kitchenSpecs'>>;
readonly shell: Readonly<Pick<ReturnType<typeof import('./editor-shell.js').createEditorShell>, 'Q' | 'check' | 'toast'>>;
readonly cameraState: Pick<ReturnType<typeof import('../viewport/camera-state.js').createCameraState>, 'vs' | 'vsT' | 'vz' | 'vzT' | 'tgt'>;
readonly interactionState: Pick<ReturnType<typeof import('./interaction-state.js').createInteractionState>, 'dividerGesture' | 'drag' | 'itemEdgeGesture' | 'moveMode' | 'ptrs' | 'rotationGesture' | 'wardrobeGesture'>;
readonly renderState: Pick<ReturnType<typeof import('../viewport/render-state.js').createRenderState>, 'Gr' | 'buildStamp' | 'overlayHeld' | 'frontMotion'>;
readonly selectionState: Pick<ReturnType<typeof import('./selection-state.js').createSelectionState>, 'addKey' | 'board' | 'ctxMenu' | 'deep' | 'focusOn' | 'itemBar' | 'itemBarCache' | 'itemTypeMenu' | 'pillOn' | 'popMin' | 'responsivePanel' | 'showDimensions' | 'shapeEditing' | 'editingSize' | 'room' | 'viewMode' | 'pendingStudioAction'>;
readonly shellState: Pick<ReturnType<typeof import('./shell-state.js').createShellState>, 'G'>;
readonly geometry: Readonly<Pick<ReturnType<typeof import('../../domain/geometry/wardrobe-geometry.js').createWardrobeGeometry>, 'interiorFloor' | 'boardFit' | 'currentLayout' | 'computeLayout' | 'boardCopy' | 'dividerMeasurements' | 'dividerRect' | 'fittingCopy' | 'edgeGap' | 'effectiveMax' | 'effectiveMin' | 'fitShortfall' | 'free' | 'ih' | 'itemEdgeSize' | 'itemFeasible' | 'itemFreeAbove' | 'itemGeom' | 'itemMeasurements' | 'itemMinW' | 'itemYBounds' | 'maxN' | 'planCfg' | 'planItemMove' | 'plannerConfig' | 'resizeObstacles' | 'sectionDividers' | 'chosenSpace' | 'sectionSpaceMeasurements' | 'spaceSpan' | 'stats' | 'usualHeight' | 'widthEdgeFor' | 'widths'>>;
readonly resources: Pick<ReturnType<typeof import('../viewport/viewport-resources.js').createViewportResources>, 'cam' | 'cv'>;
readonly model: Pick<ReturnType<typeof import('../../application/projects/editor-model.js').createEditorModel>, 'activeCabinet' | 'scene' | 'select' | 'snapshot'>;
readonly commands: Readonly<Pick<ReturnType<typeof import('../../application/commands/design-commands.js').createDesignCommands>, 'deleteItem' | 'removeShelfBoard' | 'duplicateItem' | 'normalizeSelection' | 'setDividerClearance' | 'setItemClearance'>>;
readonly sceneCommands: Readonly<Pick<ReturnType<typeof import('../../application/commands/scene-commands.js').createSceneCommands>, 'addCabinet' | 'setCabinetPose' | 'fillableSpace' | 'fillOffer'>>;
readonly history: Readonly<Pick<ReturnType<typeof import('../../application/history/scene-history.js').createSceneHistory>, 'checkpoint' | 'redo' | 'redoCount' | 'undo' | 'undoCount'>>;
readonly shapeInspector: Readonly<Pick<ReturnType<typeof import('./shape-inspector').createShapeInspector>, 'render'>>;
readonly studioPanel?: Readonly<Pick<ReturnType<typeof import('./studio-panel').createStudioPanel>, 'render' | 'products'>> | null;
readonly kitchenPanel?: Readonly<Pick<ReturnType<typeof import('./kitchen-panel').createKitchenPanel>, 'render' | 'products'>>;
readonly roomFields?: { render(): void } | null;
/** What the business offers for a new piece and what goes in one: the Add sheet, Add item and a fitting's type menu draw only that (furniture-offer.ts). */
readonly offer: import('../../domain/furniture/furniture-offer').FurnitureOffer;
/** The size a new storage piece starts at under the business, for the Add sheet's cards (`storagePieceSize`). */
readonly startOf: import('./piece-preset-art').PresetStartOf;
/** The business's catalog, which the Size panel's probed resizes keep to (B78). */
readonly studioCtx: import('../../domain/catalog/studio-context').StudioContext;
readonly allowAutoDesign?: (piece: import('../../domain/features/feature-registry').FeaturePiece) => boolean;
readonly allowSketch?: boolean;
readonly allowStudio?: boolean;
/** Ready-made furniture and rooms in Add furniture; absent where both features are off. */
readonly readyMade?: import('./furniture-catalog').ReadyMadeCards | undefined;
}
