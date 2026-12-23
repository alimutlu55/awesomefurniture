import type { StudioContext } from '../../catalogue/domain/studio-context';
/** Explicit dependencies consumed by this module. */
export interface CreateScenePickingPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
readonly dom: ReturnType<typeof import('../../kit/presentation/editor-dom.js').createEditorDom>;
readonly interactionState: Pick<ReturnType<typeof import('../../editing/presentation/interaction-state.js').createInteractionState>, 'ray'>;
readonly renderState: Pick<ReturnType<typeof import('./render-state.js').createRenderState>, 'Gr' | 'buildStamp' | 'hits' | 'wardrobeGroups' | 'sharedGroups' | 'pivots' | 'frontMotion'>;
readonly resources: Pick<ReturnType<typeof import('./viewport-resources.js').createViewportResources>, 'cam' | 'cv' | 'scene'>
  /** Draws the view afresh (the magnifier copies it, measure-loupe.ts). */
  & { readonly draw?: () => void };
readonly model: Pick<ReturnType<typeof import('../../editing/application/projects/editor-model.js').createEditorModel>, 'activeCabinet' | 'scene'>;
}
