import type { StudioContext } from '../../../domain/catalog/studio-context';
/** Explicit dependencies consumed by ./canvas.js. */
/** The room editor's surface drags: the selected wall, opening or ceiling, grabbed on the model. */
type RoomSurface = Readonly<Pick<ReturnType<typeof import('../room-wiring').createRoomWiring>['surface'], 'grab' | 'move' | 'end' | 'dragging'>>;
/** Pull-to-array on a selected kitchen unit: a long press on it, then a slide, pulls out copies. */
/** The camera under the fingers: a pinch zooms about the point between them; a drag near the edge moves the view on. */
type DoorMode = ReturnType<typeof import('../door-mode').createDoorMode>;
type TouchCamera = Readonly<Pick<ReturnType<typeof import('../touch-camera').createTouchCamera>, 'pinch' | 'turn' | 'release' | 'followEdge' | 'stopFollowing'>>;
type KitchenArray = Readonly<Pick<ReturnType<typeof import('../kitchen-array-gesture').createKitchenArrayGesture>, 'active' | 'move' | 'end' | 'holdStart' | 'holdMoved' | 'holdCancel'>>;


export interface ObserveViewportSizePorts {
readonly dom: ReturnType<typeof import('../editor-dom.js').createEditorDom>;
readonly camera: Readonly<Pick<ReturnType<typeof import('../../viewport/camera-controller.js').createCameraController>, 'resize'>>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../viewport/editor-lifetime.js').createEditorLifetime>, 'observe'>>;
}

export interface BindCanvasPointerdownPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
readonly dom: ReturnType<typeof import('../editor-dom.js').createEditorDom>;
readonly touch: TouchCamera;
readonly camera: Readonly<Pick<ReturnType<typeof import('../../viewport/camera-controller.js').createCameraController>, 'camRelease' | 'panBy'>>;
readonly interactions: Readonly<Pick<ReturnType<typeof import('../editor-gestures.js').createEditorGestures>, 'beginDividerDrag' | 'beginItemEdgeResize' | 'beginWardrobeDrag' | 'cancelMovement' | 'finishDividerDrag' | 'finishRotation' | 'finishWardrobeDrag'>>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('../inspector-presenter.js').createInspectorPresenter>, 'inside' | 'selectCabinet' | 'update'>>;
readonly picking: Readonly<Pick<ReturnType<typeof import('../scene-picking.js').createScenePicking>, 'cast' | 'frontPoint' | 'frontBlocks' | 'pieceAt'>>;
readonly geometry: Readonly<Pick<ReturnType<typeof import('../../../domain/geometry/wardrobe-geometry.js').createWardrobeGeometry>, 'itemGeom'>>;
readonly interactionState: Pick<ReturnType<typeof import('../interaction-state.js').createInteractionState>, 'dividerGesture' | 'drag' | 'moved' | 'pd' | 'ptrs' | 'rotationClick' | 'rotationGesture' | 'sx' | 'sy' | 'wardrobeGesture' | 'panGesture'>;
readonly renderState: Pick<ReturnType<typeof import('../../viewport/render-state.js').createRenderState>, 'allHits' | 'ihits' | 'buildStamp' | 'itemEdgeHandles'>;
readonly selectionState: Pick<ReturnType<typeof import('../selection-state.js').createSelectionState>, 'board' | 'deep' | 'focusOn' | 'pillOn' | 'shapeEditing'>;
readonly resources: Pick<ReturnType<typeof import('../../viewport/viewport-resources.js').createViewportResources>, 'cv'>;
readonly model: Pick<ReturnType<typeof import('../../../application/projects/editor-model.js').createEditorModel>, 'activeCabinet' | 'scene'>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
readonly room?: RoomSurface;
readonly kitchenArray?: KitchenArray;
/** Make, while it is open: nothing is dragged, and a tap picks one of its parts. */
readonly make?: Readonly<Pick<ReturnType<typeof import('../../make/make-view').createMakeView>, 'active' | 'pick'>>;
/** Picking pieces for a finish (piece-picker.ts): nothing is dragged, and a tap picks the piece under it. */
readonly picker?: Readonly<Pick<ReturnType<typeof import('../piece-picker').createPiecePicker>, 'active' | 'tap'>>;
/** Placing doors (door-mode.ts): a press on the piece's front drags over its spaces; a tap off it ends placing. */
readonly doors?: Readonly<Pick<DoorMode, 'grab' | 'dragging' | 'move' | 'end' | 'cancel' | 'tapOff'>>;
/** Measure (measure-tool.ts): a press on a surface starts a measure, the drag draws it, letting go keeps it. */
readonly measure?: { grab(event: PointerEvent): boolean; dragging(): boolean; move(event: PointerEvent): void; end(): void; cancel(): void } | undefined;
}

export interface BindCanvasPointermovePorts {
readonly dom: ReturnType<typeof import('../editor-dom.js').createEditorDom>;
readonly touch: TouchCamera;
readonly camera: Readonly<Pick<ReturnType<typeof import('../../viewport/camera-controller.js').createCameraController>, 'camRelease' | 'panBy'>>;
readonly rendering: Readonly<Pick<ReturnType<typeof import('../../viewport/cabinet-renderer.js').createCabinetRenderer>, 'clearSettling'>>;
readonly interactions: Readonly<Pick<ReturnType<typeof import('../editor-gestures.js').createEditorGestures>, 'hover' | 'moveDividerDrag' | 'moveWardrobeFromPointer' | 'previewAt' | 'rotateFromPointer'>>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('../inspector-presenter.js').createInspectorPresenter>, 'hidePop'>>;
readonly cameraState: Pick<ReturnType<typeof import('../../viewport/camera-state.js').createCameraState>, 'az' | 'dist' | 'el' | 'tgt' | 'tgtY' | 'vs' | 'vsT' | 'vz' | 'vzT'>;
readonly interactionState: Pick<ReturnType<typeof import('../interaction-state.js').createInteractionState>, 'dividerGesture' | 'drag' | 'moveMode' | 'moved' | 'panelWasOpen' | 'pd' | 'ptrs' | 'rotationGesture' | 'sx' | 'sy' | 'wardrobeGesture' | 'panGesture'>;
readonly resources: Pick<ReturnType<typeof import('../../viewport/viewport-resources.js').createViewportResources>, 'cv'>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
readonly room?: RoomSurface;
readonly kitchenArray?: KitchenArray;
/** Make, while it is open: nothing is dragged, and a tap picks one of its parts. */
readonly make?: Readonly<Pick<ReturnType<typeof import('../../make/make-view').createMakeView>, 'active' | 'pick'>>;
/** Picking pieces for a finish (piece-picker.ts): nothing is dragged, and a tap picks the piece under it. */
readonly picker?: Readonly<Pick<ReturnType<typeof import('../piece-picker').createPiecePicker>, 'active' | 'tap'>>;
/** Placing doors (door-mode.ts): a press on the piece's front drags over its spaces; a tap off it ends placing. */
readonly doors?: Readonly<Pick<DoorMode, 'grab' | 'dragging' | 'move' | 'end' | 'cancel' | 'tapOff'>>;
/** Measure (measure-tool.ts): a press on a surface starts a measure, the drag draws it, letting go keeps it. */
readonly measure?: { grab(event: PointerEvent): boolean; dragging(): boolean; move(event: PointerEvent): void; end(): void; cancel(): void } | undefined;
}

export interface BindCanvasPointerupPorts {
readonly dom: ReturnType<typeof import('../editor-dom.js').createEditorDom>;
readonly touch: TouchCamera;
readonly interactions: Readonly<Pick<ReturnType<typeof import('../editor-gestures.js').createEditorGestures>, 'cancelMovement' | 'commitItemMove' | 'finishDividerDrag' | 'finishWardrobeDrag' | 'hover' | 'pick' | 'previewAt'>>;
readonly shell: Readonly<Pick<ReturnType<typeof import('../editor-shell.js').createEditorShell>, 'toast'>>;
readonly interactionState: Pick<ReturnType<typeof import('../interaction-state.js').createInteractionState>, 'dividerGesture' | 'drag' | 'moveMode' | 'moved' | 'previewPlan' | 'ptrs' | 'rotationClick' | 'wardrobeGesture' | 'panGesture'>;
readonly resources: Pick<ReturnType<typeof import('../../viewport/viewport-resources.js').createViewportResources>, 'cv'>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
readonly room?: RoomSurface;
readonly kitchenArray?: KitchenArray;
/** Make, while it is open: nothing is dragged, and a tap picks one of its parts. */
readonly make?: Readonly<Pick<ReturnType<typeof import('../../make/make-view').createMakeView>, 'active' | 'pick'>>;
/** Picking pieces for a finish (piece-picker.ts): nothing is dragged, and a tap picks the piece under it. */
readonly picker?: Readonly<Pick<ReturnType<typeof import('../piece-picker').createPiecePicker>, 'active' | 'tap'>>;
/** Placing doors (door-mode.ts): a press on the piece's front drags over its spaces; a tap off it ends placing. */
readonly doors?: Readonly<Pick<DoorMode, 'grab' | 'dragging' | 'move' | 'end' | 'cancel' | 'tapOff'>>;
/** Measure (measure-tool.ts): a press on a surface starts a measure, the drag draws it, letting go keeps it. */
readonly measure?: { grab(event: PointerEvent): boolean; dragging(): boolean; move(event: PointerEvent): void; end(): void; cancel(): void } | undefined;
}

export interface BindCanvasPointercancelPorts {
readonly dom: ReturnType<typeof import('../editor-dom.js').createEditorDom>;
readonly touch: TouchCamera;
readonly interactions: Readonly<Pick<ReturnType<typeof import('../editor-gestures.js').createEditorGestures>, 'cancelMovement' | 'finishDividerDrag' | 'finishRotation' | 'finishWardrobeDrag'>>;
readonly interactionState: Pick<ReturnType<typeof import('../interaction-state.js').createInteractionState>, 'dividerGesture' | 'moved' | 'ptrs' | 'rotationClick' | 'rotationGesture' | 'wardrobeGesture' | 'panGesture'>;
readonly resources: Pick<ReturnType<typeof import('../../viewport/viewport-resources.js').createViewportResources>, 'cv'>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
readonly room?: RoomSurface;
readonly kitchenArray?: KitchenArray;
readonly doors?: Readonly<Pick<DoorMode, 'cancel'>>;
/** Measure (measure-tool.ts): a measure being drawn is dropped. */
readonly measure?: { cancel(): void } | undefined;
}

export interface BindCanvasLostpointercapturePorts extends BindCanvasPointercancelPorts {}

export interface BindCanvasGestureBlurPorts extends BindCanvasPointercancelPorts {}

export interface BindCanvasWheelPorts {
readonly dom: ReturnType<typeof import('../editor-dom.js').createEditorDom>;
readonly camera: Readonly<Pick<ReturnType<typeof import('../../viewport/camera-controller.js').createCameraController>, 'cameraZoom'>>;
readonly interactions: Readonly<Pick<ReturnType<typeof import('../editor-gestures.js').createEditorGestures>, 'cancelMovement'>>;
readonly interactionState: Pick<ReturnType<typeof import('../interaction-state.js').createInteractionState>, 'dividerGesture' | 'drag' | 'itemEdgeGesture' | 'rotationGesture' | 'wardrobeGesture'>;
readonly resources: Pick<ReturnType<typeof import('../../viewport/viewport-resources.js').createViewportResources>, 'cv'>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
}

export interface BindCanvasPointerleavePorts {
readonly dom: ReturnType<typeof import('../editor-dom.js').createEditorDom>;
readonly renderState: Pick<ReturnType<typeof import('../../viewport/render-state.js').createRenderState>, 'ihits' | 'outs'>;
readonly resources: Pick<ReturnType<typeof import('../../viewport/viewport-resources.js').createViewportResources>, 'cv'>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
}

export interface BindCanvasGestureEscapePorts extends BindCanvasPointercancelPorts {}
