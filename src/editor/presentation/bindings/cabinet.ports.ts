/** Explicit dependencies consumed by ./cabinet.js. */
export interface BindCabinetDimensionsPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly rendering: Readonly<Pick<ReturnType<typeof import('../../../view-3d/presentation/cabinet-renderer.js').createCabinetRenderer>, 'build'>>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('../inspector-presenter.js').createInspectorPresenter>, 'update'>>;
readonly selectionState: Pick<ReturnType<typeof import('../../../editing/presentation/selection-state.js').createSelectionState>, 'editingSize'>;
readonly model: Pick<ReturnType<typeof import('../../../editing/application/projects/editor-model.js').createEditorModel>, 'activeCabinet' | 'snapshot' | 'restore' | 'scene'>;
readonly history: Readonly<Pick<ReturnType<typeof import('../../../editing/application/history/scene-history.js').createSceneHistory>, 'checkpoint'>>;
readonly sceneCommands: Readonly<Pick<ReturnType<typeof import('../../../layout/application/commands/scene-commands.js').createSceneCommands>, 'setCabinetSize' | 'setCabinetPose' | 'previewTranslation' | 'fillSpace' | 'setKitchenConstruction'>>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
/** The business's catalog, which the size sliders' resizes keep to (B78). */
readonly studioCtx: import('../../../catalogue/domain/studio-context').StudioContext;
}

export interface BindFinishSwatchesPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly commands: Readonly<Pick<ReturnType<typeof import('../../../furniture/application/commands/design-commands.js').createDesignCommands>, 'setDecor' | 'finishCabinet' | 'setOwnDecor' | 'setLinkedDecors' | 'setHandleFinish' | 'setHandle' | 'setAccessoryFinish' | 'applyDesignerPalette' | 'setFrontStyle' | 'setFrontOverlay' | 'setFrontReveal' | 'setDrawerSizing' | 'setDrawerFronts' | 'makeDoorsEqual' | 'setSlidingDoors' | 'setSlidingLeafDecor' | 'setSlidingPanels' | 'setSlidingPanelDecor' | 'applyRemedy'>>;
/** Select in the panels paints the pieces picked (piece-picker.ts). */
readonly sceneCommands: Readonly<Pick<ReturnType<typeof import('../../../layout/application/commands/scene-commands.js').createSceneCommands>, 'paintSomePieces'>>;
readonly model: Pick<ReturnType<typeof import('../../../editing/application/projects/editor-model.js').createEditorModel>, 'scene'>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('../inspector-presenter.js').createInspectorPresenter>, 'update'>>;
readonly picking: Readonly<Pick<ReturnType<typeof import('../../../view-3d/presentation/scene-picking.js').createScenePicking>, 'pieceAt' | 'pieceScreen'>>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen' | 'cleanup'>>;
readonly studioCtx?: import('../../../catalogue/domain/studio-context').StudioContext;
}

export interface BindDoorChoicePorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly commands: Readonly<Pick<ReturnType<typeof import('../../../furniture/application/commands/design-commands.js').createDesignCommands>, 'setDoors' | 'setDoorHang'>>;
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
readonly inspector: Readonly<Pick<ReturnType<typeof import('../inspector-presenter.js').createInspectorPresenter>, 'hidePop' | 'update'>>;
readonly shell: Readonly<Pick<ReturnType<typeof import('../editor-shell.js').createEditorShell>, 'toast'>>;
readonly plannerState: Pick<ReturnType<typeof import('../../../editing/presentation/planner-state.js').createPlannerState>, 'emptyDismissed'>;
readonly sceneCommands: Readonly<Pick<ReturnType<typeof import('../../../layout/application/commands/scene-commands.js').createSceneCommands>, 'resetCabinet'>>;
readonly model: Pick<ReturnType<typeof import('../../../editing/application/projects/editor-model.js').createEditorModel>, 'activeCabinet'>;
}
