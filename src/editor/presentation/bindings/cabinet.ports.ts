/** Explicit dependencies consumed by ./cabinet.js. */
export interface BindCabinetDimensionsPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly changes: Pick<import('../../../editing/application/changes').Changes, 'together'>;
readonly selectionState: Pick<import('../../../editing/application/selection').Selection, 'change' | 'toFurniture'>;
readonly model: Pick<import('../../../editing/application/projects/editor-model.js').EditorModel, 'activeCabinet' | 'snapshot' | 'restore' | 'scene'>;
readonly history: Pick<import('../../../editing/application/history/design-edits').DesignHistory, 'begin'>;
readonly sceneCommands: Readonly<Pick<ReturnType<typeof import('../../../layout/application/commands/scene-commands.js').createSceneCommands>, 'setCabinetSize' | 'setCabinetPose' | 'previewTranslation' | 'fillSpace' | 'setKitchenConstruction'>>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
/** The business's catalog, which the size sliders' resizes keep to (B78). */
readonly studioCtx: import('../../../catalogue/domain/studio-context').StudioContext;
}

export interface BindFinishSwatchesPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly commands: Readonly<Pick<ReturnType<typeof import('../../../planner/application/commands/design-commands.js').createDesignCommands>, 'setDecor' | 'finishCabinet' | 'setOwnDecor' | 'setLinkedDecors' | 'setHandleFinish' | 'setHandle' | 'setAccessoryFinish' | 'applyDesignerPalette' | 'setFrontStyle' | 'setFrontOverlay' | 'setFrontReveal' | 'setDrawerSizing' | 'setDrawerFronts' | 'makeDoorsEqual' | 'setSlidingDoors' | 'setSlidingLeafDecor' | 'setSlidingPanels' | 'setSlidingPanelDecor' | 'applyRemedy' | 'deepenForSliding'>>;
/** Select in the panels paints the pieces picked (piece-picker.ts). */
readonly sceneCommands: Readonly<Pick<ReturnType<typeof import('../../../layout/application/commands/scene-commands.js').createSceneCommands>, 'paintSomePieces'>>;
readonly model: Pick<import('../../../editing/application/projects/editor-model.js').EditorModel, 'scene'>;
/** The pieces a choice goes to when it is not the selected one's alone (editor-tools.ts); null: the selected piece. */
scope(): readonly number[] | null;
readonly picking: Readonly<Pick<ReturnType<typeof import('../../../view-3d/presentation/scene-picking.js').createScenePicking>, 'pieceAt' | 'pieceScreen'>>;
readonly followers: import('../../../kit/presentation/view-followers').ViewFollowers;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen' | 'cleanup'>>;
readonly studioCtx?: import('../../../catalogue/domain/studio-context').StudioContext;
/** Opens the Finish panel, from Fronts: the finishes a door style is made in. */
openFinish(): void;
}

export interface BindDoorChoicePorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly commands: Readonly<Pick<ReturnType<typeof import('../../../planner/application/commands/design-commands.js').createDesignCommands>, 'setDoors' | 'setDoorHang'>>;
/** Opens or closes every front of the active piece (front-actions.ts openPiece): Open / close in Fronts. */
readonly openFronts: () => boolean;
}

export interface RenderDoorChoicesPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;

}

export interface BindWardrobeSelectPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('../inspector-presenter.js').createInspectorPresenter>, 'selectCabinet'>>;
}

export interface BindWardrobeAddPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('../inspector-presenter.js').createInspectorPresenter>, 'addCabinet'>>;
}

export interface BindResetAllPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly selectionState: Pick<import('../../../editing/application/selection').Selection, 'toFurniture'>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('../inspector-presenter.js').createInspectorPresenter>, 'hidePop'>>;
readonly plannerState: Pick<ReturnType<typeof import('../../../editing/presentation/planner-state.js').createPlannerState>, 'emptyDismissed'>;
readonly sceneCommands: Readonly<Pick<ReturnType<typeof import('../../../layout/application/commands/scene-commands.js').createSceneCommands>, 'resetCabinet'>>;
}
