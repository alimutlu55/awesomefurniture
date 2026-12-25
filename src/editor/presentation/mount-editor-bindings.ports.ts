/** Explicit dependencies consumed by this module. */
export interface MountEditorBindingsPorts {
readonly dom: ReturnType<typeof import('../../kit/presentation/editor-dom.js').createEditorDom>;
readonly picking: Readonly<ReturnType<typeof import('../../view-3d/presentation/scene-picking.js').createScenePicking>>;
readonly camera: Readonly<ReturnType<typeof import('../../view-3d/presentation/camera-controller.js').createCameraController>>;
readonly rendering: Readonly<ReturnType<typeof import('../../view-3d/presentation/cabinet-renderer.js').createCabinetRenderer>>;
readonly interactions: Readonly<ReturnType<typeof import('./editor-gestures.js').createEditorGestures>>;
readonly inspector: Readonly<ReturnType<typeof import('./inspector-presenter.js').createInspectorPresenter>>;
readonly planner: Readonly<ReturnType<typeof import('./planner-presenter.js').createPlannerPresenter>>;
readonly shell: Readonly<ReturnType<typeof import('./editor-shell.js').createEditorShell>>;
readonly cameraState: ReturnType<typeof import('../../view-3d/presentation/camera-state.js').createCameraState>;
readonly interactionState: ReturnType<typeof import('../../editing/presentation/interaction-state.js').createInteractionState>;
readonly renderState: ReturnType<typeof import('../../view-3d/presentation/render-state.js').createRenderState>;
readonly changes: import('../../editing/application/changes').Changes;
readonly redraws: import('../../editing/application/redraws').Redraws;
readonly itemMenus: ReturnType<typeof import('./item-menus.js').createItemMenus>;
readonly selectionState: import('../../editing/application/selection').Selection;
readonly plannerState: ReturnType<typeof import('../../editing/presentation/planner-state.js').createPlannerState>;
readonly shellState: Pick<ReturnType<typeof import('../../editing/presentation/shell-state.js').createShellState>, 'G'>;
readonly geometry: Readonly<ReturnType<typeof import('../../furniture/domain/geometry/wardrobe-geometry.js').createWardrobeGeometry>>;
readonly resources: ReturnType<typeof import('../../view-3d/presentation/viewport-resources.js').createViewportResources>;
readonly model: import('../../editing/application/projects/editor-model.js').EditorModel;
readonly commands: Readonly<ReturnType<typeof import('../../planner/application/commands/design-commands.js').createDesignCommands>>;
/** Every command of one piece, whichever it is: for a choice that goes to several. */
readonly commandsOf: (piece: import('../../editing/application/projects/editor-scene').EditorCabinet) => ReturnType<typeof import('../../planner/application/commands/design-commands.js').createDesignCommands>;
readonly sceneCommands: Readonly<ReturnType<typeof import('../../layout/application/commands/scene-commands.js').createSceneCommands>>;
readonly history: Readonly<import('../../editing/application/history/design-edits').DesignHistory>;
readonly lifetime: Readonly<ReturnType<typeof import('../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>>;
readonly elements: ReturnType<typeof import('../../kit/presentation/editor-dom.js').getEditorElements>;
/** The room editor and its panel, for the contextual toolbar. */
readonly room?: Pick<ReturnType<typeof import('./room-wiring').createRoomWiring>, 'editor' | 'surface' | 'resizePanel' | 'paints' | 'actOnWall' | 'openShape'> | null;
/** Make: the selected piece taken down to its parts, opened from its toolbar. */
readonly make?: Readonly<Pick<ReturnType<typeof import('../../documents/presentation/make/make-view').createMakeView>, 'open' | 'act' | 'pick' | 'active'>> | null;
/** What a tool opens of what the workshop needs (drawings-page.ts); a business without it has no such tool here. */
readonly workshop: import('./drawings-page').Workshop;
/** What the design check says of the design as it is now (check-watch.ts). */
readonly checked: Pick<import('./check-watch').CheckWatch, 'toFix' | 'faulty' | 'parts' | 'listen'>;
/** Sketch: the selected piece redrawn from the front (its Sketch tool). */
readonly sketch?: Readonly<Pick<ReturnType<typeof import('../../ideas/presentation/sketch/sketch-wiring').createSketchWiring>, 'openRedraw'>> | null;
/** Pull-to-array on a selected kitchen unit, for the canvas bindings and Escape. */
readonly kitchenArray?: ReturnType<typeof import('../../layout/presentation/kitchen-array-gesture').createKitchenArrayGesture>;
readonly features: import('../../setup/domain/features/feature-on').FeaturesPort;
readonly studioCtx: import('../../catalogue/domain/studio-context').StudioContext;
/** What the business offers: the toolbar's new opens Add furniture for a kind it no longer offers, and a fitting's type changes only to an offered one. */
readonly offer: import('../../furniture/domain/furniture-offer').FurnitureOffer;
readonly studio: import('../../setup/domain/business-profile').StudioSettings;
/** Product analytics: a tool of the toolbar used, a suggestion taken or closed, a piece fitted (analytics-events.ts). */
readonly track?: ((event: 'tool_used', properties: { tool: string; part: string; from: 'bar' | 'more' | 'suggestion' }) => void)
  & ((event: 'next_step_suggested', properties: { step: string; outcome: 'taken' | 'closed' }) => void)
  & NonNullable<import('../../layout/presentation/fit-to-room-fields.ports').BindFitToRoomPorts['track']>;
}
