/** Explicit dependencies consumed by ./history.js. */
export interface BindUndoButtonPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('../inspector-presenter.js').createInspectorPresenter>, 'undo'>>;
}

export interface BindRedoButtonPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('../inspector-presenter.js').createInspectorPresenter>, 'redo'>>;
}

export interface BindEditShortcutsPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('../inspector-presenter.js').createInspectorPresenter>, 'redo' | 'undo'>>;
readonly selectionState: Pick<ReturnType<typeof import('../../../editing/presentation/selection-state.js').createSelectionState>, 'focusOn'>;
readonly model: Pick<ReturnType<typeof import('../../../editing/application/projects/editor-model.js').createEditorModel>, 'activeCabinet'>;
readonly commands: Readonly<Pick<ReturnType<typeof import('../../../furniture/application/commands/design-commands.js').createDesignCommands>, 'duplicateItem' | 'duplicateDivider'>>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
}
