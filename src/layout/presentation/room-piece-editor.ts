import type { Studio } from '../../design/domain/studio/studio';
import { ROOM_PIECE_FAMILIES, roomOf, roomPieceKey, studioPiece } from '../domain/pieces/pieces';
import { Fixture } from '../domain/pieces/fixture-piece';
import type { PieceKey, PieceTarget, Pose } from '../domain/pieces/piece-model';
import { pieceAxes, piecePoint } from '../../kit/domain/pieces/piece-motion';
import type { RoomSelection } from '../../view-3d/presentation/studio-renderer';
import type { Guide } from '../../room/presentation/studio-drag';
import type { RoomHandle, RoomMeasure } from '../../room/presentation/studio-editor.ports';
import { TURN_KEY_STEP, bearing, sweptAngle, type TurnStart } from './turn-gesture';
import { turnHandleIn } from '../../furniture/domain/pieces/turn-handle';
import { createFixtureMeasures } from './fixture-measures';
import { measureNumber, unitSuffix } from '../../kit/presentation/editor-format.js';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

type Point = { x: number; y: number; z: number };
type Commands = Readonly<Pick<ReturnType<typeof import('../application/commands/piece-commands').createPieceCommands>,
  'dragPiece' | 'previewPiece' | 'commitPiece' | 'duplicatePiece' | 'removePiece'>>;
interface Drag {
  key: PieceKey; pointer: number; target: HTMLElement; snapshot: string; original: Studio;
  /** Where it was grabbed: on the floor, on its body, and on screen. */
  ground: Point | null; at: Point; client: { x: number; y: number };
  moved: boolean; lock: PieceTarget | null; guides: Guide[]; reason: string | null;
  /** Set while it is turned by its turn handle rather than moved. */
  turn?: TurnStart;
}

export interface RoomPieceEditorPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
  readonly model: Pick<ReturnType<typeof import('../../editing/application/projects/editor-model.js').createEditorModel>, 'scene' | 'snapshot' | 'restore'>;
  readonly sceneCommands: Commands;
  readonly history: { checkpoint(snapshot: string): void };
  readonly picking: { groundPoint(e: PointerEvent): Point | null; screenPoint(p: Point): { x: number; y: number } };
  readonly selection: () => RoomSelection;
  readonly callbacks: {
    select(next: RoomSelection): void;
    /** The piece moved during a drag: redraw the room and its measures, nothing else. */
    redraw(): void;
    refresh(): void;
    histUI(): void;
  };
}

/** The piece a 3D hit belongs to: its model is tagged `studio<Family>` with its id. */
export function hitPieceKey(data: Record<string, unknown>): PieceKey | null {
  for (const family of ROOM_PIECE_FAMILIES) {
    const id = data['studio' + family[0]!.toUpperCase() + family.slice(1)];
    if (typeof id === 'string') return { family, id };
  }
  return null;
}
const text = (v: number) => measureNumber(Math.round(v * 10) / 10) + unitSuffix();

/** Moving and turning the room's own pieces, one tool for every kind, built from what the piece can do: it is dragged by
 * its body across the floor (a bed, a rug) or along its wall (a toilet), lining up as its rules say (Shift moves freely),
 * goes as far as the room allows, says why it stopped and takes one undo step. A turnable piece has the wardrobe's turn
 * handle. Arrow keys slide it 1 cm (10 with Shift), R turns it, the toolbar duplicates and removes it. */
export function createRoomPieceEditor({ model, sceneCommands, history, picking, selection, callbacks, studioCtx }: RoomPieceEditorPorts) {
  requireStudioCtx(studioCtx, 'createRoomPieceEditor');
  const { fixtureMeasures } = createFixtureMeasures({ studioCtx });
  let drag: Drag | null = null;
  const room = () => model.scene.studio;
  const selectedKey = () => roomPieceKey(selection());
  const selected = (studio = room()) => { const key = selectedKey(); return key ? studioPiece(studioCtx, studio, key) : undefined; };
  const select = (key: PieceKey | null) => callbacks.select(key ? { kind: key.family, id: key.id } as RoomSelection : null);

  function start(e: PointerEvent, key: PieceKey, target: HTMLElement, at: Point) {
    const studio = room()!;
    e.preventDefault();
    e.stopPropagation();
    drag = { key, pointer: e.pointerId, target, snapshot: model.snapshot(), original: studio, ground: picking.groundPoint(e), at: { ...at },
      client: { x: e.clientX, y: e.clientY }, moved: false, lock: null, guides: [], reason: null };
    try { target.setPointerCapture(e.pointerId); } catch { /* the canvas keeps the gesture */ }
    return drag;
  }

  /** Grabs a piece by its body: selects it if another part was selected, and starts a drag that moves once the pointer does. */
  function grab(e: PointerEvent, hit: { point: Point; object: { userData: Record<string, unknown> } }, target: HTMLElement) {
    const studio = room(), key = hitPieceKey(hit.object.userData);
    if (!studio || !key || e.button > 0 || !studioPiece(studioCtx, studio, key)) return false;
    const now = selectedKey();
    if (now?.family !== key.family || now.id !== key.id) select(key);
    start(e, key, target, hit.point);
    return true;
  }

  /** Starts turning the selected piece by its turn handle, as a wardrobe is turned: the pointer sweeps round its middle. */
  function beginTurn(e: PointerEvent, target: HTMLElement) {
    const studio = room(), key = selectedKey(), piece = selected(studio);
    if (!studio || !key || !piece?.capabilities.turnable || e.button > 0) return;
    const b = piece.body(studio), centre = { x: b.x, z: b.z }, g = start(e, key, target, { x: b.x, y: 0, z: b.z });
    g.turn = { angle: b.angle, centre, polar: bearing(centre, g.ground), x: e.clientX, spatial: !!g.ground };
    target.classList.add('rotating');
  }

  /** Pointer travel along a piece's own width, in centimetres, measured on screen at the point it was grabbed. */
  function along(e: PointerEvent, g: Drag, angle: number) {
    const { u } = pieceAxes(angle), a = picking.screenPoint(g.at), b = picking.screenPoint({ x: g.at.x + u.x * 50, y: g.at.y, z: g.at.z + u.z * 50 });
    const sx = (b.x - a.x) / 50, sy = (b.y - a.y) / 50, len2 = sx * sx + sy * sy;
    return len2 < 1e-4 ? 0 : ((e.clientX - g.client.x) * sx + (e.clientY - g.client.y) * sy) / len2;
  }

  /** Where the pointer asks the piece to go: on the floor under it, or along its wall. */
  function aimed(e: PointerEvent, g: Drag): Pose | null {
    const piece = studioPiece(studioCtx, g.original, g.key), b = piece?.body(g.original);
    if (!piece || !b) return null;
    if (piece.dragsOn(g.original) === 'floor') {
      const p = picking.groundPoint(e);
      return p && g.ground ? { x: b.x + p.x - g.ground.x, z: b.z + p.z - g.ground.z, angle: b.angle } : null;
    }
    return { ...piecePoint(b, along(e, g, b.angle), 0), angle: b.angle };
  }

  function move(e: PointerEvent) {
    const g = drag;
    if (!g || e.pointerId !== g.pointer) return;
    if (g.turn) {
      const raw = sweptAngle(g.turn, picking.groundPoint(e), e.clientX);
      g.moved = g.moved || Math.abs(raw - g.turn.angle) > 2;
      if (g.moved) sceneCommands.previewPiece(g.key, { action: 'turn', angle: raw, free: e.shiftKey });
      callbacks.redraw();
      return;
    }
    if (!g.moved && Math.hypot(e.clientX - g.client.x, e.clientY - g.client.y) < 4) return;
    g.moved = true;
    const to = aimed(e, g), result = to && sceneCommands.dragPiece(g.key, g.original, to, { lock: g.lock, free: e.shiftKey, format: text });
    if (!result) return;
    g.lock = result.lock;
    g.guides = [...result.guides];
    g.reason = result.reason;
    if (result.studio) model.scene.studio = result.studio;
    callbacks.redraw();
  }

  /** Ends a drag: one undo step if it moved. Returns whether it moved, so a tap is left to selection. */
  function end(cancel = false) {
    const g = drag;
    if (!g) return false;
    drag = null;
    g.target.classList.remove('rotating');
    try { if (g.target.hasPointerCapture(g.pointer)) g.target.releasePointerCapture(g.pointer); } catch { /* released already */ }
    if (cancel) { model.restore(g.snapshot); callbacks.refresh(); return g.moved; }
    if (!g.moved) return false;
    if (JSON.stringify(room()) !== JSON.stringify(g.original)) { history.checkpoint(g.snapshot); callbacks.histUI(); }
    callbacks.refresh();
    return true;
  }

  /** Slides the selected piece `across` centimetres along its width and `out` towards its front (a wall piece only along). */
  function nudge(across: number, out: number) {
    const studio = room(), key = selectedKey(), piece = selected(studio);
    if (!studio || !key || !piece || (!across && (!out || piece.dragsOn(studio) !== 'floor'))) return false;
    const b = piece.body(studio), to = { ...piecePoint(b, across, piece.dragsOn(studio) === 'floor' ? out : 0), angle: b.angle };
    if (!sceneCommands.commitPiece(key, { action: 'move', to, free: true })) return false;
    callbacks.refresh();
    return true;
  }

  /** The turn handle of a selected turnable piece, on its ring at the front left, as a wardrobe's is. */
  function handles(): RoomHandle[] {
    const studio = room(), piece = selected(studio);
    if (!studio || !piece?.capabilities.turnable) return [];
    const b = piece.body(studio), p = turnHandleIn(b);
    return [{ key: 'turn:' + piece.key.id, kind: 'turn', id: piece.key.id, x: p.x, y: p.y, z: p.z, label: 'Turn the ' + piece.noun, angle: b.angle }];
  }
  /** Arrow keys on its turn handle turn it 15° (Shift: 1°), as on a wardrobe's. */
  function turnBy(key: string, shift: boolean) {
    const studio = room(), piece = selected(studio);
    if (!studio || !piece?.capabilities.turnable || (key !== 'ArrowLeft' && key !== 'ArrowRight')) return false;
    const step = (shift ? 1 : TURN_KEY_STEP) * (key === 'ArrowLeft' ? -1 : 1);
    if (!sceneCommands.commitPiece(piece.key, { action: 'turn', angle: piece.body(studio).angle + step, free: true })) return false;
    callbacks.refresh();
    return true;
  }

  /** Toolbar commands for the selected piece: Duplicate, Remove and, when it turns, Turn 90°. Whether it handled the key. */
  function act(action: string) {
    const key = selectedKey(), piece = selected();
    if (!key || !piece) return false;
    if (action === 'duplicate') {
      const copy = sceneCommands.duplicatePiece(key);
      if (copy) select(copy);
    } else if (action === 'remove') {
      if (sceneCommands.removePiece(key)) select(null);
    } else if (action === 'turn' && piece.capabilities.turnable) sceneCommands.commitPiece(key, { action: 'turn' });
    else return false;
    callbacks.refresh();
    return true;
  }

  /** What a person reads for a selected or dragged piece: the free floor on each side, amber where it is less than a
   * person needs (the gaps every piece shares); a piece against a wall reads its gaps along that wall. */
  function measures(): RoomMeasure[] {
    const studio = room(), piece = selected(studio);
    if (!studio || !piece || !piece.blocks) return [];
    const scene = roomOf(studioCtx, studio, model.scene.wardrobes);
    if (piece instanceof Fixture) return fixtureMeasures(scene, piece.data, !!drag?.moved);
    return piece.gaps(scene).map(g => ({ a: g.from, b: g.to, text: text(g.distance), ...(g.short ? { tone: 'warn' as const } : {}) }));
  }

  /** Why a drag stopped, over the middle of the piece's front. */
  const reason = () => {
    const studio = room(), piece = drag?.reason ? selected(studio) : undefined;
    if (!studio || !piece || !drag?.reason) return null;
    const b = piece.body(studio), { f } = pieceAxes(b.angle);
    return { text: drag.reason, x: b.x + f.x * b.depth / 2, y: Math.max(b.y + b.height, 40) + 20, z: b.z + f.z * b.depth / 2 };
  };

  return {
    grab, beginTurn, handles, turnBy, move, end, nudge, act, reason, measures,
    selected: () => !!selected(),
    dragging: () => drag !== null,
    // A turn keeps its turn handle on show; a move keeps the piece's.
    dragKey: () => drag?.moved ? (drag.turn ? 'turn:' : drag.key.family + ':') + drag.key.id : null,
    guides: () => drag?.guides ?? [],
  };
}
