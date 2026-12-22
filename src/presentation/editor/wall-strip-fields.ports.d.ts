/** The Size panel's filler strips (wall-strip-fields.ts). */
export interface BindWallStripPorts {
readonly dom: ReturnType<typeof import('./editor-dom.js').createEditorDom>;
readonly model: Pick<ReturnType<typeof import('../../application/projects/editor-model.js').createEditorModel>, 'activeCabinet' | 'scene'>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('./inspector-presenter.js').createInspectorPresenter>, 'update'>>;
readonly sceneCommands: Readonly<Pick<ReturnType<typeof import('../../application/commands/scene-commands.js').createSceneCommands>, 'setWallStrip' | 'wallStripOffers' | 'wallToMeasure' | 'measureWall' | 'fillOffer' | 'fillSpace' | 'ceilingOffer' | 'fillHeight'>>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
readonly shell: { toast(message: string, action?: undefined, hold?: number): void };
readonly track?: ((event: 'piece_fitted_to_room', properties: import('../../domain/analytics/analytics-events').AnalyticsEventMap['piece_fitted_to_room']) => void) | undefined;
}
