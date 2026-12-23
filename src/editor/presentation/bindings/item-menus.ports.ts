/** Explicit dependencies consumed by ./item-menus.js. */
export interface BindItemMenusPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('../inspector-presenter.js').createInspectorPresenter>, 'closeItemMenus' | 'inside' | 'itemAction' | 'placeFloating' | 'placeItemTypeMenu' | 'showPop' | 'update'>>;
readonly picking: Readonly<Pick<ReturnType<typeof import('../../../view-3d/presentation/scene-picking.js').createScenePicking>, 'cast'>>;
readonly renderState: Pick<ReturnType<typeof import('../../../view-3d/presentation/render-state.js').createRenderState>, 'allItemHits'>;
readonly selectionState: Pick<ReturnType<typeof import('../../../editing/presentation/selection-state.js').createSelectionState>, 'ctxMenu' | 'deep' | 'focusOn' | 'itemBar' | 'itemTypeMenu' | 'pillOn'>;
readonly resources: Pick<ReturnType<typeof import('../../../view-3d/presentation/viewport-resources.js').createViewportResources>, 'cv'>;
readonly model: Pick<ReturnType<typeof import('../../../editing/application/projects/editor-model.js').createEditorModel>, 'activeCabinet' | 'scene'>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
}
