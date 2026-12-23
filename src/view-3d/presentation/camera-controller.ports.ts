import type { StudioContext } from '../../catalogue/domain/studio-context';
/** Explicit dependencies consumed by this module. */
export interface CreateCameraControllerPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
readonly dom: ReturnType<typeof import('../../kit/presentation/editor-dom.js').createEditorDom>;
readonly clock?: Pick<Pick<Performance, "now">, 'now'>;
readonly inspector: Readonly<Pick<ReturnType<typeof import('../../editor/presentation/inspector-presenter.js').createInspectorPresenter>, 'inside'>>;
readonly picking: Readonly<Pick<ReturnType<typeof import('./scene-picking.js').createScenePicking>, 'cast'>>;
readonly cameraState: Pick<ReturnType<typeof import('./camera-state.js').createCameraState>, 'az' | 'camGoal' | 'dist' | 'el' | 'fitDist' | 'reducedCameraMotion' | 'tgt' | 'tgtY' | 'vs' | 'vsT' | 'vy' | 'vz' | 'vzT' | 'zoomAnchor' | 'zoomFocus' | 'zoomTarget'>;
readonly interactionState: Pick<ReturnType<typeof import('../../editing/presentation/interaction-state.js').createInteractionState>, 'ray'>;
readonly renderState: Pick<ReturnType<typeof import('./render-state.js').createRenderState>, 'allHits' | 'allItemHits'>;
readonly geometry: Readonly<Pick<ReturnType<typeof import('../../furniture/domain/geometry/wardrobe-geometry.js').createWardrobeGeometry>, 'interiorFloor' | 'dividerRect' | 'itemGeom' | 'sectionSpaceMeasurements' | 'widths'>>;
readonly cabinetGeometry: Readonly<Pick<ReturnType<typeof import('../../layout/domain/geometry/cabinet-geometry.js').createCabinetGeometry>, 'sceneBounds'>>;
readonly resources: Pick<ReturnType<typeof import('./viewport-resources.js').createViewportResources>, 'cam' | 'cv' | 'scene'>;
readonly model: Pick<ReturnType<typeof import('../../editing/application/projects/editor-model.js').createEditorModel>, 'activeCabinet' | 'scene'>;
readonly viewport: Readonly<Pick<ReturnType<typeof import('./three-viewport.js').createThreeViewport>, 'resize'>>;
}
