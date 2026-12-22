/** The Size panel's "Used by" row (piece-user-field.ts). */
export interface PieceUserFieldPorts {
readonly dom: ReturnType<typeof import('./editor-dom.js').createEditorDom>;
readonly model: { readonly scene: import('../../application/projects/editor-scene').EditorScene };
readonly sceneCommands: Readonly<Pick<ReturnType<typeof import('../../application/commands/scene-commands.js').createSceneCommands>, 'setPieceUser'>>;
/** What suits another height, offered (height-offer.ts). */
readonly heights: Readonly<Pick<ReturnType<typeof import('./height-offer').createHeightOffer>, 'offers' | 'userSet'>>;
/** The pieces picked with Select several (editor-tools.ts); null while it is off. */
readonly several: () => readonly number[] | null;
readonly rendering: { build(): void };
readonly inspector: Readonly<Pick<ReturnType<typeof import('./inspector-presenter.js').createInspectorPresenter>, 'update' | 'histUI'>>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
}
