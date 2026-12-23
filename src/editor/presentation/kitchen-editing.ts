import type { DesignHistory } from '../../editing/application/history/design-edits';
import type { Changes } from '../../editing/application/changes';
import type { Selection } from '../../editing/application/selection';
import { catalogPlacement } from '../../room/presentation/catalog-drag';
import { createKitchenPanel } from '../../furniture/presentation/kitchen-panel';
import { createKitchenArrayGesture } from '../../layout/presentation/kitchen-array-gesture';
import { createTactileFeedback } from '../../kit/presentation/tactile-feedback';
import { withRunFitOffer, type RunFitOfferPorts } from '../../layout/presentation/run-fit-offer';

type Panel = Parameters<typeof createKitchenPanel>[0];
type Gesture = Parameters<typeof createKitchenArrayGesture>[0];
type SceneCommands = ReturnType<typeof import('../../layout/application/commands/scene-commands').createSceneCommands>;

export interface KitchenEditingPorts {
  readonly dom: Panel['dom'];
  readonly model: Gesture['model'] & RunFitOfferPorts['model'];
  readonly sceneCommands: Gesture['sceneCommands'] & Pick<SceneCommands, 'addKitchenUnit'>;
  readonly history: Pick<DesignHistory, 'checkpoint' | 'replaceWith'>;
  readonly lifetime: Gesture['lifetime'] & RunFitOfferPorts['lifetime'] & { cleanup(dispose: () => void): void };
  readonly picking: Gesture['picking'];
  readonly renderState: Gesture['renderState'];
  /** The camera and its canvas, and what the camera looks at: where a unit added from Add furniture goes. */
  readonly resources: { readonly cam: Parameters<typeof catalogPlacement>[1]; readonly cv: Parameters<typeof catalogPlacement>[2] };
  readonly cameraState: { readonly tgt: NonNullable<Parameters<typeof catalogPlacement>[3]> };
  readonly selectionState: Pick<Selection, 'viewMode' | 'focusOn' | 'room' | 'toFurniture'>;
  readonly changes: Changes;
  readonly offer: Panel['offer'];
  readonly studioCtx: RunFitOfferPorts['studioCtx'];
  readonly rendering: { build(): void };
  readonly inspector: { hidePop(): void };
  readonly shell: RunFitOfferPorts['shell'];
  readonly track: ((event: 'kitchen_array_committed', properties: { copies_added: number }) => void) & RunFitOfferPorts['track'];
}

/** The editor's kitchen parts: the Cabinets panel, whose new unit is selected, ready for Add item, the pull-out
 * gesture that copies a unit along its run, and Fit to wall, drawn with the panel (run-fit-offer.ts). */
export function mountKitchenEditing(ports: KitchenEditingPorts) {
  const { dom, model, sceneCommands, history, lifetime, picking, renderState, resources, cameraState, selectionState, changes, offer, studioCtx,
  rendering, inspector, shell, track } = ports;
  const kitchenPanel = createKitchenPanel({ studioCtx, dom, add: (preset, empty) => {
    // From a selected cabinet's Add it joins that cabinet; from Add furniture it goes on the wall in view.
    const beside = dom.$('#pop2').dataset.addContext === 'kitchen';
    return changes.together(() => {
      const unit = sceneCommands.addKitchenUnit(preset, { ...catalogPlacement(model.scene.studio, resources.cam, resources.cv, cameraState.tgt), beside, ...(empty ? { empty } : {}) });
      if (!unit) return false;
      inspector.hidePop();
      selectionState.toFurniture({ deep: true, shapeEditing: false });
      return true;
    });
  }, offer });
  // Pull-to-array: copies of a kitchen unit pulled out from its side or after a long press.
  const arrayFeedback = createTactileFeedback(dom);
  const kitchenArray = createKitchenArrayGesture({ studioCtx, dom, model, sceneCommands, history, lifetime, picking, renderState,
    callbacks: { rebuild: () => rendering.build(), finished: changes.tell,
      added: count => { track('kitchen_array_committed', { copies_added: count }); }, toast: message => shell.toast(message), tick: count => arrayFeedback.tick(count) } });
  lifetime.cleanup(() => kitchenArray.dispose());
  return { kitchenPanel: withRunFitOffer(kitchenPanel, { dom, model, history, studioCtx, lifetime, selectionState, shell, track }), kitchenArray };
}
