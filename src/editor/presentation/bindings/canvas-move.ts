/** What a move of the pointer over the picture does (canvas.js): it goes to the gesture under way, carries the fitting that is
 * held, turns or shifts the view, or only points. */
import { pointerTapSlop } from '../../../editing/presentation/interaction-state.js';
import type { Interaction } from './canvas-press';
import type { BindCanvasPointermovePorts as Ports } from './canvas.ports';

interface Moving<Keys extends keyof Interaction> { readonly interactionState: Pick<Interaction, Keys> }

/** The gesture under way takes every move. Answers whether one did. */
export function gestureMoves({ measure, room, interactionState: state, interactions, kitchenArray, camera, touch }: Pick<Ports, 'measure' | 'room' | 'interactions' | 'kitchenArray' | 'camera' | 'touch'>
    & Moving<'dividerGesture' | 'panGesture' | 'rotationGesture' | 'wardrobeGesture' | 'ptrs'>, e: PointerEvent): boolean {
  if (measure?.dragging()) { measure.move(e); return true; }
  if (room?.dragging()) { room.move(e); return true; }
  if (state.dividerGesture) { interactions.moveDividerDrag(e); return true; }
  if (kitchenArray?.active()) { kitchenArray.move(e.clientX, e.clientY); return true; }
  kitchenArray?.holdMoved(e.clientX, e.clientY);
  const pan = state.panGesture;
  if (pan?.id === e.pointerId) {
    camera.panBy(e.clientX - pan.x, e.clientY - pan.y);
    pan.x = e.clientX;
    pan.y = e.clientY;
    return true;
  }
  if (state.rotationGesture) { interactions.rotateFromPointer(e); return true; }
  if (!state.wardrobeGesture) return false;
  if (state.ptrs.has(e.pointerId)) state.ptrs.set(e.pointerId, e);
  interactions.moveWardrobeFromPointer(e);
  // Its drag may have ended with that move.
  if (e.pointerType === 'touch' && state.wardrobeGesture?.follows) touch.followEdge(e, interactions.moveWardrobeFromPointer, () => !!state.wardrobeGesture?.follows);
  return true;
}

/** The pointer is not down: a fitting carried by taps follows it, and otherwise it points at a front or at the furniture. */
export function pointAt({ interactionState, interactions, doors, make }: Pick<Ports, 'interactions' | 'doors' | 'make'> & Moving<'moveMode'>, e: PointerEvent) {
  if (interactionState.moveMode) interactions.previewAt(e);
  else if (doors?.active()) doors.hover(e);
  else if (!make?.active) interactions.hover(e);
}

/** One pointer down, with nothing under way: it carries the fitting that is held, or turns the view once it is no tap any more.
 * `last`: the pointer's event before this one. */
export function dragOne(ports: ViewPorts & CarryPorts & Moving<'moveMode'>, e: PointerEvent, last: PointerEvent) {
  const { interactionState: state, interactions } = ports;
  if (state.drag) {
    if (state.moved < 6) return;
    if (!state.drag.started) startCarrying(ports, state.drag);
    interactions.previewAt(e);
  }
  else if (state.moveMode) interactions.previewAt(e);
  else if (state.moved >= pointerTapSlop(e)) moveView(ports, e, e.clientX - last.clientX, e.clientY - last.clientY);
}

type CarryPorts = Pick<Ports, 'dom' | 'camera' | 'inspector' | 'rendering' | 'cameraState' | 'interactions'> & Moving<'drag' | 'moved' | 'panelWasOpen'>;
/** The fitting leaves its place: the view stands still, and its panel is put away until it is let go. */
function startCarrying({ dom, camera, inspector, rendering, cameraState, interactionState }: CarryPorts, drag: NonNullable<Interaction['drag']>) {
  drag.started = true;
  drag.settling = false;
  interactionState.panelWasOpen = dom.$('#pop3').classList.contains('show');
  camera.camRelease();
  inspector.hidePop();
  cameraState.vsT = cameraState.vs;
  cameraState.vzT = cameraState.vz;
  rendering.clearSettling();
}

type ViewPorts = Pick<Ports, 'camera' | 'touch' | 'cameraState' | 'inspector' | 'make'>;
/** The view goes with the pointer. */
function moveView({ camera, touch, cameraState, inspector, make }: ViewPorts, e: PointerEvent, dx: number, dy: number) {
  // Shift-drag on empty space pans, for trackpads without a right button.
  if (e.shiftKey) camera.panBy(dx, dy);
  // A finger turns the view around what is in the middle of it, keeping to its direction (touch-camera.ts).
  else if (e.pointerType === 'touch') touch.turn(dx, dy);
  else {
    cameraState.az -= dx * .007;
    cameraState.el = Math.max(0, Math.min(1.35, cameraState.el + dy * .007));
  }
  // Make's panel (a part, the assembly film) stays open while the view turns or pans.
  if (!make?.active) inspector.hidePop();
}

/** The pointer is where it is now; two fingers together move the view. */
export function keepPointer({ interactionState: state, touch }: Pick<Ports, 'touch'> & Moving<'ptrs' | 'pd' | 'moved'>, e: PointerEvent) {
  const before = state.ptrs.size === 2 ? [...state.ptrs.values()] : null;
  state.ptrs.set(e.pointerId, e);
  if (state.ptrs.size !== 2) return;
  const [a, b] = [...state.ptrs.values()];
  // Two fingers moving together pan the view while they pinch, which zooms about the point between them.
  if (before) touch.pinch([before[0], before[1]], [a, b]);
  state.pd = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  state.moved = 99;
}
