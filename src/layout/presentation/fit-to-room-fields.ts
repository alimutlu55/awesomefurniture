import { furnitureKind } from '../../design/domain/furniture/furniture-traits';
import { lengthWithUnit } from '../../kit/presentation/length-unit-state';
import type { BindFitToRoomPorts } from './fit-to-room-fields.ports';

const mounted = new WeakMap<BindFitToRoomPorts['dom'], { readonly root: HTMLElement; readonly sceneCommands: BindFitToRoomPorts['sceneCommands'] }>();

/**
 * Size's two taps that fit the chosen piece into its room (wall-fit.ts): between its walls, and up to the ceiling. Each
 * is there only where it changes the piece, is one undo step, and puts on the filler strips the fit needs, which are then
 * set in Legs & top (wall-strip-rows.ts).
 */
export function bindFitToRoomFields({ dom, model, inspector, sceneCommands, lifetime, shell, track }: BindFitToRoomPorts) {
  const root = dom.document.createElement('div');
  root.className = 'fit-to-room'; root.hidden = true;
  root.innerHTML = '<button type="button" class="fill-gap" id="fit-walls" hidden></button><button type="button" class="fill-gap" id="fit-ceiling" hidden></button>';
  dom.$('#sliders').after(root);
  mounted.set(dom, { root, sceneCommands });
  /** One tap: the piece fitted, said and counted. */
  const fit = (to: 'walls' | 'ceiling', run: () => boolean, said: string | undefined) => {
    const { state } = model.activeCabinet(), before = Object.keys(state.wallStrips ?? {}).length;
    if (!run()) return;
    if (said) shell.toast(said, undefined, 4000);
    track?.('piece_fitted_to_room', { to, from: 'size', product: furnitureKind(state), strips_added: Object.keys(state.wallStrips ?? {}).length - before });
    inspector.update(true);
  };
  lifetime.listen(dom.$('#fit-walls'), 'click', () => {
    const between = sceneCommands.fillOffer()?.between;
    fit('walls', () => sceneCommands.fillSpace(), between === 'walls' ? 'Fitted between the walls.' : between === 'wall' ? 'Fitted to the wall.' : undefined);
  });
  lifetime.listen(dom.$('#fit-ceiling'), 'click', () => { fit('ceiling', () => sceneCommands.fillHeight(), 'Fitted up to the ceiling.'); });
}

/** Shows the taps for the chosen piece (resize-fields.js calls it with Size's other fields). One the room does not allow
 * says why when it is pressed. */
export function syncFitToRoomFields(dom: BindFitToRoomPorts['dom']) {
  const held = mounted.get(dom);
  if (!held) return;
  const { root, sceneCommands } = held, walls = dom.$('#fit-walls'), ceiling = dom.$('#fit-ceiling'), fill = sceneCommands.fillOffer(), up = sceneCommands.ceilingOffer();
  walls.hidden = !fill; ceiling.hidden = !up; root.hidden = !fill && !up;
  if (fill) walls.textContent = fill.between === 'pieces' ? 'Fill the ' + lengthWithUnit(fill.space) + ' gap beside it' : (fill.between === 'walls' ? 'Fit between walls · ' : 'Fit to wall · ') + lengthWithUnit(fill.space);
  if (up) ceiling.textContent = 'refused' in up ? 'Up to the ceiling' : 'Up to the ceiling · ' + lengthWithUnit(up.height);
  ceiling.setAttribute('aria-disabled', String(!!up && 'refused' in up));
}
