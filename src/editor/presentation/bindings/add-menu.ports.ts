/** Explicit dependencies consumed by ./add-menu.js. */
export interface BindPillAddMenuPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly commands: Readonly<Pick<ReturnType<typeof import('../../../planner/application/commands/design-commands.js').createDesignCommands>, 'addMod'>>;
readonly elements: Pick<ReturnType<typeof import('../../../kit/presentation/editor-dom.js').getEditorElements>, 'pillMenu'>;
}

export interface BindPillMenuDismissPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
readonly elements: Pick<ReturnType<typeof import('../../../kit/presentation/editor-dom.js').getEditorElements>, 'pillMenu'>;
}

export interface BindAddPanelPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('../inspector-presenter.js').createInspectorPresenter>, 'itemUI' | 'showInside' | 'showPop' | 'swapPop'>>;
readonly selectionState: Pick<import('../../../editing/application/selection').Selection, 'toFurniture'>;
readonly model: Pick<import('../../../editing/application/projects/editor-model.js').EditorModel, 'activeCabinet'>;
readonly commands: Readonly<Pick<ReturnType<typeof import('../../../planner/application/commands/design-commands.js').createDesignCommands>, 'addMod' | 'addPossessionShelf' | 'addSpaceDivider' | 'autofill' | 'clearSection' | 'run'>>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
}
