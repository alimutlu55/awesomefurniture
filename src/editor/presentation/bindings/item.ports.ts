/** Explicit dependencies consumed by ./item.js. */
export interface BindItemResizeEscapePorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly interactions: Readonly<Pick<ReturnType<typeof import('../editor-gestures.js').createEditorGestures>, 'finishItemEdgeResize'>>;
readonly interactionState: Pick<ReturnType<typeof import('../../../editing/presentation/interaction-state.js').createInteractionState>, 'itemEdgeGesture'>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
}

export interface BindItemResizeBlurPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly interactions: Readonly<Pick<ReturnType<typeof import('../editor-gestures.js').createEditorGestures>, 'finishItemEdgeResize'>>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
}

export interface BindItemDimensionsPorts {
readonly camera: Readonly<Pick<ReturnType<typeof import('../../../view-3d/presentation/camera-controller.js').createCameraController>, 'camRelease'>>;
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly interactions: Readonly<Pick<ReturnType<typeof import('../editor-gestures.js').createEditorGestures>, 'setManualItemSize'>>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('../inspector-presenter.js').createInspectorPresenter>, 'itemUI'>>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
}

export interface BindItemPanelClosePorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('../inspector-presenter.js').createInspectorPresenter>, 'hidePop'>>;
}

export interface BindItemPanelPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly interactions: Readonly<Pick<ReturnType<typeof import('../editor-gestures.js').createEditorGestures>, 'performMove'>>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('../inspector-presenter.js').createInspectorPresenter>, 'update'>>;
readonly selectionState: Pick<ReturnType<typeof import('../../../editing/presentation/selection-state.js').createSelectionState>, 'pillOn'>;
readonly geometry: Readonly<Pick<ReturnType<typeof import('../../../furniture/domain/geometry/wardrobe-geometry.js').createWardrobeGeometry>, 'planItemMove' | 'verticalNeighbor'>>;
readonly model: Pick<ReturnType<typeof import('../../../editing/application/projects/editor-model.js').createEditorModel>, 'activeCabinet'>;
readonly commands: Readonly<Pick<ReturnType<typeof import('../../../furniture/application/commands/design-commands.js').createDesignCommands>, 'deleteItem' | 'duplicateItem' | 'editItem' | 'setDrawerSizing'>>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
}

export interface PopulateStoragePurposesPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;

}

export interface BindItemPurposePorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly model: Pick<ReturnType<typeof import('../../../editing/application/projects/editor-model.js').createEditorModel>, 'activeCabinet'>;
readonly commands: Readonly<Pick<ReturnType<typeof import('../../../furniture/application/commands/design-commands.js').createDesignCommands>, 'editItem'>>;
}
