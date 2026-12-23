/** Explicit dependencies consumed by ./panels.js. */
export interface BindColorSchemeChangePorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly rendering: Readonly<Pick<ReturnType<typeof import('../../../view-3d/presentation/cabinet-renderer.js').createCabinetRenderer>, 'theme'>>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
}

export interface AddToolbarSeparatorPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;

}

export interface BindPanelMinimizePorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('../inspector-presenter.js').createInspectorPresenter>, 'syncMin'>>;
readonly selectionState: Pick<ReturnType<typeof import('../../../editing/presentation/selection-state.js').createSelectionState>, 'popMin'>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
}

export interface BindPanelHeaderDragPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('../inspector-presenter.js').createInspectorPresenter>, 'dockPop' | 'sideFor'>>;
readonly selectionState: Pick<ReturnType<typeof import('../../../editing/presentation/selection-state.js').createSelectionState>, 'popPos'>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
}

export interface BindPropertiesPanelClosePorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('../inspector-presenter.js').createInspectorPresenter>, 'hidePop'>>;
}
