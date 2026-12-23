import type { StudioContext } from '../../domain/catalog/studio-context';
/** Explicit dependencies consumed by this module. */
export interface CreateScenePickingPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
readonly dom: ReturnType<typeof import('./editor-dom.js').createEditorDom>;
readonly interactionState: Pick<ReturnType<typeof import('./interaction-state.js').createInteractionState>, 'ray'>;
readonly renderState: Pick<ReturnType<typeof import('../viewport/render-state.js').createRenderState>, 'Gr' | 'buildStamp' | 'hits' | 'wardrobeGroups' | 'sharedGroups' | 'pivots' | 'frontMotion'>;
readonly resources: Pick<ReturnType<typeof import('../viewport/viewport-resources.js').createViewportResources>, 'cam' | 'cv' | 'scene'>
  /** Draws the view afresh (the magnifier copies it, measure-loupe.ts). */
  & { readonly draw?: () => void };
readonly model: Pick<ReturnType<typeof import('../../application/projects/editor-model.js').createEditorModel>, 'activeCabinet' | 'scene'>;
}
