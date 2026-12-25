import type { Studio } from '../../design/domain/studio/studio';
import type { CabinetData } from '../domain/pieces/pieces';
import { roomOf, roomPieceKey, studioPiece } from '../domain/pieces/pieces';
import type { PieceKey, PieceTarget, Pose } from '../domain/pieces/piece-model';
import { pieceAxes, piecePoint } from '../../kit/domain/pieces/piece-motion';
import type { DesignHistory } from '../../editing/application/history/design-edits';
import type { OpenEdit } from '../../editing/application/history/open-edit';
import type { RoomSelection } from '../../editing/application/room-selection';
import { createTransform, type Point2D, type ViewportTransform } from '../../room/presentation/studio-2d-canvas';
import type { Guide } from '../../room/presentation/studio-drag';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

interface PlanPiecePorts {
  readonly model: { scene: { studio?: Studio | undefined; wardrobes: readonly CabinetData[] } };
  readonly sceneCommands: Pick<ReturnType<typeof import('../application/commands/piece-commands').createPieceCommands>, 'dragPiece'>;
  readonly history: Pick<DesignHistory, 'begin'>;
  transform(): ViewportTransform;
  /** Whether the room, and with it these pieces, can be taken hold of now (editing/application/layer.ts). */
  roomOpen(): boolean;
  selection(): RoomSelection;
  select(next: RoomSelection): void;
  /** Draws the plan again. */
  render(): void;
}

/** The room piece a plan element draws: `data-<family>-id` on its group. */
function planPieceKey(target: Element): PieceKey | null {
  const el = target.closest('[data-furnishing-id],[data-fixture-id]');
  const attr = el && [...el.attributes].find(a => /^data-[a-z]+-id$/.test(a.name));
  return attr ? roomPieceKey({ kind: attr.name.slice(5, -3), id: attr.value } as RoomSelection) : null;
}

/** Dragging a room piece on the plan by its footprint, with the same rules as on the model: a bed across the floor,
 * flush and lined up against a wall it comes near, a toilet along its wall; as far as the room allows, one undo step.
 * Shift moves freely; a tap only selects it. */
export function createPlanPieces(studioCtx: StudioContext, ports: PlanPiecePorts) {
  requireStudioCtx(studioCtx, 'createPlanPieces');
  let drag: { key: PieceKey; pointer: number; start: Point2D; client: Point2D; original: Studio; edit: OpenEdit; moved: boolean; lock: PieceTarget | null; guides: Guide[] } | null = null;
  const point = (e: PointerEvent, svg: Element) => {
    const r = svg.getBoundingClientRect();
    return createTransform(ports.transform()).toScene(e.clientX - r.left, e.clientY - r.top);
  };
  function finish(cancel = false) {
    const g = drag;
    if (!g) return false;
    drag = null;
    if (cancel) g.edit.cancel(); else g.edit.keep();
    return true;
  }
  return {
    active: () => !!drag,
    guides: () => drag?.guides ?? [],
    down(e: PointerEvent, svg: Element) {
      const key = ports.roomOpen() ? planPieceKey(e.target as Element) : null, studio = ports.model.scene.studio;
      if (!key || e.button !== 0 || !studioPiece(studioCtx, studio, key)) return false;
      const now = roomPieceKey(ports.selection());
      if (now?.family !== key.family || now.id !== key.id) ports.select({ kind: key.family, id: key.id } as RoomSelection);
      drag = { key, pointer: e.pointerId, start: point(e, svg), client: { x: e.clientX, z: e.clientY }, original: studio!, edit: ports.history.begin(), moved: false, lock: null, guides: [] };
      ports.render();
      return true;
    },
    move(e: PointerEvent, svg: Element) {
      const g = drag;
      if (!g || e.pointerId !== g.pointer) return;
      if (!g.moved && Math.hypot(e.clientX - g.client.x, e.clientY - g.client.z) < 4) return;
      g.moved = true;
      const piece = studioPiece(studioCtx, g.original, g.key), p = point(e, svg);
      if (!piece) return;
      const b = piece.body(g.original), dx = p.x - g.start.x, dz = p.z - g.start.z, { u } = pieceAxes(b.angle);
      // Across the floor, or along its wall: the pointer's travel along the piece's own width.
      const to: Pose = piece.dragsOn(roomOf(studioCtx, g.original)) === 'floor' ? { x: b.x + dx, z: b.z + dz, angle: b.angle } : { ...piecePoint(b, dx * u.x + dz * u.z, 0), angle: b.angle };
      const result = ports.sceneCommands.dragPiece(g.key, g.original, to, { lock: g.lock, free: e.shiftKey, tolerance: 5 / Math.max(.2, ports.transform().zoom) + 2 });
      if (!result) return;
      g.lock = result.lock;
      g.guides = [...result.guides];
      if (result.studio) ports.model.scene.studio = result.studio;
      g.edit.show();
    },
    finish,
  };
}
