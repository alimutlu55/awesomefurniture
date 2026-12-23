import type { StudioContext } from '../../domain/catalog/studio-context';
import type { CatalogSource } from '../../domain/catalog/catalog-source';
/** Explicit dependencies consumed by this module. */
export interface CreatePlannerPresenterPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
  /** The source of the page's catalog, which Auto design's worker resolves its own from (`StudioContext.source`). */
  readonly catalogSource?: CatalogSource | undefined;
readonly dom: ReturnType<typeof import('./editor-dom.js').createEditorDom>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('./inspector-presenter.js').createInspectorPresenter>, 'hidePop'>>;
readonly shell: Readonly<Pick<ReturnType<typeof import('./editor-shell.js').createEditorShell>, 'closeDD' | 'toast'>>;
readonly plannerState: Pick<ReturnType<typeof import('./planner-state.js').createPlannerState>, 'emptyDismissed' | 'ideas' | 'ideasConfig' | 'ideasTimer' | 'openRaf' | 'openTimer' | 'wizardTrigger' | 'pendingKey' | 'prewarmTimer'>;
readonly geometry: Readonly<Pick<ReturnType<typeof import('../../domain/geometry/wardrobe-geometry.js').createWardrobeGeometry>, 'ih' | 'plannerConfig' | 'stats'>>;
readonly model: Pick<ReturnType<typeof import('../../application/projects/editor-model.js').createEditorModel>, 'activeCabinet' | 'scene'>;
readonly commands: Readonly<Pick<ReturnType<typeof import('../../application/commands/design-commands.js').createDesignCommands>, 'setPreferences'>>;
readonly plannerService: Readonly<Pick<ReturnType<typeof import('../../application/projects/planner-service.js').createPlannerService>, 'generate' | 'has' | 'store'>>;
readonly lifetime: Readonly<Pick<ReturnType<typeof import('../viewport/editor-lifetime.js').createEditorLifetime>, 'cancelFrame' | 'cancelTimeout' | 'frame' | 'timeout' | 'cleanup'>>;
/** Product analytics: Auto design opened, proposals made and used. */
readonly track?: import('../../application/analytics/analytics-port').TrackEvent | undefined;
readonly allowAutoDesign?: (piece: import('../../domain/features/feature-registry').FeaturePiece) => boolean;
}
