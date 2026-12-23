import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** Explicit dependencies consumed by ./keyboard.js. */
export interface BindEscapeKeyPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly interactions: Readonly<Pick<ReturnType<typeof import('../editor-gestures.js').createEditorGestures>, 'cancelMovement' | 'keyboardMove'>>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('../inspector-presenter.js').createInspectorPresenter>, 'clearFocus' | 'goUp' | 'hidePop' | 'itemAction'>>;
readonly planner: Readonly<Pick<ReturnType<typeof import('../planner-presenter.js').createPlannerPresenter>, 'closeWizard'>>;
readonly shell: Readonly<Pick<ReturnType<typeof import('../editor-shell.js').createEditorShell>, 'toast'>>;
readonly interactionState: Pick<ReturnType<typeof import('../../../editing/presentation/interaction-state.js').createInteractionState>, 'drag' | 'moveMode' | 'moved' | 'ptrs' | 'wardrobeGesture' | 'rotationGesture'>;
readonly changes: Pick<import('../../../editing/application/changes').Changes, 'together'>;
readonly selectionState: Pick<import('../../../editing/application/selection').Selection, 'board' | 'deep' | 'focusOn' | 'leaf' | 'room' | 'studioView' | 'viewMode' | 'change' | 'toFurniture'>;
readonly model: Pick<import('../../../editing/application/projects/editor-model.js').EditorModel, 'activeCabinet' | 'scene'>;
readonly commands: Readonly<Pick<ReturnType<typeof import('../../../planner/application/commands/design-commands.js').createDesignCommands>, 'addMod' | 'moveDividerTo' | 'removeDivider' | 'removeTop' | 'run' | 'takeDoorOff'>>;
readonly sceneCommands: Readonly<Pick<ReturnType<typeof import('../../../layout/application/commands/scene-commands').createSceneCommands>, 'previewRotation' | 'settleCabinet' | 'restorePose'>>;
readonly history: Pick<import('../../../editing/application/history/design-edits').DesignHistory, 'begin'>;
readonly make?: { readonly active: boolean } | null;
/** Fronts on the piece (door-mode.ts): one step back out of it. */
readonly doors?: { back(): boolean };
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>>;
}
