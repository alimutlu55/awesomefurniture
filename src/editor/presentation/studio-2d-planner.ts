import { createDrawWallBar } from './draw-wall-bar';
import { goBack } from '../../kit/presentation/page-head';
import { renderUtilities } from '../../room/presentation/studio-2d-utilities';
import { dropsOnPlan } from '../../room/presentation/catalog-drag';
import { overlayInsets } from '../../room/presentation/studio-2d-overlays';
import { renderFixtures } from '../../layout/presentation/studio-2d-fixtures';
import { createPlanRotation, rotationHandle } from '../../layout/presentation/studio-2d-rotate';
import { renderFurnishings } from '../../layout/presentation/studio-2d-furnishings';
import { createFurniturePlan } from '../../layout/presentation/studio-2d-furniture';
import { createPlanPieces } from '../../layout/presentation/studio-2d-pieces';
import { selectedPiece } from '../../layout/domain/pieces/pieces';
import { STUDIO_LIMITS, studioBounds, wallLine, type Studio } from '../../design/domain/studio/studio';
import { splitWall } from '../../room/domain/studio-edit';
import { stepStudioWall } from '../../room/domain/studio-plan';
import type { EditorScene } from '../../editing/application/projects/editor-scene';
import type { RoomSelection } from '../../editing/application/room-selection';
import type { Changes } from '../../editing/application/changes';
import type { DesignHistory } from '../../editing/application/history/design-edits';
import { roomOpen } from '../../editing/application/layer';
import type { Selection } from '../../editing/application/selection';
import { buildDefsSvg, createTransform, renderHandles, renderOpenings, renderOverlays, renderRooms, renderWalls, type ViewportTransform } from '../../room/presentation/studio-2d-canvas';
import { createStudio2DGestures, type WallDraft } from '../../layout/presentation/studio-2d-gestures';
import type { Guide } from '../../room/presentation/studio-drag';
import { layoutPlanLabels, renderPlanLabels, type LabelRect } from '../../layout/presentation/studio-2d-labels';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
export interface Studio2DPlannerPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
  readonly dom: ReturnType<typeof import('../../kit/presentation/editor-dom.js').createEditorDom>;
  readonly model: { scene: EditorScene };
  readonly sceneCommands: Pick<ReturnType<typeof import('../../layout/application/commands/scene-commands').createSceneCommands>,
    'editStudio' | 'standingAgainst' | 'carryWardrobes' | 'previewTranslation' | 'previewRotation' | 'restorePose' | 'settleCabinet' | 'studioProblem' | 'followCeilings'
    | 'dragPiece' | 'restorePiece' | 'previewPiece'>;
  readonly history: Pick<DesignHistory, 'begin' | 'step' | 'undoCount'>;
  readonly selectionState: Pick<Selection, 'viewMode' | 'studioView' | 'room' | 'focusOn' | 'change'>;
  readonly changes: Pick<Changes, 'together'>;
  readonly callbacks: {
    onSwitch3D?: () => void;
    clearFurnitureFocus: () => void;
    undo: () => void;
    /** A wall was tapped, and is chosen: what waits for one goes on it. */
    wallTapped: () => void;
  };
  readonly listen: (target: EventTarget, type: string, handler: (e: Event) => void, options?: boolean | AddEventListenerOptions) => void;
  readonly observe: ReturnType<typeof import('../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>['observe'];
}
export function createStudio2DPlanner({ dom, model, sceneCommands, history, selectionState, changes, callbacks, listen, observe, studioCtx }: Studio2DPlannerPorts) {
  requireStudioCtx(studioCtx, 'createStudio2DPlanner');
  const { $, document } = dom, renderFurniture = createFurniturePlan(studioCtx);
  let transform: ViewportTransform = { panX: 0, panZ: 0, zoom: 0.9, width: 800, height: 600 };
  const root = document.createElement('div');
  root.id = 'studio-2d-planner';
  root.className = 'studio-2d-planner';
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', '2D Space Planner');
  root.innerHTML = `
    <svg id="sp2d-svg" class="sp2d-svg" tabindex="0">
      <defs id="sp2d-defs">${buildDefsSvg()}</defs>
      <rect id="sp2d-grid-rect" width="100%" height="100%" fill="url(#sp2d-pat-major)"/>
      <g id="sp2d-world">
        <g id="sp2d-rooms"></g>
        <g id="sp2d-walls" class="sp2d-room"></g>
        <g id="sp2d-openings" class="sp2d-room"></g>
        <g id="sp2d-furnishings" class="sp2d-room"></g><g id="sp2d-fixtures" class="sp2d-room"></g><g id="sp2d-furniture" class="sp2d-furniture"></g><g id="sp2d-utilities" class="sp2d-room"></g>
        <g id="sp2d-handles"></g>
        <g id="sp2d-guides"></g>
        <g id="sp2d-draw-preview"></g>
      </g>
      <g id="sp2d-overlays"></g><g id="sp2d-rotation"></g>
      <g id="sp2d-text-labels"></g>
    </svg>
    <div class="sp2d-action-pill" id="sp2d-action-pill" hidden></div>
  `;
  $('#view').appendChild(root);
  const svg = root.querySelector<SVGSVGElement>('#sp2d-svg')!;
  const pillEl = root.querySelector<HTMLElement>('#sp2d-action-pill')!;
  const worldGroup = svg.querySelector<SVGGElement>('#sp2d-world')!;
  const roomsGroup = svg.querySelector<SVGGElement>('#sp2d-rooms')!;
  const wallsGroup = svg.querySelector<SVGGElement>('#sp2d-walls')!;
  const openingsGroup = svg.querySelector<SVGGElement>('#sp2d-openings')!;
  const fixturesGroup = svg.querySelector<SVGGElement>('#sp2d-fixtures')!, furnishingsGroup = svg.querySelector<SVGGElement>('#sp2d-furnishings')!;
  const rotationGroup = svg.querySelector<SVGGElement>('#sp2d-rotation')!;
  const utilitiesGroup = svg.querySelector<SVGGElement>('#sp2d-utilities')!;
  const furnGroup = svg.querySelector<SVGGElement>('#sp2d-furniture')!;
  const handlesGroup = svg.querySelector<SVGGElement>('#sp2d-handles')!;
  const guidesGroup = svg.querySelector<SVGGElement>('#sp2d-guides')!;
  const drawPreviewGroup = svg.querySelector<SVGGElement>('#sp2d-draw-preview')!;
  const overlaysGroup = svg.querySelector<SVGGElement>('#sp2d-overlays')!;
  const textLabels = svg.querySelector<SVGGElement>('#sp2d-text-labels')!;
  const textMeasure = document.createElement('canvas').getContext('2d');
  if (textMeasure) textMeasure.font = '600 12px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
  const patMajor = svg.querySelector<SVGPatternElement>('#sp2d-pat-major')!;
  /** Chooses a part of the room, or with null nothing; the piece that was chosen lets go. */
  const chooseRoomPart = (room: RoomSelection) => changes.together(() => { callbacks.clearFurnitureFocus(); selectionState.change({ room }); });
  const gestures = createStudio2DGestures(studioCtx, {
    getStudio: () => model.scene.studio ?? null,
    getWardrobes: () => model.scene.wardrobes,
    getActiveWardrobe: () => model.scene.activeWardrobe,
    roomOpen: () => roomOpen(selectionState),
    setActiveWardrobe: id => { selectionState.change({ piece: id, focusOn: true }); },
    getSelection: () => selectionState.room ?? null,
    setSelection: chooseRoomPart,
    // As in the 3D view: what waits for a wall goes on the one tapped, and a tap beside everything ends the wait.
    tapped: on => { if (on === 'wall') callbacks.wallTapped(); else if (on === 'pan') selectionState.change({ pendingStudioAction: null }); },
    editStudio: (fn, rec, q) => sceneCommands.editStudio(fn, rec, q),
    history, followCeilings: () => { sceneCommands.followCeilings(true); },
    previewTranslation: (id, pose) => sceneCommands.previewTranslation(id, pose),
    settleCabinet: id => sceneCommands.settleCabinet(id),
    studioProblem: (studio, carry) => sceneCommands.studioProblem(studio, carry),
    previewStudio: (studio, carry) => {
      model.scene.studio = studio;
      if (carry) sceneCommands.carryWardrobes(carry, studio);
      sceneCommands.followCeilings(false);
    },
    render: () => render(),
    getTransform: () => transform,
    setTransform: updater => { transform = updater(transform); },
    standingAgainst: wid => sceneCommands.standingAgainst(wid),
  });
  const activePiece = () => selectionState.focusOn && !selectionState.room
    ? model.scene.wardrobes.find(c => c.id === model.scene.activeWardrobe) : undefined;
  const rotation = createPlanRotation({ cabinet: activePiece, transform: () => transform, history, render: () => render(),
    previewRotation: (id, angle, from) => sceneCommands.previewRotation(id, angle, from),
    restorePose: (id, from) => sceneCommands.restorePose(id, from), settleCabinet: id => sceneCommands.settleCabinet(id),
  });
  // Beds and other furnishings: dragged by their footprint, turned by the same handle as a wardrobe.
  const planPieces = createPlanPieces(studioCtx, { model, sceneCommands, history, transform: () => transform, roomOpen: () => roomOpen(selectionState), selection: () => selectionState.room ?? null,
    select: chooseRoomPart, render: () => render() });
  const turnable = () => { const p = selectedPiece(studioCtx, model.scene.studio, selectionState.room); return p?.capabilities.turnable ? p : undefined; };
  const turningPiece = () => { const p = turnable(), b = p?.body(model.scene.studio); return b && { id: -1, x: b.x, z: b.z, angle: b.angle, state: { d: b.depth } }; };
  const pieceRotation = createPlanRotation({ cabinet: turningPiece, transform: () => transform, history, render: () => render(),
    // The turn every piece shares: snapped by the handle, slid out of a wall it would turn into.
    previewRotation: (_id, angle) => { const p = turnable(); return !!p && sceneCommands.previewPiece(p.key, { action: 'turn', angle, free: true }); },
    restorePose: (_id, at) => { const p = turnable(); if (p) sceneCommands.restorePiece(p.key, at); }, settleCabinet: () => null });
  const turners = [rotation, pieceRotation];
  function updateSize() {
    const rect = svg.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      transform = { ...transform, width: rect.width, height: rect.height };
    }
  }
  function fitScene() {
    updateSize();
    const studio = model.scene.studio;
    const bounds = studio && studio.corners.length ? studioBounds(studio) : null;
    if (!bounds) {
      transform = { ...transform, panX: 0, panZ: 0, zoom: 0.9 };
      render();
      return;
    }
    const sceneW = Math.max(200, bounds.x1 - bounds.x0 + 160);
    const sceneD = Math.max(200, bounds.z1 - bounds.z0 + 160);
    const zoomX = (transform.width - 80) / sceneW;
    const zoomZ = (transform.height - 80) / sceneD;
    const fitZoom = Math.min(2.5, Math.max(0.2, Math.min(zoomX, zoomZ)));
    transform = {
      ...transform,
      panX: (bounds.x0 + bounds.x1) / 2,
      panZ: (bounds.z0 + bounds.z1) / 2,
      zoom: fitZoom,
    };
    render();
  }
  let lastStudioSnapshot = '', fitted = false;
  let lastSelectionKey = '';
  let lastFurniture = '';
  let lastHandleZoom = 0;
  let lastHandlesStudio = '';
  let lastHandlesSelection = '';
  /** The part of the room that is looked at: the world and its grid moved and scaled, the compass, the scale bar and the zoom. */
  function drawView() {
    const cx = transform.width / 2, cz = transform.height / 2;
    worldGroup.setAttribute('transform', `translate(${cx}, ${cz}) scale(${transform.zoom}) translate(${-transform.panX}, ${-transform.panZ})`);
    if (patMajor) {
      const offsetX = ((cx - transform.panX * transform.zoom) % (100 * transform.zoom) + 100 * transform.zoom) % (100 * transform.zoom);
      const offsetZ = ((cz - transform.panZ * transform.zoom) % (100 * transform.zoom) + 100 * transform.zoom) % (100 * transform.zoom);
      patMajor.setAttribute('patternTransform', `translate(${offsetX}, ${offsetZ}) scale(${transform.zoom})`);
    }
    overlaysGroup.innerHTML = renderOverlays(transform, overlayInsets(svg.getBoundingClientRect(), $('#toolbar').getBoundingClientRect(), $('#topright').getBoundingClientRect()));
    const ze = dom.document?.getElementById('zoom-val') ?? root.ownerDocument?.getElementById('zoom-val');
    if (ze) ze.textContent = `${Math.round(transform.zoom * 100)}%`;
  }
  /** Where the page's controls stand over the plan: no label is put there. */
  function coveredByControls(): LabelRect[] {
    const viewport = svg.getBoundingClientRect();
    // These two stand under the switch, outside its box: on a phone the plan and the model, beside the left bar the trail.
    const controls = [$('#view-modes'), $('#topright'), $('#toolbar'), $('#left'), pillEl, rotationGroup,
      ...svg.querySelectorAll('.sp2d-compass,.sp2d-scale-bar'), ...$('#view-modes').querySelectorAll('.studio-format-seg,.chosen-trail')];
    return controls.flatMap(control => {
      if (!control) return [];
      const style = root.ownerDocument.defaultView?.getComputedStyle(control);
      if (style?.display === 'none' || style?.visibility === 'hidden' || style?.opacity === '0') return [];
      const r = control.getBoundingClientRect();
      return r.width && r.height ? [{ x: r.left - viewport.left, y: r.top - viewport.top, width: r.width, height: r.height }] : [];
    });
  }
  /** The room, its handles and the furniture. Each is put on the page again only when it changed. */
  function drawPlan(studio: Studio | undefined, sel: RoomSelection, activeCabinet: number | null) {
    const studioSnap = JSON.stringify(studio), open = roomOpen(selectionState);
    const selKey = sel ? `${sel.kind}_${sel.id}` : open ? 'none' : 'locked';
    if (studioSnap !== lastStudioSnapshot || selKey !== lastSelectionKey) {
      lastStudioSnapshot = studioSnap;
      lastSelectionKey = selKey;
      fixturesGroup.innerHTML = studio ? renderFixtures(studio, sel) : '';
      furnishingsGroup.innerHTML = studio ? renderFurnishings(studio, sel) : '';
      roomsGroup.innerHTML = studio ? renderRooms(studio) : '';
      wallsGroup.innerHTML = studio ? renderWalls(studio, sel) : '';
      openingsGroup.innerHTML = studio ? renderOpenings(studio, sel) : '';
    }
    if (studioSnap !== lastHandlesStudio || selKey !== lastHandlesSelection || transform.zoom !== lastHandleZoom) {
      lastHandlesStudio = studioSnap;
      lastHandlesSelection = selKey;
      lastHandleZoom = transform.zoom;
      handlesGroup.innerHTML = studio && open ? renderHandles(studio, sel, transform.zoom) : '';
    }
    const furniture = renderFurniture(model.scene.wardrobes, activeCabinet);
    if (furniture !== lastFurniture) furnGroup.innerHTML = lastFurniture = furniture;
    utilitiesGroup.innerHTML = renderUtilities(studio ?? null, sel, transform.zoom);
  }
  /** What a drag shows: the lines it keeps to, and the wall being drawn. */
  function drawDrag(guides: readonly Guide[], drawState: WallDraft | null) {
    guidesGroup.innerHTML = guides.map(g => `
        <line x1="${g.a.x}" y1="${g.a.z}" x2="${g.b.x}" y2="${g.b.z}" class="sp2d-guide-line" vector-effect="non-scaling-stroke"/>
      `).join('');
    if (drawState) {
      const s1 = drawState.start, s2 = drawState.current;
      drawPreviewGroup.innerHTML = `
        <line x1="${s1.x}" y1="${s1.z}" x2="${s2.x}" y2="${s2.z}" class="sp2d-draw-line" vector-effect="non-scaling-stroke"/>
        <circle cx="${s1.x}" cy="${s1.z}" r="5" class="sp2d-draw-node" vector-effect="non-scaling-stroke"/>
        <circle cx="${s2.x}" cy="${s2.z}" r="5" class="sp2d-draw-node" vector-effect="non-scaling-stroke"/>
      `;
    } else {
      drawPreviewGroup.innerHTML = '';
    }
  }
  /** The buttons that add a step or a point to the chosen wall, at the place that was tapped and not in its middle. */
  function offerWallPoint(studio: Studio | undefined, sel: RoomSelection) {
    const target = gestures.getWallActionTarget(), wall = sel?.kind === 'wall' && target?.wallId === sel.id ? studio?.walls.find(w => w.id === sel.id) : undefined;
    const line = studio && wall && wallLine(studio, wall);
    pillEl.hidden = !line;
    if (!line || !target) return;
    const { at } = target, scr = createTransform(transform).toScreen({ x: line.a.x + line.ux * at, z: line.a.z + line.uz * at });
    const canInsert = at >= STUDIO_LIMITS.minWallLength && line.length - at >= STUDIO_LIMITS.minWallLength;
    const canStep = canInsert && stepStudioWall(studio, wall.id, 50, at / line.length) !== null;
    pillEl.innerHTML = `
          <button type="button" data-sp2d-act="step" ${!canStep ? 'disabled' : ''}>+ Step</button>
          <button type="button" data-sp2d-act="point" ${!canInsert ? 'disabled' : ''}>+ Point</button>
        `;
    pillEl.style.left = `${Math.max(90, Math.min(transform.width - 90, scr.x))}px`;
    pillEl.style.top = `${Math.max(65, Math.min(transform.height - 35, scr.z - 36))}px`;
  }
  function render() {
    // A wall is drawn in Room only: the tool goes with it.
    if (gestures.getTool() === 'wall' && !roomOpen(selectionState)) stopDrawing();
    updateSize();
    const studio = model.scene.studio;
    const sel = selectionState.room ?? null;
    const actCab = selectionState.focusOn && !sel ? model.scene.activeWardrobe : null;
    drawView();
    drawPlan(studio, sel, actCab);
    const piece = activePiece();
    const turningBed = turningPiece();
    rotationGroup.innerHTML = piece ? rotationHandle(piece, transform, rotation.active()) : turningBed ? rotationHandle(turningBed, transform, pieceRotation.active()) : '';
    const guides = planPieces.active() ? planPieces.guides() : gestures.getGuides();
    const drawState = gestures.getWallDrawState();
    drawDrag(guides, drawState);
    if (gestures.getTool() === 'wall') drawBar.show(!!drawState, !!drawState || drawnSince());
    offerWallPoint(studio, sel);
    const markup = renderPlanLabels(layoutPlanLabels({ studioCtx, studio: studio ?? null, wardrobes: model.scene.wardrobes,
      transform, selection: sel, activeCabinet: actCab, guides, drawing: drawState, exclusions: coveredByControls(),
      ...(textMeasure ? { measureText: (text: string) => textMeasure.measureText(text).width } : {}),
    }));
    if (textLabels.innerHTML !== markup) textLabels.innerHTML = markup;
  }
  listen(svg, 'pointerdown', (e: Event) => {
    const pointer = e as PointerEvent;
    if (turners.some(r => r.down(pointer, svg)) || planPieces.down(pointer, svg) || gestures.onPointerDown(pointer, svg)) svg.setPointerCapture(pointer.pointerId);
  });
  const turner = () => turners.find(r => r.active());
  dropsOnPlan($('#c'), (x, y) => {
    if (root.hidden) return undefined;
    const { left, top } = svg.getBoundingClientRect();
    return createTransform(transform).toScene(x - left, y - top);
  });
  const drawBar = createDrawWallBar(document, $('#view'), {
    undo: () => { if (!gestures.dropWallStart() && drawnSince()) callbacks.undo(); },
    done: () => { stopDrawing(); },
  });
  /** Where the design stood when Draw wall was opened: Undo in its bar goes no further back. */
  let openedAt = 0;
  const drawnSince = () => history.undoCount > 0 && history.step > openedAt;
  /** Draw wall: one tap starts a wall and the next ends it, wall after wall, until Done or Escape. */
  function drawWalls() {
    if (selectionState.room) selectionState.change({ room: null });
    gestures.setTool('wall'); svg.classList.add('drawing-wall'); openedAt = history.step; drawBar.show(false, false);
  }
  function stopDrawing() { gestures.cancelDrawing(); svg.classList.remove('drawing-wall'); drawBar.hide(); }
  const cancelAll = () => { for (const r of turners) r.finish(true); planPieces.finish(true); };
  listen(svg, 'pointermove', (e: Event) => turner() ? turner()!.move(e as PointerEvent, svg)
    : planPieces.active() ? planPieces.move(e as PointerEvent, svg) : gestures.onPointerMove(e as PointerEvent, svg));
  listen(svg, 'pointerup', (e: Event) => {
    if (turner()) turner()!.finish(); else if (!planPieces.finish()) gestures.onPointerUp(e as PointerEvent);
  });
  listen(svg, 'pointercancel', (e: Event) => {
    cancelAll(); gestures.onPointerUp(e as PointerEvent, true);
    gestures.clearWallActionTarget();
  });
  listen(svg, 'lostpointercapture', () => { cancelAll(); gestures.onPointerUp(undefined, true); });
  listen(svg, 'wheel', (e: Event) => gestures.onWheel(e as WheelEvent, svg), { passive: false });
  listen(svg, 'keydown', (e: Event) => {
    const key = e as KeyboardEvent, handle = (e.target as Element).closest('[data-extend-id]');
    if (!handle || (key.key !== 'Enter' && key.key !== ' ')) return;
    key.preventDefault(); key.stopPropagation();
    gestures.extendWall(handle.getAttribute('data-extend-id')!);
  });
  // Contextual Step and Point actions
  listen(root, 'click', (e: Event) => {
    const actBtn = (e.target as Element).closest<HTMLButtonElement>('[data-sp2d-act]');
    if (actBtn) {
      const act = actBtn.dataset.sp2dAct;
      const target = gestures.getWallActionTarget();
      if (!target || actBtn.disabled) return;
      const { wallId, at } = target;
      const changed = sceneCommands.editStudio(s => {
        const w = s.walls.find(w => w.id === wallId);
        const line = w && wallLine(s, w);
        if (!line) return null;
        if (act === 'step') return stepStudioWall(s, wallId, 50, at / line.length);
        if (act === 'point') return splitWall(s, wallId, at);
        return null;
      }, true);
      if (changed) {
        gestures.clearWallActionTarget();
        if (act === 'step') selectionState.change({ room: null });
      }
      render();
      return;
    }
  });
  listen(window, 'blur', () => { cancelAll(); gestures.onPointerUp(undefined, true); });
  // Panels and toolbars can resize without a window resize (including animated mobile sheets).
  if (typeof ResizeObserver !== 'undefined') {
    const resize = new ResizeObserver(() => {
      if (selectionState.studioView === '2d') render();
    });
    for (const target of [svg, $('#view-modes'), $('#topright'), $('#toolbar')]) observe(resize, target);
  }
  listen(window, 'resize', () => {
    if (selectionState.studioView === '2d') {
      updateSize();
      render();
    }
  });
  listen(window, 'keydown', (e: Event) => {
    const ke = e as KeyboardEvent;
    if (selectionState.studioView !== '2d') return;
    if ((ke.target as Element).closest('input,textarea,select,[contenteditable]')) return;
    if (ke.key.toLowerCase() === 'r' && !ke.metaKey && !ke.ctrlKey && !ke.altKey && activePiece()) {
      ke.preventDefault(); ke.stopImmediatePropagation(); rotation.quarterTurn();
    }
    else if (ke.key === 'Escape') {
      if (turner() || planPieces.active()) { ke.preventDefault(); ke.stopImmediatePropagation(); cancelAll(); return; }
      if (gestures.getTool() === 'wall') { ke.preventDefault(); ke.stopImmediatePropagation(); stopDrawing(); return; }
      const editing = gestures.isEditing();
      gestures.onPointerUp(undefined, true);
      if (editing || goBack($('#app'))) { ke.preventDefault(); ke.stopImmediatePropagation(); }
      else if (selectionState.room) selectionState.change({ room: null });
      render();
    }
    else if (!roomOpen(selectionState)) return;
    else if (ke.key === 'w' || ke.key === 'W') drawWalls();
    else if (ke.key === 'v' || ke.key === 'V') stopDrawing();
  }, true);
  return {
    render, drawWalls, stopDrawing,
    fitScene,
    zoomIn() {
      transform = { ...transform, zoom: Math.min(6.0, transform.zoom * 1.25) };
      render();
    },
    zoomOut() {
      transform = { ...transform, zoom: Math.max(0.15, transform.zoom * 0.8) };
      render();
    },
    getZoom() {
      return transform.zoom;
    },
    /** The plan is fitted the first time it shows; after that it keeps the user's zoom. */
    show() {
      root.hidden = false;
      if (!fitted) { fitted = true; fitScene(); }
    },
    hide() {
      cancelAll();
      gestures.onPointerUp(undefined, true);
      stopDrawing();
      root.hidden = true;
    },
  };
}
