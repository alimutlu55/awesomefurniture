/** Explicit dependencies consumed by this module. */
export interface CreateEditorShellPorts {
readonly dom: ReturnType<typeof import('../../kit/presentation/editor-dom.js').createEditorDom>;
readonly shellState: Pick<ReturnType<typeof import('../../editing/presentation/shell-state.js').createShellState>, 'G' | 't0' | 'tt'>;
readonly geometry: Readonly<Pick<ReturnType<typeof import('../../furniture/domain/geometry/wardrobe-geometry.js').createWardrobeGeometry>, 'stats'>>;
readonly model: Pick<ReturnType<typeof import('../../editing/application/projects/editor-model.js').createEditorModel>, 'activeCabinet'>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'cancelTimeout' | 'timeout' | 'listen'>>;
readonly elements: Pick<ReturnType<typeof import('../../kit/presentation/editor-dom.js').getEditorElements>, 'app' | 'propsButton'>;
}
