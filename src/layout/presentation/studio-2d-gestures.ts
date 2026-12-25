import { nearbyWall, pickWallAsset, createStudio2dAssets } from './studio-2d-assets';
import type { Studio } from '../../design/domain/studio/studio';
import { wallLine } from '../../design/domain/studio/studio';
import { furthestValid, snapCorner, type Guide } from '../../room/presentation/studio-drag';
import { moveWall } from '../../room/domain/studio-edit';
import type { Carried } from '../../room/application/room-edits.ports';
import { extendToFit } from '../../room/domain/studio-extend';
import { snapPlanCorner } from '../../room/presentation/studio-2d-snap';
import { drawWall } from '../../room/domain/studio-draw';
import type { DesignHistory } from '../../editing/application/history/design-edits';
import type { OpenEdit } from '../../editing/application/history/open-edit';
import type { EditorCabinet } from '../../editing/application/projects/editor-scene';
import type { RoomSelection } from '../../editing/application/room-selection';
import { createTransform, type Point2D, type ViewportTransform } from '../../room/presentation/studio-2d-canvas';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
export type ToolMode = 'select' | 'wall';
/** The wall being drawn: from where it starts to where the pointer is. */
export interface WallDraft { readonly start: Point2D; readonly current: Point2D }
interface DragState {
  kind: 'pan' | 'corner' | 'wall' | 'opening' | 'fixture' | 'furniture' | 'pinch';
  id?: string | number;
  startScreen: { x: number; y: number };
  startScene: Point2D;
  startTransform: ViewportTransform;
  /** The edit the drag makes; none while it only moves the view. */
  edit?: OpenEdit;
  originalStudio?: Studio;
  origin?: { x: number; y: number; z: number; angle: number };
  moved: boolean;
  guides: readonly Guide[];
  carry?: Carried;
  initialDist?: number; initialZoom?: number;
}
export interface Studio2DGesturesPorts {
  readonly getStudio: () => Studio | null;
  readonly getWardrobes: () => readonly EditorCabinet[]; readonly getActiveWardrobe: () => number;
  readonly setActiveWardrobe: (id: number) => void;
  /** Whether the room is what is worked on: then its walls are taken hold of, otherwise the furniture (editing/application/layer.ts). */
  readonly roomOpen: () => boolean;
  readonly getSelection: () => RoomSelection; readonly setSelection: (s: RoomSelection) => void;
  /** What was pressed is let go where it was, without a drag; 'pan' is the empty plan. */
  readonly tapped: (on: DragState['kind']) => void;
  readonly editStudio: (fn: (s: Studio) => Studio | null, record?: boolean, quiet?: boolean) => boolean;
  readonly history: Pick<DesignHistory, 'begin'>;
  /** The pieces under the room's ceilings take their shape, and their fittings are fitted again. */
  readonly followCeilings: () => void;
  /** Draws the plan again. */
  readonly render: () => void;
  readonly previewTranslation: (id: number, pose: { x: number; y: number; z: number }) => boolean;
  readonly settleCabinet: (id: number) => string | null | undefined;
  readonly studioProblem: (studio: Studio, carry?: Carried) => string | null;
  readonly previewStudio: (studio: Studio, carry?: Carried) => void;
  readonly getTransform: () => ViewportTransform;
  readonly setTransform: (updater: (prev: ViewportTransform) => ViewportTransform) => void;
  readonly standingAgainst: (wallId: string) => Carried;
}

export function createStudio2DGestures(studioCtx: StudioContext, ports: Studio2DGesturesPorts) {
  requireStudioCtx(studioCtx, 'createStudio2DGestures');
  const { slideWallAsset } = createStudio2dAssets({ studioCtx });
  let activeTool: ToolMode = 'select';
  let wallActionTarget: { wallId: string; at: number } | null = null;
  let drag: DragState | null = null;
  let wallDrawStart: Point2D | null = null;
  let wallDrawCurrent: Point2D | null = null;
  /** A press that places an end of a wall: 'start' if it is the wall's first. It counts when it is let go, so two fingers can move the plan. */
  let wallPress: 'start' | 'end' | null = null;

  const activePointers = new Map<number, { x: number; y: number }>();
  let framePending = false;

  function scheduleRefresh() {
    if (framePending) return;
    framePending = true;
    requestAnimationFrame(() => {
      framePending = false;
      ports.render();
    });
  }

  /** One edit of the room, done at once. */
  function editRoom(change: (s: Studio) => Studio | null): boolean {
    const edit = ports.history.begin(), done = ports.editStudio(change, false);
    if (done) ports.followCeilings();
    edit.keep();
    return done;
  }

  function extendWall(cornerId: string): boolean {
    let addedWall = '';
    cancelDrawing();
    const added = editRoom(studio => {
      const next = extendToFit(studio, cornerId, room => !ports.studioProblem(room));
      if (next) addedWall = next.walls.at(-1)!.id;
      return next;
    });
    if (added) ports.setSelection({ kind: 'wall', id: addedWall });
    return added;
  }

  /** Where an end of a drawn wall goes: on the corner that is near, else in line with the corners there are. */
  function wallEnd(at: Point2D, zoom: number): Point2D {
    const studio = ports.getStudio(), reach = 14 / zoom;
    if (!studio) return at;
    const near = studio.corners.map(c => ({ c, d: Math.hypot(c.x - at.x, c.z - at.z) })).filter(h => h.d <= reach).sort((a, b) => a.d - b.d)[0]?.c;
    return near ? { x: near.x, z: near.z } : snapCorner(studio, 'temp', at, { x: null, z: null, ray: null, join: null }, reach, true).at;
  }
  /** The press is let go: with both its ends the wall is drawn, and the next press starts another. */
  function placeWallEnd() {
    const from = wallDrawStart, to = wallDrawCurrent, { zoom } = ports.getTransform();
    if (!from || !to || Math.hypot(to.x - from.x, to.z - from.z) <= 15 || !ports.getStudio()) return;
    if (editRoom(s => drawWall(s, from, to, 14 / zoom))) wallDrawStart = wallDrawCurrent = null;
  }

  function onPointerDown(e: PointerEvent, target: Element): boolean {
    wallActionTarget = null;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Handle 2-finger pinch on mobile touch screens
    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
      const mid = { x: (pts[0]!.x + pts[1]!.x) / 2, y: (pts[0]!.y + pts[1]!.y) / 2 };
      finishDrag();
      if (wallPress === 'start') wallDrawStart = wallDrawCurrent = null;
      wallPress = null;
      drag = {
        kind: 'pinch',
        startScreen: mid,
        startScene: { x: 0, z: 0 },
        startTransform: ports.getTransform(),
        moved: true,
        guides: [],
        initialDist: dist,
        initialZoom: ports.getTransform().zoom,
      };
      return true;
    }

    if (activePointers.size > 2) return false;

    const t = ports.getTransform();
    const { toScene } = createTransform(t);
    const rect = target.getBoundingClientRect();
    const scenePt = toScene(e.clientX - rect.left, e.clientY - rect.top);

    const extend = (e.target as Element).closest('[data-extend-id]');
    if (extend) {
      extendWall(extend.getAttribute('data-extend-id')!);
      return true;
    }

    if (activeTool === 'wall') {
      wallPress = wallDrawStart ? 'end' : 'start';
      wallDrawCurrent = wallEnd(scenePt, t.zoom);
      wallDrawStart ??= wallDrawCurrent;
      scheduleRefresh();
      return true;
    }

    const taken = ports.roomOpen() ? grabRoom(e, scenePt, t) : grabPiece(e, scenePt, t);
    if (taken) return true;

    ports.setSelection(null);
    drag = {
      kind: 'pan', startScreen: { x: e.clientX, y: e.clientY },
      startScene: scenePt, startTransform: t, moved: false, guides: [],
    };
    return true;
  }

  /** The part of the room under the pointer: what hangs on a wall, a corner, or a wall. False: there is none. */
  function grabRoom(e: PointerEvent, scenePt: Point2D, t: ViewportTransform): boolean {
    const asset = pickWallAsset(ports.getStudio(), scenePt, t.zoom, e.target as Element);
    if (asset) {
      ports.setSelection(asset);
      drag = {
        kind: asset.kind, id: asset.id, startScreen: { x: e.clientX, y: e.clientY },
        startScene: scenePt, startTransform: t, edit: ports.history.begin(), originalStudio: ports.getStudio()!,
        moved: false, guides: [],
      };
      scheduleRefresh(); return true;
    }

    const cornerEl = (e.target as Element).closest('[data-corner-id]');
    if (cornerEl) {
      const cornerId = cornerEl.getAttribute('data-corner-id')!;
      const studio = ports.getStudio()!;
      const connWall = studio.walls.find(w => w.a === cornerId || w.b === cornerId);
      if (connWall) ports.setSelection({ kind: 'wall', id: connWall.id });
      drag = {
        kind: 'corner', id: cornerId, startScreen: { x: e.clientX, y: e.clientY },
        startScene: scenePt, startTransform: t, edit: ports.history.begin(), originalStudio: studio,
        moved: false, guides: [],
      };
      return true;
    }

    const wallEl = (e.target as Element).closest('[data-wall-id]');
    if (wallEl) return grabWall(wallEl.getAttribute('data-wall-id')!, e, scenePt, t);

    // A finger that just misses a wall (a few pixels thick on a phone) still takes it; a mouse pointer must be on it.
    const studio = ports.getStudio(), near = studio && e.pointerType !== 'mouse' ? nearbyWall(studio, scenePt, t.zoom) : null;
    return !!near && grabWall(near, e, scenePt, t);
  }

  /** The piece of furniture under the pointer, chosen and ready to be moved. False: there is none. */
  function grabPiece(e: PointerEvent, scenePt: Point2D, t: ViewportTransform): boolean {
    const furnEl = (e.target as Element).closest('[data-cabinet-id]'), cabId = Number(furnEl?.getAttribute('data-cabinet-id'));
    const cabinet = furnEl && ports.getWardrobes().find(c => c.id === cabId);
    if (!cabinet) return false;
    ports.setActiveWardrobe(cabId);
    drag = {
      kind: 'furniture', id: cabId, startScreen: { x: e.clientX, y: e.clientY },
      startScene: scenePt, startTransform: t, edit: ports.history.begin(),
      origin: { x: cabinet.x, y: cabinet.y || 0, z: cabinet.z, angle: cabinet.angle }, moved: false, guides: [],
    };
    scheduleRefresh();
    return true;
  }

  /** Select a wall and get ready to move it square to its length. */
  function grabWall(wid: string, e: PointerEvent, scenePt: Point2D, t: ViewportTransform): boolean {
    const studio = ports.getStudio();
    const wall = studio?.walls.find(w => w.id === wid);
    const line = studio && wall && wallLine(studio, wall);
    if (line) {
      wallActionTarget = { wallId: wid, at: Math.max(0, Math.min(line.length,
        (scenePt.x - line.a.x) * line.ux + (scenePt.z - line.a.z) * line.uz)) };
    }
    ports.setSelection({ kind: 'wall', id: wid });
    drag = {
      kind: 'wall', id: wid, startScreen: { x: e.clientX, y: e.clientY },
      startScene: scenePt, startTransform: t, edit: ports.history.begin(), originalStudio: ports.getStudio()!,
      moved: false, guides: [], carry: ports.standingAgainst(wid),
    };
    scheduleRefresh();
    return true;
  }

  function onPointerMove(e: PointerEvent, target: Element): void {
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Two-finger pinch-to-zoom on touchscreens
    if (drag && drag.kind === 'pinch' && activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const curDist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
      const ratio = curDist / (drag.initialDist || 1);
      const nextZoom = Math.min(6.0, Math.max(0.15, (drag.initialZoom || 0.9) * ratio));
      ports.setTransform(prev => ({ ...prev, zoom: nextZoom }));
      scheduleRefresh();
      return;
    }

    const t = ports.getTransform();
    const { toScene } = createTransform(t);
    const rect = target.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    const currentScene = toScene(sx, sy);

    if (activeTool === 'wall' && wallDrawStart && drag?.kind !== 'pinch') {
      wallDrawCurrent = wallEnd(currentScene, t.zoom);
      scheduleRefresh();
      return;
    }

    if (!drag) return;
    const dxPx = e.clientX - drag.startScreen.x, dyPx = e.clientY - drag.startScreen.y;
    if (Math.hypot(dxPx, dyPx) > 3) drag.moved = true;
    if (!drag.moved) return;
    wallActionTarget = null;

    if (drag.kind === 'pan') {
      ports.setTransform(prev => ({
        ...prev,
        panX: drag!.startTransform.panX - dxPx / prev.zoom,
        panZ: drag!.startTransform.panZ - dyPx / prev.zoom,
      }));
      scheduleRefresh();
      return;
    }

    if (drag.kind === 'furniture') {
      const cabId = Number(drag.id);
      const cab = ports.getWardrobes().find(c => c.id === cabId);
      if (!cab) return;
      const origin = drag.origin!;
      ports.previewTranslation(cabId, { x: origin.x + currentScene.x - drag.startScene.x,
        y: origin.y, z: origin.z + currentScene.z - drag.startScene.z });
      scheduleRefresh();
      return;
    }

    const studio = ports.getStudio();
    if (!studio) return;

    if (drag.kind === 'corner') {
      const cid = String(drag.id);
      const original = drag.originalStudio!;
      const from = original.corners.find(c => c.id === cid);
      if (!from) return;
      const raw = { x: from.x + currentScene.x - drag.startScene.x, z: from.z + currentScene.z - drag.startScene.z };
      const snap = snapPlanCorner(original, cid, raw, t.zoom);
      const accepted = snap.room && !ports.studioProblem(snap.room);
      if (accepted) ports.previewStudio(snap.room!);
      drag.guides = accepted ? snap.guides : [];
      scheduleRefresh();
      return;
    }

    if (drag.kind === 'wall') {
      const wid = String(drag.id);
      const dxScene = currentScene.x - drag.startScene.x;
      const dzScene = currentScene.z - drag.startScene.z;
      const initialStudio = drag.originalStudio!;
      const targetWall = initialStudio.walls.find(x => x.id === wid);
      if (!targetWall) return;
      const line = wallLine(initialStudio, targetWall);
      if (!line) return;
      const proj = dxScene * line.nx + dzScene * line.nz;
      const now = studio.walls.find(w => w.id === wid);
      const currentLine = now && wallLine(studio, now);
      const before = currentLine ? (currentLine.a.x - line.a.x) * line.nx + (currentLine.a.z - line.a.z) * line.nz : 0;
      const result = furthestValid(f => moveWall(initialStudio, wid, before + (proj - before) * f),
        s => !ports.studioProblem(s, drag!.carry));
      if (result.room) ports.previewStudio(result.room, drag.carry);
      scheduleRefresh();
      return;
    }

    if (drag.kind === 'opening' || drag.kind === 'fixture') {
      const asset = { kind: drag.kind, id: String(drag.id) };
      ports.editStudio(s => slideWallAsset(s, drag!.originalStudio!, asset, drag!.startScene, currentScene), false, true);
      scheduleRefresh();
    }
  }

  function finishDrag(cancel = false) {
    const finished = drag;
    drag = null;
    if (finished && !finished.moved && !cancel) ports.tapped(finished.kind);
    if (!finished?.moved || !finished.edit) return;
    if (cancel || (finished.kind === 'furniture' && ports.settleCabinet(Number(finished.id)))) { finished.edit.cancel(); return; }
    ports.followCeilings();
    finished.edit.keep();
  }

  function onPointerUp(e?: PointerEvent, cancel = false): void {
    if (e) activePointers.delete(e.pointerId);
    else activePointers.clear();
    if (cancel) activePointers.clear();
    if (activePointers.size > 0) return;
    if (wallPress && !cancel) placeWallEnd();
    wallPress = null;
    finishDrag(cancel);
    scheduleRefresh();
  }

  function onWheel(e: WheelEvent, target: Element): void {
    e.preventDefault();
    const t = ports.getTransform();
    const rect = target.getBoundingClientRect();
    const mouseX = e.clientX - rect.left, mouseY = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.15 : 0.85;
    const nextZoom = Math.min(6.0, Math.max(0.15, t.zoom * factor));
    const { toScene } = createTransform(t);
    const sceneBefore = toScene(mouseX, mouseY);
    const cx = t.width / 2, cz = t.height / 2;
    const nextPanX = sceneBefore.x - (mouseX - cx) / nextZoom;
    const nextPanZ = sceneBefore.z - (mouseY - cz) / nextZoom;
    ports.setTransform(() => ({ ...t, zoom: nextZoom, panX: nextPanX, panZ: nextPanZ }));
    scheduleRefresh();
  }

  function setTool(tool: ToolMode) {
    activeTool = tool;
    wallActionTarget = null;
    wallDrawStart = null;
    wallDrawCurrent = null;
    wallPress = null;
    scheduleRefresh();
  }

  /** Takes back the first end of a wall that has no other yet; false when there is none. */
  function dropWallStart(): boolean {
    if (!wallDrawStart) return false;
    wallDrawStart = wallDrawCurrent = wallPress = null;
    scheduleRefresh();
    return true;
  }

  function cancelDrawing() {
    wallDrawStart = null;
    wallDrawCurrent = null;
    setTool('select');
  }

  return {
    onPointerDown, onPointerMove, onPointerUp, onWheel,
    isEditing: () => !!drag && drag.kind !== 'pan' && drag.kind !== 'pinch',
    extendWall, setTool, getTool: () => activeTool, cancelDrawing, dropWallStart,
    getWallDrawState: (): WallDraft | null => wallDrawStart && wallDrawCurrent ? { start: wallDrawStart, current: wallDrawCurrent } : null,
    getWallActionTarget: () => wallActionTarget,
    clearWallActionTarget: () => { wallActionTarget = null; scheduleRefresh(); },
    getGuides: () => drag?.guides ?? [],
  };
}
