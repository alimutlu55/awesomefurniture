import type { StudioContext } from '../../catalogue/domain/studio-context';
/** Explicit dependencies consumed by this module. */
export interface CreateInspectorPresenterPorts {
  /** The studio's items, by id, which the lookups read; the resizes the Size panel probes keep to its catalog (B78). */
  readonly studioCtx: StudioContext;
readonly dom: ReturnType<typeof import('../../kit/presentation/editor-dom.js').createEditorDom>;
readonly elements: Pick<ReturnType<typeof import('../../kit/presentation/editor-dom.js').getEditorElements>, 'app'>;
readonly camera: Readonly<Pick<ReturnType<typeof import('../../view-3d/presentation/camera-controller.js').createCameraController>, 'baseShift' | 'camRelease'>>;
readonly rendering: Readonly<Pick<ReturnType<typeof import('../../view-3d/presentation/cabinet-renderer.js').createCabinetRenderer>, 'build' | 'positionLabels' | 'refreshDividerVisual'>>;
readonly interactions: Readonly<Pick<ReturnType<typeof import('./editor-gestures.js').createEditorGestures>, 'armMovement' | 'cancelMovement' | 'finishItemEdgeResize' | 'finishRotation' | 'finishWardrobeDrag'>>;
readonly planner: Readonly<Pick<ReturnType<typeof import('./planner-presenter.js').createPlannerPresenter>, 'planUI' | 'kitchenSpecs'>>;
readonly shell: Readonly<Pick<ReturnType<typeof import('./editor-shell.js').createEditorShell>, 'Q' | 'check' | 'toast'>>;
readonly cameraState: Pick<ReturnType<typeof import('../../view-3d/presentation/camera-state.js').createCameraState>, 'vs' | 'vsT' | 'vz' | 'vzT' | 'tgt'>;
readonly interactionState: Pick<ReturnType<typeof import('../../editing/presentation/interaction-state.js').createInteractionState>, 'dividerGesture' | 'drag' | 'itemEdgeGesture' | 'moveMode' | 'ptrs' | 'rotationGesture' | 'wardrobeGesture'>;
readonly renderState: Pick<ReturnType<typeof import('../../view-3d/presentation/render-state.js').createRenderState>, 'Gr' | 'buildStamp' | 'overlayHeld' | 'frontMotion'>;
readonly selectionState: Pick<ReturnType<typeof import('../../editing/presentation/selection-state.js').createSelectionState>, 'addKey' | 'board' | 'ctxMenu' | 'deep' | 'focusOn' | 'itemBar' | 'itemBarCache' | 'itemTypeMenu' | 'pillOn' | 'popMin' | 'responsivePanel' | 'showDimensions' | 'shapeEditing' | 'editingSize' | 'room' | 'viewMode' | 'pendingStudioAction'>;
readonly shellState: Pick<ReturnType<typeof import('../../editing/presentation/shell-state.js').createShellState>, 'G'>;
readonly geometry: Readonly<Pick<ReturnType<typeof import('../../furniture/domain/geometry/wardrobe-geometry.js').createWardrobeGeometry>, 'interiorFloor' | 'boardFit' | 'currentLayout' | 'computeLayout' | 'boardCopy' | 'dividerMeasurements' | 'dividerRect' | 'fittingCopy' | 'edgeGap' | 'effectiveMax' | 'effectiveMin' | 'fitShortfall' | 'free' | 'ih' | 'itemEdgeSize' | 'itemFeasible' | 'itemFreeAbove' | 'itemGeom' | 'itemMeasurements' | 'itemMinW' | 'itemYBounds' | 'maxN' | 'planCfg' | 'planItemMove' | 'plannerConfig' | 'resizeObstacles' | 'sectionDividers' | 'spaceAt' | 'sectionSpaceMeasurements' | 'spaceSpan' | 'stats' | 'usualHeight' | 'widthEdgeFor' | 'widths'>>;
readonly resources: Pick<ReturnType<typeof import('../../view-3d/presentation/viewport-resources.js').createViewportResources>, 'cam' | 'cv'>;
readonly model: Pick<import('../../editing/application/projects/editor-model.js').EditorModel, 'choose' | 'activeCabinet' | 'scene' | 'select' | 'snapshot'>;
readonly commands: Readonly<Pick<ReturnType<typeof import('../../planner/application/commands/design-commands.js').createDesignCommands>, 'deleteItem' | 'removeShelfBoard' | 'duplicateItem' | 'normalizeSelection' | 'setDividerClearance' | 'setItemClearance'>>;
readonly sceneCommands: Readonly<Pick<ReturnType<typeof import('../../layout/application/commands/scene-commands.js').createSceneCommands>, 'addCabinet' | 'setCabinetPose' | 'fillableSpace' | 'fillOffer'>>;
readonly history: Readonly<Pick<ReturnType<typeof import('../../editing/application/history/scene-history.js').createSceneHistory>, 'checkpoint' | 'redo' | 'redoCount' | 'undo' | 'undoCount'>>;
/** What tells that the design changed, or what is chosen in it (design-edits.ts). */
readonly changes: import('../../editing/application/changes').Changes;
readonly shapeInspector: Readonly<Pick<ReturnType<typeof import('../../furniture/presentation/shape-inspector').createShapeInspector>, 'render'>>;
readonly studioPanel?: Readonly<Pick<ReturnType<typeof import('../../layout/presentation/studio-panel').createStudioPanel>, 'render' | 'products'>> | null;
readonly kitchenPanel?: Readonly<Pick<ReturnType<typeof import('../../furniture/presentation/kitchen-panel').createKitchenPanel>, 'render' | 'products'>>;
readonly roomPanels?: { render(): void } | null;
/** What the business offers for a new piece and what goes in one: the Add sheet, Add item and a fitting's type menu draw only that (furniture-offer.ts). */
readonly offer: import('../../furniture/domain/furniture-offer').FurnitureOffer;
/** The size a new storage piece starts at under the business, for the Add sheet's cards (`storagePieceSize`). */
readonly startOf: import('../../furniture/presentation/piece-preset-art').PresetStartOf;
readonly allowAutoDesign?: (piece: import('../../setup/domain/features/feature-registry').FeaturePiece) => boolean;
readonly allowSketch?: boolean;
readonly allowStudio?: boolean;
/** Ready-made furniture and rooms in Add furniture; absent where both features are off. */
readonly readyMade?: import('./furniture-catalog').ReadyMadeCards | undefined;
}
