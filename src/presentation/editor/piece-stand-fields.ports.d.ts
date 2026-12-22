/** The Size panel's stand, drawer-front and top rows, and what is on the top (piece-stand-fields.ts). */
export interface BindPieceStandPorts {
readonly dom: ReturnType<typeof import('./editor-dom.js').createEditorDom>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('./inspector-presenter.js').createInspectorPresenter>, 'update'>>;
readonly sceneCommands: Readonly<Pick<ReturnType<typeof import('../../application/commands/scene-commands.js').createSceneCommands>, 'setPieceStand' | 'setLegs' | 'setDrawerFronts' | 'setTop' | 'setOnTop' | 'skirtingOffer' | 'setSkirtingBehind'>>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
}
