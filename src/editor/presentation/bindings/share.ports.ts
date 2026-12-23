/** Explicit dependencies consumed by ./share.js. */
export interface BindShareMenuPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly shell: Readonly<Pick<ReturnType<typeof import('../editor-shell.js').createEditorShell>, 'closeDD' | 'toast'>>;
readonly model: Readonly<Pick<ReturnType<typeof import('../../../editing/application/projects/editor-model.js').createEditorModel>, 'scene'>>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen' | 'cleanup'>>;
/** Makes a link that opens this design (given by the page that mounts the editor); without it there is no Share. */
readonly shareLink: ((scene: import('../../../editing/application/projects/editor-scene').EditorScene) => Promise<string>) | undefined;
/** Product analytics: a design shared, by what it holds (counts only). */
readonly track?: import('../../../usage/application/analytics-port').TrackEvent | undefined;
}
