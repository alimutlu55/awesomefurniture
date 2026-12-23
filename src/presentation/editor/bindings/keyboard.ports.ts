import type { StudioContext } from '../../../domain/catalog/studio-context';
/** Explicit dependencies consumed by ./keyboard.js. */
export interface BindEscapeKeyPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
readonly dom: ReturnType<typeof import('../editor-dom.js').createEditorDom>;
readonly interactions: Readonly<Pick<ReturnType<typeof import('../editor-gestures.js').createEditorGestures>, 'cancelMovement' | 'keyboardMove'>>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('../inspector-presenter.js').createInspectorPresenter>, 'clearFocus' | 'goUp' | 'hidePop' | 'itemAction' | 'update'>>;
readonly planner: Readonly<Pick<ReturnType<typeof import('../planner-presenter.js').createPlannerPresenter>, 'closeWizard'>>;
readonly shell: Readonly<Pick<ReturnType<typeof import('../editor-shell.js').createEditorShell>, 'toast'>>;
readonly interactionState: Pick<ReturnType<typeof import('../interaction-state.js').createInteractionState>, 'drag' | 'moveMode' | 'moved' | 'ptrs' | 'wardrobeGesture' | 'rotationGesture'>;
readonly selectionState: Pick<ReturnType<typeof import('../selection-state.js').createSelectionState>, 'board' | 'deep' | 'focusOn' | 'pillOn' | 'leaf' | 'room' | 'studioView' | 'viewMode'>;
readonly model: Pick<ReturnType<typeof import('../../../application/projects/editor-model.js').createEditorModel>, 'activeCabinet' | 'scene' | 'snapshot'>;
readonly commands: Readonly<Pick<ReturnType<typeof import('../../../application/commands/design-commands.js').createDesignCommands>, 'addMod' | 'moveDividerTo' | 'removeTop' | 'run'>>;
readonly sceneCommands: Readonly<Pick<ReturnType<typeof import('../../../application/commands/scene-commands').createSceneCommands>, 'previewRotation' | 'settleCabinet' | 'restorePose'>>;
readonly history: { checkpoint(snapshot: string): void };
readonly make?: { readonly active: boolean } | null;
/** Fronts on the piece (door-mode.ts): one step back out of it. */
readonly doors?: { back(): boolean };
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
}
