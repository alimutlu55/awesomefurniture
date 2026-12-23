/** What letting the pointer go over the picture does (canvas.js): it ends the gesture under way, puts down the fitting that was
 * carried, or was a tap. */
import type { Interaction } from './canvas-press';
import type { BindCanvasPointerupPorts as Ports } from './canvas.ports';

interface Releasing<Keys extends keyof Interaction> { readonly interactionState: Pick<Interaction, Keys> }

/** The gesture under way ends. Answers whether one did: the release is then nothing else. `pan`: it held the view. */
export function gestureEnds({ kitchenArray, measure, room, interactions, interactionState: state }: Pick<Ports, 'kitchenArray' | 'measure' | 'room' | 'interactions'>
    & Releasing<'panGesture' | 'dividerGesture' | 'rotationClick' | 'wardrobeGesture'>, e: PointerEvent, pan: boolean): boolean {
  if (kitchenArray?.active()) { kitchenArray.end(); return true; }
  if (measure?.dragging()) { measure.end(); return true; }
  // A tap on the selected part (no drag) selects what is under the pointer, as any tap does.
  if (room?.dragging()) {
    if (!room.end()) interactions.pick(e);
    return true;
  }
  if (pan) { state.panGesture = null; return true; }
  if (state.dividerGesture) { interactions.finishDividerDrag(); return true; }
  if (state.rotationClick) { state.rotationClick = false; return true; }
  if (!state.wardrobeGesture) return false;
  const changed = state.wardrobeGesture.moved;
  interactions.finishWardrobeDrag();
  if (!changed) interactions.pick(e);
  return true;
}

type PlacePorts = Pick<Ports, 'interactions' | 'shell'> & Releasing<'previewPlan'>;
/** A fitting that was carried stands where it is let go, or goes back and says why. */
export function putDown({ interactions, shell, interactionState }: PlacePorts, e: PointerEvent) {
  interactions.previewAt(e);
  const plan = interactionState.previewPlan;
  interactions.cancelMovement();
  if (plan?.valid) interactions.commitItemMove(plan);
  else shell.toast(plan?.reason || 'Move cancelled.');
}

/** A tap: a fitting carried by taps goes there, a tool that is on takes it, and otherwise it chooses what is under it. */
export function tap(ports: PlacePorts & Pick<Ports, 'make' | 'picker' | 'doors'> & Releasing<'moveMode'>, e: PointerEvent) {
  const { interactionState, interactions, make, picker, doors } = ports;
  if (interactionState.moveMode) placeHere(ports, e);
  else if (make?.active) make.pick(e);
  // While picking pieces for a finish, a tap picks the piece under it or lets it go.
  else if (picker?.tap(e)) { /* picked */ }
  // With Fronts open, a tap chooses a column of the piece's front; the panel stays (shell-bindings.js).
  else if (doors?.tap(e)) e.preventDefault();
  else interactions.pick(e);
}
/** The fitting carried by taps goes where the tap is; where it cannot, it says why and is still carried. */
function placeHere({ interactions, shell, interactionState }: PlacePorts, e: PointerEvent) {
  interactions.previewAt(e);
  const plan = interactionState.previewPlan;
  if (plan?.valid) {
    interactions.cancelMovement();
    interactions.commitItemMove(plan);
  }
  else shell.toast(plan?.reason || 'Choose a destination.');
}
