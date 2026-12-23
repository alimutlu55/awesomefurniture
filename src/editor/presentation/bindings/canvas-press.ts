/** What a press on the picture takes hold of (canvas.js): the view, a tool that is on, a part of the room, or the chosen
 * piece, divider, board or fitting. */
import type { BoardFocus } from '../../../furniture/presentation/board-focus';
import type { createInteractionState } from '../../../editing/presentation/interaction-state.js';
import { fittingAtOpening } from '../../../view-3d/presentation/scene-picking.js';
import { releaseCanvasPointer } from './canvas-pointer-lifecycle.js';
import type { BindCanvasPointerdownPorts as Ports } from './canvas.ports';

/** A fitting held on the front of the piece: which it is, how far off its middle it is held, where that middle is and half its
 * size (cm). `started`: the pointer has gone far enough to carry it. */
interface FittingDrag {
  readonly from: { readonly i: number; readonly j: number };
  readonly offsetX: number; readonly offsetY: number; readonly cx: number; readonly cy: number; readonly hw: number; readonly hh: number;
  settling: boolean; started: boolean; readonly id: number;
}
/** What of a gesture under way the canvas reads; interaction-state.js begins with none of them. */
interface Gestures {
  drag: FittingDrag | null;
  readonly wardrobeGesture: { readonly moved: boolean; readonly follows: boolean } | null;
  readonly previewPlan: { readonly valid: boolean; readonly reason: string } | null;
}
export type Interaction = Omit<ReturnType<typeof createInteractionState>, keyof Gestures> & Gestures;
/** What a pointer volume of the furniture is of: a fitting or divider by its place in the piece. */
type Volume = { readonly wardrobe: number; readonly i: number; readonly j: number; readonly divider?: number };

/** Right or middle button: pan the view. */
export function startPan(state: Pick<Interaction, 'panGesture'>, canvas: HTMLCanvasElement, e: PointerEvent) {
  e.preventDefault();
  state.panGesture = { id: e.pointerId, x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
}

/** A second finger: what the first one held goes back where it was, and both of them move the view. */
export function handToView({ interactionState: state, interactions, camera, touch, room, kitchenArray, measure, resources }:
    Pick<Ports, 'interactions' | 'camera' | 'touch' | 'room' | 'kitchenArray' | 'measure' | 'resources'>
    & { readonly interactionState: Pick<Interaction, 'ptrs' | 'dividerGesture' | 'wardrobeGesture' | 'moved' | 'pd'> }) {
  touch.release();
  measure?.cancel();
  kitchenArray?.holdCancel();
  if (kitchenArray?.active()) kitchenArray.end(true);
  if (room?.dragging()) room.end(true);
  if (state.dividerGesture) interactions.finishDividerDrag(true);
  if (state.wardrobeGesture) interactions.finishWardrobeDrag(true);
  interactions.cancelMovement();
  camera.camRelease();
  // Finishing a surface/board drag releases its capture. The camera
  // now owns both live fingers, including the one just handed over.
  for (const id of state.ptrs.keys()) resources.cv.setPointerCapture(id);
  state.moved = 99;
  const [a, b] = [...state.ptrs.values()];
  state.pd = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

/** Whether the press is not for the furniture: a tool that is on has it, or the room. */
export function takenBefore({ measure, make, picker, doors, room, picking, renderState }:
    Pick<Ports, 'measure' | 'make' | 'picker' | 'doors' | 'room' | 'picking' | 'renderState'>, e: PointerEvent): boolean {
  // Measuring: a press on a surface starts a measure there (measure-tool.ts); off every surface the drag turns the view.
  if (measure?.grab(e)) return true;
  // In Make nothing is dragged: a drag turns the view and a tap picks a part, as on empty space. So while picking pieces,
  // and in Fronts, where a tap hangs or chooses a door (door-mode.ts).
  if (make?.active || picker?.active() || doors?.active()) return true;
  // The selected room surface moves unless furniture is in front of it.
  return !!room?.grab(e, picking.cast(e, renderState.allHits));
}

/** What the press is on: the chosen fitting or divider (`part`), or else the piece under the pointer (`piece`). Two selection
 * layers: only the furniture layer may move the whole piece. Inside it, only the chosen fitting or board is draggable. */
export function pressedOn({ picking, renderState, selectionState, model }: Pick<Ports, 'picking' | 'renderState' | 'selectionState' | 'model'>,
    e: PointerEvent): { readonly part: Volume | null; readonly piece?: number | undefined } {
  const opening = picking.cast(e, renderState.allHits), fitting = selectionState.focusOn && !selectionState.shapeEditing ? picking.cast(e, renderState.ihits) : null;
  const volume = fittingAtOpening(opening, fitting) ? fitting!.object.userData as Volume : null;
  if (volume && volume.wardrobe === model.scene.activeWardrobe && isChosen(volume, model.activeCabinet().chosen)) return { part: volume };
  // The piece moves once the pointer moves, so a tap on it still chooses what is under it. Its frame counts as the piece.
  return { part: null, piece: selectionState.shapeEditing ? undefined : opening?.object.userData.wardrobe ?? picking.pieceAt(e) };
}
const isChosen = (volume: Volume, chosen: ReturnType<Ports['model']['activeCabinet']>['chosen']) =>
  volume.divider !== undefined ? chosen.divider === volume.divider : chosen.divider < 0 && chosen.bay === volume.i && chosen.item === volume.j;

type HoldPorts = Pick<Ports, 'picking' | 'geometry' | 'renderState' | 'selectionState' | 'model' | 'resources' | 'interactions'>
  & { readonly interactionState: Pick<Interaction, 'ptrs' | 'drag'>; readonly boards: ReturnType<typeof import('../../../furniture/presentation/board-focus').createBoardFocus> };
/** The chosen divider, shelf board or fitting is held where it is, unless a front that is not open covers it. */
export function holdPart(ports: HoldPorts, e: PointerEvent, part: Volume) {
  const { picking, model, interactions, geometry } = ports, cabinet = model.activeCabinet(), point = picking.frontPoint(e);
  if (point && picking.frontBlocks(cabinet, point.x, point.y)) return;
  if (part.divider !== undefined) {
    // The chosen divider is dragged where it is.
    interactions.beginDividerDrag(e, part.divider);
    return;
  }
  const g = geometry.itemGeom(part.i, part.j);
  if (!g || holdBoard(ports, e, part.i, point)) return;
  // Cut fittings use an extruded outline with its mesh at the origin.
  // Grabbing is measured from the model, independent of mesh shape.
  const cx = (g.x0 + g.x1) / 2 - cabinet.state.w / 2, cy = (g.y0 + g.y1) / 2;
  ports.interactionState.drag = { from: { i: part.i, j: part.j }, offsetX: point ? point.x - cx : 0, offsetY: point ? point.y - cy : 0,
    cx, cy, hw: g.w / 2, hh: g.h / 2, settling: false, started: false, id: e.pointerId };
}

/** A chosen shelf board is dragged as the edge it lies on (board-focus.ts); the room under it is not moved. Answers whether
 * the press was on it. */
function holdBoard({ boards, selectionState, model, renderState, interactionState, resources, interactions }: HoldPorts, e: PointerEvent, bay: number, point: { x: number; y: number } | null): boolean {
  const piece = model.activeCabinet(), board: BoardFocus | null = boards.chosenBoard(selectionState, model.scene.activeWardrobe, piece, renderState.buildStamp);
  if (!board || !point || boards.boardUnder(piece.state, bay, point)?.edge !== board.edge) return false;
  const grip = renderState.itemEdgeHandles.find((h: HTMLElement) => h.dataset.edge === board.edge);
  if (!grip) return false;
  // The handle owns the press from here, as when it is pressed itself: the canvas lets the pointer go.
  releaseCanvasPointer(interactionState, resources.cv, e.pointerId);
  interactions.beginItemEdgeResize(e, board.edge, grip);
  return true;
}
