/** Explicit dependencies consumed by this module. */
export interface MountEditorBindingsPorts {
readonly dom: ReturnType<typeof import('./editor-dom.js').createEditorDom>;
readonly picking: Readonly<ReturnType<typeof import('./scene-picking.js').createScenePicking>>;
readonly camera: Readonly<ReturnType<typeof import('../viewport/camera-controller.js').createCameraController>>;
readonly rendering: Readonly<ReturnType<typeof import('../viewport/cabinet-renderer.js').createCabinetRenderer>>;
readonly interactions: Readonly<ReturnType<typeof import('./editor-gestures.js').createEditorGestures>>;
readonly inspector: Readonly<ReturnType<typeof import('./inspector-presenter.js').createInspectorPresenter>>;
readonly planner: Readonly<ReturnType<typeof import('./planner-presenter.js').createPlannerPresenter>>;
readonly shell: Readonly<ReturnType<typeof import('./editor-shell.js').createEditorShell>>;
readonly cameraState: ReturnType<typeof import('../viewport/camera-state.js').createCameraState>;
readonly interactionState: ReturnType<typeof import('./interaction-state.js').createInteractionState>;
readonly renderState: ReturnType<typeof import('../viewport/render-state.js').createRenderState>;
readonly selectionState: ReturnType<typeof import('./selection-state.js').createSelectionState>;
readonly plannerState: ReturnType<typeof import('./planner-state.js').createPlannerState>;
readonly shellState: Pick<ReturnType<typeof import('./shell-state.js').createShellState>, 'G'>;
readonly geometry: Readonly<ReturnType<typeof import('../../domain/geometry/wardrobe-geometry.js').createWardrobeGeometry>>;
readonly resources: ReturnType<typeof import('../viewport/viewport-resources.js').createViewportResources>;
readonly model: ReturnType<typeof import('../../application/projects/editor-model.js').createEditorModel>;
readonly commands: Readonly<ReturnType<typeof import('../../application/commands/design-commands.js').createDesignCommands>>;
readonly sceneCommands: Readonly<ReturnType<typeof import('../../application/commands/scene-commands.js').createSceneCommands>>;
readonly history: Readonly<ReturnType<typeof import('../../application/history/scene-history.js').createSceneHistory>>;
readonly lifetime: Readonly<ReturnType<typeof import('../viewport/editor-lifetime.js').createEditorLifetime>>;
readonly elements: ReturnType<typeof import('./editor-dom.js').getEditorElements>;
/** The room editor and its Size fields, for the contextual toolbar. */
readonly room?: Pick<ReturnType<typeof import('./room-wiring').createRoomWiring>, 'editor' | 'fields' | 'surface' | 'resizePanel' | 'actOnWall' | 'paintPanel' | 'openShape'> | null;
/** Make: the selected piece taken down to its parts, opened from its toolbar. */
readonly make?: Readonly<Pick<ReturnType<typeof import('../make/make-view').createMakeView>, 'open' | 'act' | 'pick' | 'active'>> | null;
/** Show the existing technical drawings viewer from a toolbar control. */
readonly openDrawings?: ((trigger?: HTMLElement) => void) | undefined;
/** Sketch: the selected piece redrawn from the front (its Sketch tool). */
readonly sketch?: Readonly<Pick<ReturnType<typeof import('../sketch/sketch-wiring').createSketchWiring>, 'openRedraw'>> | null;
/** Pull-to-array on a selected kitchen unit, for the canvas bindings and Escape. */
readonly kitchenArray?: ReturnType<typeof import('./kitchen-array-gesture').createKitchenArrayGesture>;
readonly features: import('../../domain/features/feature-on').FeaturesPort;
readonly studioCtx: import('../../domain/catalog/studio-context').StudioContext;
/** What the business offers: the toolbar's new opens Add furniture for a kind it no longer offers, and a fitting's type changes only to an offered one. */
readonly offer: import('../../domain/furniture/furniture-offer').FurnitureOffer;
readonly studio: import('../../domain/catalog/business-profile').StudioSettings;
/** What stands at another height than suits the person who has just set theirs, or its own user (height-offer.ts). */
readonly heights: Pick<ReturnType<typeof import('./height-offer').createHeightOffer>, 'offers' | 'userSet'>;
/** What the last edit left uncomfortable on the chosen piece, offered over the toolbar (comfort-offer.ts). */
readonly comfort: ReturnType<typeof import('./comfort-offer').createComfortOffer>['offers'];
/** What the prices beside the quality levels are in; undefined where a studio shows none. */
readonly currency: () => import('../../domain/credits/credit-catalog').CreditCurrency | undefined;
/** Product analytics: a tool of the toolbar used, a suggestion taken or closed, a piece fitted (analytics-events.ts). */
readonly track?: ((event: 'tool_used', properties: { tool: string; part: string; from: 'bar' | 'more' | 'suggestion' }) => void)
  & ((event: 'next_step_suggested', properties: { step: string; outcome: 'taken' | 'closed' }) => void)
  & NonNullable<import('./wall-strip-fields.ports').BindWallStripPorts['track']>;
}
